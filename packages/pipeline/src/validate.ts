// `npm run data:validate` - fails loudly (exit 1) and lists:
//   * items with no model file
//   * models whose textHash no longer matches the item (passive text changed since review)
//   * items whose stats contain an unknown key
// plus structural problems that would break the engine (missing passive entries, undefined tunables, unknown stat
// keys or effect types inside a model, duplicate effect ids, model files for items that no longer exist).
// Stub models (effects with reason "TODO: ...") are NOT errors: they are reported as a `todo` count.
// Runes (docs/SPEC-runes.md): the same checks for packages/models/src/runes/ against data/generated/runes.json
// (missing rune model files, changed rune text, structural problems are errors; unencoded runes are `runes.todo`).
//
//   node packages/pipeline/src/validate.ts [--json] [--list-todo]

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { P } from './paths.ts';
import { existingModelFiles, existingRuneModelFiles } from './generate-model-stubs.ts';
import { textHashOf } from './build-items.ts';
import { isStatKey, STAT_KEYS } from '../../engine/src/stat-keys.ts';
import { EFFECT_TYPES, TODO_REASON_PREFIX } from '../../engine/src/model-types.ts';
import type { Effect, ItemModel, Num, Tunable } from '../../engine/src/model-types.ts';
import type { RuneData, RuneModel } from '../../engine/src/rune-types.ts';
import type { ItemsFile, StatValuesFile, Scenario } from '../../engine/src/types.ts';

export interface ValidationReport {
  items: number;
  models: number;
  encoded: number;            // models with every passive encoded (includes items without passives)
  todo: { items: number; passives: number; list: { itemId: number; name: string; passives: string[] }[] };
  errors: { missingModel: string[]; textHashMismatch: string[]; unknownStatKey: string[]; structural: string[] };
  warnings: string[];
  /** ADDITIVE (runes): rune models against runes.json; `runesFile` false = no runes.json yet (nothing checked) */
  runes: { runesFile: boolean; runes: number; models: number; encoded: number; todo: { runes: number; list: { runeId: number; name: string }[] } };
}

const RATIO_STATS = new Set(['ap', 'ad', 'bonusAd', 'baseAd', 'maxHealth', 'bonusHealth', 'armor', 'bonusArmor', 'mr', 'bonusMr', 'maxMana', 'bonusMana',
  'lethality', 'critChance', 'attackSpeed', 'moveSpeed', 'targetMaxHealth', 'targetCurrentHealth', 'targetMissingHealth', 'holderMissingHealth']);
const TRIGGER_KINDS = new Set(['always', 'onHit', 'onAbilityHit', 'spellblade', 'energized', 'onUltimate', 'onImmobilize', 'onTakeDamage', 'periodic', 'perSecond', 'oncePerFight', 'lifeline', 'afterHits', 'firstAttacksAfterCooldown', 'atFullStacks']);
const ARCHETYPES = new Set(['marksman', 'mage', 'assassin', 'fighter', 'tank', 'enchanter']);
const REQUIRES_KEYS = new Set(['usesMana', 'attackType', 'allyHealOrShield', 'hasImmobilize', 'hasSelfShield', 'hasDash']);
const HINT_KEYS = new Set(['archetypes', 'buildStyles', 'tags', 'attackType', 'adaptive', 'usesMana', 'allyHealOrShield', 'include', 'everyone', 'why']);

function collectTunableRefs(value: unknown, out: Set<string>, ratioProblems: string[]) {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) { for (const v of value) collectTunableRefs(v, out, ratioProblems); return; }
  const o = value as Record<string, unknown>;
  if (typeof o.$t === 'string') { out.add(o.$t); return; }
  if (Array.isArray(o.ratios)) for (const r of o.ratios as { stat?: string }[]) if (!r?.stat || !RATIO_STATS.has(r.stat)) ratioProblems.push(`unknown ratio stat "${r?.stat}"`);
  for (const v of Object.values(o)) collectTunableRefs(v, out, ratioProblems);
}

function checkEffect(e: Effect, where: string, model: { tunables?: Record<string, Tunable> }, problems: string[]) {
  if (!EFFECT_TYPES.includes(e.type)) { problems.push(`${where}: unknown effect type "${(e as { type: string }).type}"`); return; }
  if (!e.id || !e.label) problems.push(`${where}: effect needs an id and a label`);
  if (!['A', 'B', 'C'].includes(e.grade)) problems.push(`${where}/${e.id}: grade must be A, B or C`);
  const refs = new Set<string>();
  const ratioProblems: string[] = [];
  collectTunableRefs(e, refs, ratioProblems);
  for (const r of refs) if (!model.tunables?.[r]) problems.push(`${where}/${e.id}: references undefined tunable "${r}"`);
  for (const rp of ratioProblems) problems.push(`${where}/${e.id}: ${rp}`);
  if (e.type === 'stat') for (const k of Object.keys(e.stats)) if (!isStatKey(k)) problems.push(`${where}/${e.id}: unknown stat key "${k}"`);
  if (e.type === 'statAmp' && !isStatKey(e.stat)) problems.push(`${where}/${e.id}: unknown stat key "${e.stat}"`);
  const trigger = (e as { trigger?: { kind?: string } }).trigger;
  if (trigger && !TRIGGER_KINDS.has(trigger.kind ?? '')) problems.push(`${where}/${e.id}: unknown trigger kind "${trigger.kind}"`);
  if (e.type === 'utility' && !(e.rationale && e.rationale.length >= 20)) problems.push(`${where}/${e.id}: utility estimates need a rationale that ties the number to something priced`);
  if (e.type === 'ignored' && !e.reason) problems.push(`${where}/${e.id}: ignored effects need a reason`);
  if (e.beneficiary && !['self', 'ally', 'team', 'oneAlly'].includes(e.beneficiary)) problems.push(`${where}/${e.id}: unknown beneficiary "${e.beneficiary}"`);
  for (const k of Object.keys(e.requires ?? {})) if (!REQUIRES_KEYS.has(k)) problems.push(`${where}/${e.id}: unknown requires key "${k}"`);
  if (e.type === 'manaCost' && !e.isCost) problems.push(`${where}/${e.id}: a manaCost effect is a cost: set isCost: true`);
  if (e.isCost && e.type !== 'manaCost') problems.push(`${where}/${e.id}: isCost is only meaningful on effect types that can be negative (manaCost)`);
  // --- conventions (packages/models/ENCODING-GUIDE.md, "Conventions")
  if (e.type === 'utility' && e.kind === 'antiHeal') {
    if (e.uniqueGroup !== 'Grievous Wounds') problems.push(`${where}/${e.id}: convention - a Grievous Wounds effect carries uniqueGroup 'Grievous Wounds' on the effect`);
    const t = typeof e.estimateGold === 'object' && '$t' in e.estimateGold ? model.tunables?.[e.estimateGold.$t]?.default : e.estimateGold;
    if (t !== GRIEVOUS_WOUNDS_GOLD) problems.push(`${where}/${e.id}: convention - Grievous Wounds is ${GRIEVOUS_WOUNDS_GOLD} g on every item (found ${String(t)})`);
  }
  const assumed = (n: unknown) => typeof n === 'object' && n !== null && !Array.isArray(n);     // a tunable or a melee / ranged split; a level curve is a game number
  if (e.type === 'stat' && e.grade === 'A' && (assumed(e.uptime) || (e.stacks && assumed(e.stacks.average)))) problems.push(`${where}/${e.id}: convention - a stat with an assumed uptime or stack count is grade B, not A`);
  void (0 as unknown as Num);
}

/** Convention: one value for Grievous Wounds on every item (what Executioner's Calling charges for it). */
export const GRIEVOUS_WOUNDS_GOLD = 275;

export async function validate(): Promise<ValidationReport> {
  const itemsFile = JSON.parse(fs.readFileSync(P.itemsOut, 'utf8')) as ItemsFile;
  const items = itemsFile.items;
  const report: ValidationReport = {
    items: items.length, models: 0, encoded: 0,
    todo: { items: 0, passives: 0, list: [] },
    errors: { missingModel: [], textHashMismatch: [], unknownStatKey: [], structural: [] },
    warnings: [],
    runes: { runesFile: false, runes: 0, models: 0, encoded: 0, todo: { runes: 0, list: [] } },
  };
  const E = report.errors;

  // items: unknown stat keys, hash integrity
  for (const it of items) {
    for (const k of Object.keys(it.stats)) if (!isStatKey(k)) E.unknownStatKey.push(`${it.id} ${it.name}: stat key "${k}"`);
    if (it.textHash !== textHashOf(it.passives.map((p) => ({ name: p.name, kind: p.kind, text: p.rawText ?? p.text })))) E.structural.push(`${it.id} ${it.name}: items.json textHash does not match its own passive texts (re-run data:items)`);
  }

  // stat values cover every key
  if (fs.existsSync(P.statValues)) {
    const sv = (JSON.parse(fs.readFileSync(P.statValues, 'utf8')) as StatValuesFile).stats;
    for (const k of STAT_KEYS) if (!sv[k]) E.structural.push(`stat-values.json: no entry for "${k}"`);
  } else E.structural.push('data/model/stat-values.json is missing (run data:model)');
  if (fs.existsSync(P.scenarios)) {
    const sc = (JSON.parse(fs.readFileSync(P.scenarios, 'utf8')) as { scenarios: Scenario[] }).scenarios;
    if (sc.length !== 12) E.structural.push(`scenarios.json: expected 12 presets (early / mid / late / full × squishy / bruiser / tank), found ${sc.length}`);
    for (const s of sc) if (Math.abs(s.incoming.physical + s.incoming.magic + s.incoming.true - 1) > 1e-9) E.structural.push(`scenario ${s.id}: incoming shares do not sum to 1`);
  } else E.structural.push('data/model/scenarios.json is missing (run data:model)');

  // models
  const files = existingModelFiles();
  const itemById = new Map(items.map((i) => [i.id, i]));
  for (const [id, f] of files) if (!itemById.has(id)) E.structural.push(`model file ${f}: no item ${id} in items.json (item removed? delete or rename the model)`);
  for (const it of items) {
    const f = files.get(it.id);
    if (!f) { E.missingModel.push(`${it.id} ${it.name}`); continue; }
    let model: ItemModel;
    try {
      model = ((await import(pathToFileURL(path.join(P.modelsDir, f)).href)) as { default: ItemModel }).default;
    } catch (err) {
      E.structural.push(`${f}: cannot be loaded (${(err as Error).message.split('\n')[0]})`);
      continue;
    }
    report.models++;
    const where = `${it.id} ${it.name}`;
    if (!model || model.itemId !== it.id) { E.structural.push(`${f}: itemId ${model?.itemId} does not match the file name`); continue; }
    if (model.textHash !== it.textHash) E.textHashMismatch.push(`${where}: model reviewed against ${model.textHash} (patch ${model.reviewedPatch}), item text is now ${it.textHash}`);
    if (model.name !== it.name) report.warnings.push(`${where}: model name "${model.name}" differs from the item name`);
    const refs = model.passives.map((p) => p.ref);
    for (const p of it.passives) if (!refs.includes(p.ref)) E.structural.push(`${where}: passive ${p.ref} "${p.name}" has no entry in the model`);
    for (const p of model.passives) if (!it.passives.some((x) => x.ref === p.ref)) E.structural.push(`${where}: model passive ${p.ref} does not exist on the item`);
    const todoPassives: string[] = [];
    const ids = new Set<string>();
    for (const k of Object.keys(model.referenceUsers ?? {})) if (!HINT_KEYS.has(k)) E.structural.push(`${where}: unknown referenceUsers key "${k}"`);
    for (const a of model.referenceUsers?.archetypes ?? []) if (!ARCHETYPES.has(a)) E.structural.push(`${where}: unknown archetype "${a}" in referenceUsers`);
    if (model.referenceUsers && !model.referenceUsers.why) E.structural.push(`${where}: referenceUsers needs a "why" (one line: why the stat block alone picks the wrong buyers)`);
    for (const p of model.passives) {
      if (!p.effects.length) E.structural.push(`${where}: passive ${p.ref} has no effects (use an 'ignored' effect with a reason)`);
      // convention: Lifeline passives use the lifeline trigger (availability x chance), never "every fight"
      if (p.uniqueGroup === 'Lifeline') for (const e of p.effects) {
        const tk = (e as { trigger?: { kind?: string } }).trigger?.kind;
        if ((e.type === 'shield' || e.type === 'heal') && tk !== 'lifeline') E.structural.push(`${where} ${p.ref}/${e.id}: convention - Lifeline heals and shields use the 'lifeline' trigger`);
      }
      if (p.uniqueGroup === 'Awe') E.structural.push(`${where} ${p.ref}: convention - Awe is not a unique group (the game's TearItems limit already forbids two Tear items; the transformed items stack)`);
      for (const e of p.effects) {
        if (ids.has(e.id)) E.structural.push(`${where}: duplicate effect id "${e.id}"`);
        ids.add(e.id);
        checkEffect(e, `${where} ${p.ref}`, model, E.structural);
      }
      if (p.effects.some((e) => e.type === 'ignored' && e.reason.startsWith(TODO_REASON_PREFIX))) todoPassives.push(`${p.ref} ${p.name}`);
    }
    for (const [name, t] of Object.entries(model.tunables ?? {})) {
      if (!(t.min <= t.default && t.default <= t.max) || !(t.step > 0)) E.structural.push(`${where}: tunable "${name}" needs min <= default <= max and a positive step`);
      if (t.byStage) for (const st of ['early', 'mid', 'late', 'full'] as const) if (!(typeof t.byStage[st] === 'number' && t.min <= t.byStage[st] && t.byStage[st] <= t.max)) E.structural.push(`${where}: tunable "${name}" byStage.${st} must be a number within min..max`);
      if (!JSON.stringify(model.passives).includes(`"$t":"${name}"`)) report.warnings.push(`${where}: tunable "${name}" is never referenced`);
    }
    if (todoPassives.length) { report.todo.items++; report.todo.passives += todoPassives.length; report.todo.list.push({ itemId: it.id, name: it.name, passives: todoPassives }); }
    else report.encoded++;
  }

  // the generated index must list every model file
  if (fs.existsSync(P.modelsIndex)) {
    const idx = fs.readFileSync(P.modelsIndex, 'utf8');
    for (const [, f] of files) if (!idx.includes(`'./items/${f}'`)) E.structural.push(`packages/models/src/index.ts does not import ${f} (run npm run models:stubs)`);
  } else E.structural.push('packages/models/src/index.ts is missing (run npm run models:stubs)');

  // ---- runes: one model per rune and shard of runes.json
  await validateRunes(report);

  return report;
}

async function validateRunes(report: ValidationReport): Promise<void> {
  const E = report.errors, R = report.runes;
  const files = existingRuneModelFiles();
  if (!fs.existsSync(P.runesFile)) {
    if (files.size) report.warnings.push(`${files.size} rune model file(s) but no data/generated/runes.json to check them against`);
    return;
  }
  R.runesFile = true;
  const data = JSON.parse(fs.readFileSync(P.runesFile, 'utf8')) as RuneData;
  const runes = data.runes ?? [];
  R.runes = runes.length;
  const byId = new Map(runes.map((r) => [r.id, r]));
  // the rune data itself: trees and shard rows name known runes
  for (const t of data.trees ?? []) for (const row of t.rows) for (const id of row) if (!byId.has(id)) E.structural.push(`runes.json: tree ${t.name} names rune ${id}, which has no record`);
  for (const row of data.shardRows ?? []) for (const id of row) if (!byId.has(id)) E.structural.push(`runes.json: shard rows name ${id}, which has no record`);
  for (const [id, f] of files) if (!byId.has(id)) E.structural.push(`rune model file ${f}: no rune ${id} in runes.json (rune removed? delete or rename the model)`);
  for (const rune of runes) {
    const f = files.get(rune.id);
    const where = `rune ${rune.id} ${rune.name}`;
    if (!f) { E.missingModel.push(`${where} (run npm run models:stubs)`); continue; }
    let model: RuneModel;
    try {
      model = ((await import(pathToFileURL(path.join(P.runeModelsDir, f)).href)) as { default: RuneModel }).default;
    } catch (err) {
      E.structural.push(`${f}: cannot be loaded (${(err as Error).message.split('\n')[0]})`);
      continue;
    }
    R.models++;
    if (!model || model.runeId !== rune.id) { E.structural.push(`${f}: runeId ${model?.runeId} does not match the file name`); continue; }
    if (model.textHash !== rune.textHash) E.textHashMismatch.push(`${where}: model reviewed against ${model.textHash} (patch ${model.reviewedPatch}), rune text is now ${rune.textHash}`);
    if (model.name !== rune.name) report.warnings.push(`${where}: model name "${model.name}" differs from the rune name`);
    if (!model.effects?.length) E.structural.push(`${where}: no effects (use an 'ignored' effect with a reason)`);
    const ids = new Set<string>();
    for (const e of model.effects ?? []) {
      if (ids.has(e.id)) E.structural.push(`${where}: duplicate effect id "${e.id}"`);
      ids.add(e.id);
      checkEffect(e, where, model, E.structural);
    }
    for (const [name, t] of Object.entries(model.tunables ?? {})) {
      if (!(t.min <= t.default && t.default <= t.max) || !(t.step > 0)) E.structural.push(`${where}: tunable "${name}" needs min <= default <= max and a positive step`);
      if (t.byStage) for (const st of ['early', 'mid', 'late', 'full'] as const) if (!(typeof t.byStage[st] === 'number' && t.min <= t.byStage[st] && t.byStage[st] <= t.max)) E.structural.push(`${where}: tunable "${name}" byStage.${st} must be a number within min..max`);
      if (!JSON.stringify(model.effects).includes(`"$t":"${name}"`)) report.warnings.push(`${where}: tunable "${name}" is never referenced`);
    }
    if ((model.effects ?? []).some((e) => e.type === 'ignored' && e.reason.startsWith(TODO_REASON_PREFIX))) { R.todo.runes++; R.todo.list.push({ runeId: rune.id, name: rune.name }); }
    else R.encoded++;
  }
  if (fs.existsSync(P.runeModelsIndex)) {
    const idx = fs.readFileSync(P.runeModelsIndex, 'utf8');
    for (const [, f] of files) if (!idx.includes(`'./${f}'`)) E.structural.push(`packages/models/src/runes/index.ts does not import ${f} (run npm run models:stubs)`);
  } else if (files.size) E.structural.push('packages/models/src/runes/index.ts is missing (run npm run models:stubs)');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = await validate();
  const E = report.errors;
  const errorCount = E.missingModel.length + E.textHashMismatch.length + E.unknownStatKey.length + E.structural.length;
  if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 1));
  else {
    console.log(`items ${report.items}   models ${report.models}   fully encoded ${report.encoded}   todo ${report.todo.items} items / ${report.todo.passives} passives   errors ${errorCount}   warnings ${report.warnings.length}`);
    const RR = report.runes;
    console.log(RR.runesFile ? `runes ${RR.runes}   rune models ${RR.models}   encoded ${RR.encoded}   todo ${RR.todo.runes} runes` : 'runes: no data/generated/runes.json yet - rune models not checked');
    const section = (title: string, list: string[]) => { if (list.length) { console.error(`\n${title} (${list.length})`); for (const x of list) console.error('  - ' + x); } };
    section('ITEMS WITH NO MODEL FILE', E.missingModel);
    section('MODELS WHOSE textHash NO LONGER MATCHES (passive text changed: review the model, then copy the new hash)', E.textHashMismatch);
    section('ITEMS WITH UNKNOWN STAT KEYS', E.unknownStatKey);
    section('STRUCTURAL PROBLEMS', E.structural);
    if (report.warnings.length) { console.log(`\nwarnings`); for (const w of report.warnings) console.log('  - ' + w); }
    if (process.argv.includes('--list-todo')) {
      console.log('\ntodo (not yet encoded)'); for (const t of report.todo.list) console.log(`  - ${t.itemId} ${t.name}: ${t.passives.join('; ')}`);
      if (report.runes.todo.runes) { console.log('\nrunes todo (not yet encoded)'); for (const t of report.runes.todo.list) console.log(`  - ${t.runeId} ${t.name}`); }
    } else {
      if (report.todo.items) console.log(`\n${report.todo.items} items are stubs awaiting an encoder (not an error; list them with --list-todo).`);
      if (report.runes.todo.runes) console.log(`${report.runes.todo.runes} runes are stubs awaiting an encoder (not an error; list them with --list-todo).`);
    }
  }
  if (errorCount) { console.error(`\ndata:validate FAILED with ${errorCount} error(s)`); process.exit(1); }
  console.log('\ndata:validate OK');
}
