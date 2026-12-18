#!/usr/bin/env node
// Generates data/generated/champion-kits.json from the raw snapshot (patch 16.23.1).
//
//   npm run generate                 (inside packages/kits)
//   node src/generate.ts --dump=/path/to/review.txt [ChampionId ...]   (review dump, no output file)
//
// Pipeline per champion: Data Dragon (identity, tags, cooldown/cost cross-check, class tags)
// + CommunityDragon bin (base stats, spell objects, named calculations) + string table (tooltips)
// -> heuristics (src/lib/heuristics.ts) -> hand overrides (overrides/<Id>.ts) -> ChampionKit.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AbilityKit, ChampionKit, ChampionKitsFile, EffectPart } from './types.ts';
import { PKG, OUT_FILE, PATCH, RAW, readJson, r, mv } from './lib/util.ts';
import { ddragon, loadBin, rootRecord, findSpell, readSpell, lookup, levelsForRanks, baseStats, clientChampion, describeRankValue } from './lib/extract.ts';
import type { SpellData, RankValue } from './lib/extract.ts';
import { draftFromSpell, toLinear, addLinear, scaleLinear, asHealthRatio, describePart } from './lib/heuristics.ts';
import type { Linear, PartProvenance } from './lib/heuristics.ts';
import { PART_META } from './part-meta.ts';
import { VARIANT_CONDITIONS } from './variant-conditions.ts';
import { wikiEvidence, binEvidence, IMMOBILIZE, CC_ORDER } from './lib/cc.ts';
import { CC_OVERRIDES } from './cc-overrides.ts';
const WIKI_INDEX: Record<string, { files: { slot: string; file: string }[] }> = JSON.parse(fs.readFileSync(path.join(PKG, 'wiki-cache', 'index.json'), 'utf8'));
const usedCcOverrides = new Set<string>();
const ccDisagreements: string[] = [];
const ccWikiOnly: string[] = [];
const ccEvidence: Record<string, unknown> = {};
const usedConditions: string[] = [];
import { applyPartMeta, stripProvenance } from './lib/part-meta.ts';
import type { ChampionOverride, PartSpec, Slot, CalcRef, AbilityOverride } from './lib/override.ts';
import { UTILITY_ULTIMATES } from './utility.ts';
import { ATTACK_MODIFIERS } from './attack-modifiers.ts';
import { recommendations, kitEvidence, classEvidence, decideStyle, adaptiveFor } from './lib/buildstyle.ts';
import type { StyleEvidence, StyleDecision } from './lib/buildstyle.ts';

const SLOTS: Slot[] = ['Q', 'W', 'E', 'R'];
/** Cooldown written for passive-only abilities that have no cooldown in the data and are never cast (10 minutes: longer than any fight). */
export const PASSIVE_PLACEHOLDER_COOLDOWN = 600;

// ---------------------------------------------------------------- archetype defaults
/**
 * autoUptime = share of a fight spent basic-attacking. Archetype defaults (judgment, documented in REVIEW.md):
 * marksmen attack almost continuously; fighters weave attacks between short-cooldown abilities;
 * tanks and assassins attack less (engage / burst then leave); casters mostly fill gaps between spells.
 * Adjustments: +0.10 when the kit has a persistent on-hit passive, +0.10 for melee mages/enchanters
 * (they have to stand in attack range anyway). Capped at 0.90. Individual champions are overridden.
 */
export const AUTO_UPTIME: Record<ChampionKit['archetype'], number> = { marksman: 0.85, fighter: 0.65, assassin: 0.45, tank: 0.5, mage: 0.25, enchanter: 0.25 };

function archetypeFromTags(tags: string[], hasAllySupport: boolean): ChampionKit['archetype'] {
  const [a, b] = tags;
  if (a === 'Marksman') return 'marksman';
  if (a === 'Mage') return 'mage';
  if (a === 'Assassin') return 'assassin';
  if (a === 'Fighter') return 'fighter';
  if (a === 'Tank') return 'tank';
  // Support primary: decide from the secondary tag and the kit
  if (b === 'Tank') return 'tank';
  if (b === 'Assassin') return 'assassin';
  if (b === 'Marksman') return 'marksman';
  return hasAllySupport ? 'enchanter' : 'mage';
}

// ---------------------------------------------------------------- per-champion context
interface Ctx {
  id: string; d: any; bin: any; root: any; usesMana: boolean;
  slotObj: Record<string, any>; maxRank: Record<Slot, number>;
  cache: Map<string, SpellData>;
}
function rankAtLevel(slot: Slot, maxRank: number, level: number): number {
  if (slot === 'R') {
    if (maxRank === 3) return level >= 16 ? 3 : level >= 11 ? 2 : level >= 6 ? 1 : 0;
    if (maxRank === 4) return level >= 16 ? 4 : level >= 11 ? 3 : level >= 6 ? 2 : 1;
  }
  return Math.min(maxRank, Math.floor((level - 1) / 3) + 1);
}
function read(ctx: Ctx, obj: any, ranks: number[], levels: number[]): SpellData {
  const key = `${obj.objectPath ?? obj.ObjectName}|${ranks.join(',')}|${levels.join(',')}`;
  let s = ctx.cache.get(key);
  if (!s) ctx.cache.set(key, (s = readSpell(ctx.bin, obj, ranks, levels)));
  return s;
}
/** (rank, level) pairs for evaluating `source` in the context of `slot` ('P' = passive, 18 levels). */
function pairsFor(ctx: Ctx, slot: Slot | 'P', source: Slot | 'P' | 'other', explicit?: number[]): { ranks: number[]; levels: number[]; zeroAt: boolean[] } {
  const levels = slot === 'P' ? Array.from({ length: 18 }, (_, i) => i + 1) : levelsForRanks(slot, ctx.maxRank[slot]);
  let ranks: number[];
  if (explicit) ranks = levels.map((_, i) => explicit[i] ?? explicit[explicit.length - 1]);
  else if (source === slot && slot !== 'P') ranks = levels.map((_, i) => i + 1);
  else if (source === 'P') ranks = levels.map(() => 1);
  else if (source === 'other') ranks = slot === 'P' ? levels.map(() => 1) : levels.map((_, i) => i + 1);
  else ranks = levels.map((lv) => rankAtLevel(source, ctx.maxRank[source], lv));
  const zeroAt = ranks.map((x) => x <= 0);
  return { ranks: ranks.map((x) => Math.max(1, x)), levels, zeroAt };
}
function resolveRef(ctx: Ctx, slot: Slot | 'P', ref: string, explicitRanks?: number[]): { value: RankValue; zeroAt: boolean[] } {
  let prefix: string | null = null;
  let name = ref;
  const m = /^([^:]+):(.+)$/.exec(ref);
  if (m) { prefix = m[1]; name = m[2]; }
  let obj: any;
  let source: Slot | 'P' | 'other';
  if (prefix === null) { obj = ctx.slotObj[slot]; source = slot; }
  else if (['Q', 'W', 'E', 'R', 'P'].includes(prefix)) { obj = ctx.slotObj[prefix]; source = prefix as any; }
  else { obj = findSpell(ctx.bin, ctx.id, prefix); source = 'other'; }
  if (!obj) throw new Error(`${ctx.id} ${slot}: spell object for "${ref}" not found`);
  const { ranks, levels, zeroAt } = pairsFor(ctx, slot, source, explicitRanks);
  const spell = read(ctx, obj, ranks, levels);
  const hit = lookup(spell, name);
  if (!hit) throw new Error(`${ctx.id} ${slot}: "${ref}" is neither a calculation nor a data value of ${spell.objectName} (have: ${Object.values(spell.calcs).map((c) => c.name).join(', ')} | ${Object.keys(spell.dataValues).join(', ')})`);
  return { value: hit.value, zeroAt };
}

function buildParts(ctx: Ctx, slot: Slot | 'P', spec: PartSpec): EffectPart[] {
  const n = slot === 'P' ? 18 : ctx.maxRank[slot];
  let lin: Linear = { base: Array(n).fill(0), ratios: [], dropped: [] };
  const terms: [string, number][] = spec.calc === undefined ? [] : (Array.isArray(spec.calc) && typeof spec.calc[1] !== 'number' ? (spec.calc as CalcRef[]) : [spec.calc as CalcRef]).map((t) => (typeof t === 'string' ? [t, 1] : t));
  // the terms' own values, for a part that averages real alternatives (weights < 1 summing to 1, no literals): recorded as _variants
  const termLins: { name: string; w: number; lin: Linear }[] = [];
  for (const [ref, w] of terms) {
    const { value, zeroAt } = resolveRef(ctx, slot, ref, spec.ranks);
    const v: RankValue = { ...value, ratios: { ...value.ratios }, opaque: [...value.opaque] };
    for (const k of spec.ignore ?? []) { if (k === 'opaque') v.opaque = []; else if (k === 'crit') delete v.critK; else delete v.ratios[k]; }
    let part = toLinear(v, ctx.usesMana, zeroAt.map((z) => (z ? 0 : w)));
    if (part.dropped.length) throw new Error(`${ctx.id} ${slot}: override reference "${ref}" has unmodellable terms: ${part.dropped.join('; ')} — add them to "ignore" or use literals`);
    if (spec.ratioOf) {
      const frac = value.percent || !spec.percentPoints;
      part = asHealthRatio(frac ? part : scaleLinear(part, 0.01), spec.ratioOf);
    }
    termLins.push({ name: ref, w, lin: w === 0 ? part : scaleLinear(part, 1 / w) });
    const critK = lin.critK ?? part.critK;
    lin = addLinear(lin, part);
    if (critK) lin.critK = critK;
  }
  if (spec.base || spec.ratios) {
    const lit: Linear = { base: spec.base ? [...spec.base] : Array(n).fill(0), ratios: (spec.ratios ?? []).map((x) => ({ ...x })), dropped: [] };
    if (lit.base.length !== n) throw new Error(`${ctx.id} ${slot}: literal base has ${lit.base.length} entries, expected ${n}`);
    lin = addLinear(lin, lit);
  }
  let variantLins = termLins.length > 1 && !spec.base && !spec.ratios && termLins.every((t) => t.w > 0 && t.w < 1) && Math.abs(termLins.reduce((a, t) => a + t.w, 0) - 1) < 1e-9 ? termLins : null;
  if (spec.scale !== undefined) { lin = scaleLinear(lin, spec.scale); if (variantLins) variantLins = variantLins.map((t) => ({ ...t, lin: scaleLinear(t.lin, spec.scale!) })); }
  if (spec.divideBy) {
    const { value } = resolveRef(ctx, slot, spec.divideBy, spec.ranks);
    if (Object.keys(value.ratios).length || value.opaque.length || value.base.some((x) => x <= 0)) throw new Error(`${ctx.id} ${slot}: divideBy "${spec.divideBy}" is not a positive plain number`);
    lin = scaleLinear(lin, value.base.map((x) => 1 / x));
    if (variantLins) variantLins = variantLins.map((t) => ({ ...t, lin: scaleLinear(t.lin, value.base.map((x) => 1 / x)) }));
  }
  if (lin.critK && !spec.canCrit) variantLins = null;
  const src = (terms.map(([ref, w]) => (w === 1 ? ref : `${w}x${ref}`)).join('+') || 'literal') + (spec.base || spec.ratios ? (terms.length ? '+literal' : '') : '') + (spec.scale !== undefined ? ` scale ${JSON.stringify(spec.scale)}` : '') + (spec.divideBy ? ` /${spec.divideBy}` : '') + (spec.ratioOf ? ` of ${spec.ratioOf}` : '');
  const mk = (l: Linear, canCrit?: boolean): EffectPart => {
    const p: EffectPart & PartProvenance = { kind: spec.kind, base: l.base, ratios: l.ratios, _src: src };
    if (lin.levelScaled) p._levelScaled = true;
    if (variantLins) p._variants = variantLins.map((t) => ({ name: t.name, w: t.w, part: { kind: spec.kind, base: t.lin.base, ratios: t.lin.ratios } as EffectPart }));
    if (spec.kind === 'damage') p.damageType = spec.damageType ?? 'magic';
    if (spec.perSecond) p.perSecond = true;
    if (spec.duration !== undefined) p.duration = spec.duration;
    if (spec.appliesOnHit) p.appliesOnHit = true;
    if (canCrit || spec.canCrit) p.canCrit = true;
    p.recipient = spec.recipient ?? (spec.kind === 'damage' ? 'enemy' : 'self');
    if (spec.hitShare !== undefined) p.hitShare = spec.hitShare;
    return p;
  };
  if (lin.critK && !spec.canCrit) {
    const k = Math.min(1, lin.critK);
    return k < 1 ? [mk(scaleLinear(lin, 1 - k)), mk(scaleLinear(lin, k), true)] : [mk(lin, true)];
  }
  return [mk(lin)];
}

/** "{spell.x:name}" placeholders: look the value up on the named spell object, evaluated at the same ranks / levels. */
function externalFor(ctx: Ctx, ranks: number[], levels: number[]) {
  return (spellName: string, valueName: string) => {
    const obj = findSpell(ctx.bin, ctx.id, spellName);
    if (!obj) return null;
    return lookup(read(ctx, obj, ranks, levels), valueName);
  };
}

// ---------------------------------------------------------------- ability
interface Built { kit: AbilityKit; issues: string[]; applied: string[]; spell: SpellData; draft: ReturnType<typeof draftFromSpell> }

function buildAbility(ctx: Ctx, slot: Slot, idx: number, ov: AbilityOverride | undefined): Built {
  const s = ctx.d.spells[idx];
  const maxRank: number = s.maxrank;
  const obj = ctx.slotObj[slot];
  const levels = levelsForRanks(slot, maxRank);
  const ranks = levels.map((_, i) => i + 1);
  const spell = read(ctx, obj, ranks, levels);
  // tooltip: string table (same text Data Dragon is built from); Data Dragon's copy when the bin key does not resolve
  const tipOverride = /@[^@]+@/.test(spell.tooltip) ? undefined : String(s.tooltip ?? '');
  const draft = draftFromSpell(spell, ctx.usesMana, tipOverride, externalFor(ctx, ranks, levels));
  const notes: string[] = [...draft.notes];
  const issues: string[] = [...draft.issues];
  const applied: string[] = [];

  // cooldown: bin `Cooldown.values` (current field); Data Dragon as cross-check
  let cooldown = [...spell.cooldown];
  const ddCd: number[] = s.cooldown;
  if (ddCd.length === maxRank && ddCd.some((x, i) => Math.abs(x - cooldown[i]) > 0.011)) notes.push(`cooldown: bin ${cooldown.join('/')} differs from Data Dragon ${ddCd.join('/')} — bin used`);
  if (spell.cooldownDefaulted) notes.push('cooldown field absent in the bin: engine default 10 s (matches Data Dragon)');
  let charges: AbilityKit['charges'] | undefined;
  // QA (second pass): an "ammo" recharge that is shorter than the cooldown is not a charge system (Warwick W: mMaxAmmo 2 / recharge 3 s
  // under an 80-40 s cooldown is an internal recast mechanism; the wiki lists a plain cooldown) — the cooldown is what limits casts.
  const ammoIsRealCharges = !!(spell.maxAmmo && spell.maxAmmo > 1 && spell.ammoRecharge && !spell.ammoRecharge.every((x, i) => x < cooldown[i]));
  if (ammoIsRealCharges && spell.ammoRecharge && spell.maxAmmo) {
    charges = { max: spell.maxAmmo, recharge: spell.ammoRecharge };
    // SPEC semantics (and what the engine's cast model expects): `cooldown` = lockout between two casts (bin Cooldown field),
    // `charges.recharge` = time to regain one charge. Only when the data has no lockout at all is the recharge time used.
    if (cooldown.every((x) => x <= 0)) { cooldown = [...spell.ammoRecharge]; notes.push('no cooldown between casts in the data; cooldown set to the charge recharge time'); }
    else notes.push(`charge ability: cooldown ${[...new Set(cooldown)].join('/')} s is the lockout between casts; a charge recharges in ${[...new Set(spell.ammoRecharge)].join('/')} s`);
  }
  if (spell.maxAmmo === 1 && spell.ammoRecharge && spell.ammoRecharge.every((x) => x > 0) && cooldown.every((x) => x <= 1)) {
    // single-ammo spells (e.g. Rengar): the recharge time is the real cooldown, `Cooldown` is only the cast lockout
    notes.push(`cooldown is the ammo recharge time (bin mAmmoRechargeTime); the Cooldown field (${cooldown.join('/')}) is only the lockout between casts`);
    cooldown = [...spell.ammoRecharge];
  }
  let passiveOnly = false;
  if (cooldown.every((x) => x <= 0)) {
    // no cooldown and no charges: a passive-only ability (or an always-available stance). 1 s is a placeholder.
    passiveOnly = true;
    cooldown = cooldown.map(() => 1);
  } else if (cooldown.some((x) => x <= 0)) cooldown = cooldown.map((x) => (x > 0 ? x : Math.min(...cooldown.filter((y) => y > 0))));

  // cost
  const costTypeText: string = String(s.costType ?? '').trim();
  let cost: number[] = [...s.cost];
  if (cost.some((x, i) => Math.abs(x - spell.cost[i]) > 0.011)) notes.push(`cost: Data Dragon ${cost.join('/')} vs bin ${spell.cost.join('/')} — Data Dragon used`);
  let costPerSecond: number[] | undefined;
  const partype: string = ctx.d.partype || 'None';
  let costType: AbilityKit['costType'];
  const anyCost = cost.some((x) => x > 0);
  if (/health/i.test(costTypeText)) costType = /mana/i.test(costTypeText) && anyCost ? 'mana' : 'health';
  else if (partype === 'Mana' && (anyCost || /abilityresourcename|mana/i.test(costTypeText))) costType = anyCost || /per second/i.test(costTypeText) ? 'mana' : 'none';
  else if (partype === 'Energy' && anyCost) costType = 'energy';
  else if (/no cost|passive/i.test(costTypeText) || costTypeText === '') costType = 'none';
  else costType = 'other';
  if (/per second/i.test(costTypeText) && /mana|abilityresourcename/i.test(costTypeText) && !/health/i.test(costTypeText.replace(/mana.*$/i, ''))) {
    const m = /\{\{\s*([a-z0-9_]+)(?:\*100)?\s*\}\}\s*%?\s*(?:max )?mana per second/i.exec(costTypeText);
    if (m && spell.dataValues[m[1].toLowerCase()] && !/%/.test(costTypeText)) costPerSecond = spell.dataValues[m[1].toLowerCase()];
    else if (!m) { costPerSecond = cost; cost = cost.map(() => 0); }
    costType = 'mana';
  }

  // toggle: tooltip marker or Trait_Toggle tag (the bin flag bIsToggleSpell is unreliable)
  let isToggle = /<toggle>|\bToggle:/i.test(spell.tooltip) || /<toggle>/i.test(s.tooltip) || spell.tags.includes('Trait_Toggle');

  // targeting
  const maxRange = Math.max(...spell.castRange, 0);
  let targeting: AbilityKit['targeting'] = 'single';
  if (spell.tags.includes('Trait_AoE') || spell.tags.includes('Trait_Ranged_Piercing') || spell.tags.includes('Trait_MultiTargetAttack') || ['SelfAoe', 'Cone'].includes(spell.targetingType ?? '')) targeting = 'aoe';
  if (spell.minimapTargeting) targeting = 'global';
  void maxRange;

  let parts = draft.parts;
  let cooldownStartsOnEnd: boolean | undefined = isToggle ? true : undefined;
  let cooldownIgnoresHaste: boolean | undefined = spell.cooldownIgnoresHaste || (charges && spell.ammoIgnoresHaste) ? true : undefined; // charges is unset when the ammo is not a real charge system
  let maxTargets: number | undefined;
  let name: string = s.name;
  let trusted = false;
  // utilityShare (ADDITIVE): judgment table for ultimates whose value is mainly not damage / heal / shield (src/utility.ts)
  let utility: [number, string] | undefined = slot === 'R' && UTILITY_ULTIMATES[ctx.id] ? [...UTILITY_ULTIMATES[ctx.id]] : undefined;

  if (ov) {
    if (ov.name) name = ov.name;
    // parts rebuilt by hand: the heuristic draft's notes (blends, dropped values) no longer describe the result
    if (ov.parts || ov.mix) notes.splice(0, draft.notes.length);
    if (ov.drop || ov.patch) {
      parts = parts.map((p, i) => {
        const pt = ov.patch?.[i];
        if (!pt) return p;
        const { scale, ...flags } = pt;
        let q: EffectPart = { ...p, ...flags };
        if (scale !== undefined) {
          const l = scaleLinear({ base: p.base, ratios: p.ratios, dropped: [] }, scale);
          q = { ...q, base: l.base, ratios: l.ratios };
          const pv = q as EffectPart & PartProvenance;
          if (pv._variants) pv._variants = pv._variants.map((v) => { const lv = scaleLinear({ base: v.part.base, ratios: v.part.ratios, dropped: [] }, scale); return { ...v, part: { ...v.part, ...flags, base: lv.base, ratios: lv.ratios } }; });
        } else if ((q as PartProvenance)._variants) (q as PartProvenance)._variants = (q as PartProvenance)._variants!.map((v) => ({ ...v, part: { ...v.part, ...flags } }));
        return q;
      });
      if (ov.patch) for (const i of Object.keys(ov.patch)) if (!draft.parts[Number(i)]) throw new Error(`${ctx.id} ${slot}: patch index ${i} has no heuristic part (have ${draft.parts.length})`);
      if (ov.drop) { for (const i of ov.drop) if (!draft.parts[i]) throw new Error(`${ctx.id} ${slot}: drop index ${i} has no heuristic part`); parts = parts.filter((_, i) => !ov.drop!.includes(i)); }
      applied.push(`${slot}.parts(patched)`);
      trusted = true;
    }
    if (ov.mix) {
      parts = ov.mix.map((m) => {
        const { of, add, ...flags } = m;
        let lin: Linear | null = null;
        for (const [i, w] of of) {
          const hp = draft.parts[i];
          if (!hp) throw new Error(`${ctx.id} ${slot}: mix index ${i} has no heuristic part (have ${draft.parts.length})`);
          const l = scaleLinear({ base: hp.base, ratios: hp.ratios, dropped: [] }, w);
          lin = lin ? addLinear(lin, l) : l;
        }
        if (add) lin = addLinear(lin!, { base: add.base ?? Array(maxRank).fill(0), ratios: add.ratios ?? [], dropped: [] });
        const first = draft.parts[of[0][0]];
        const q: EffectPart & PartProvenance = { ...first, ...flags, base: lin!.base, ratios: lin!.ratios.filter((x) => (Array.isArray(x.coeff) ? x.coeff.some((c) => Math.abs(c) > 1e-9) : Math.abs(x.coeff) > 1e-9) || x.coeffScaling) };
        // the mixed heuristic parts are the real alternatives when the weights are constant and sum to 1 (a blend, not a sum)
        delete q._variants;
        q._src = of.map(([i, w]) => `${Array.isArray(w) ? 'w' : w}x${(draft.parts[i] as PartProvenance)._src ?? i}`).join('+');
        const only = of.length === 1 && of[0][1] === 1 && !add ? (draft.parts[of[0][0]] as PartProvenance)._variants : undefined;
        if (only) q._variants = only.map((v) => { const vp: EffectPart = { ...v.part, ...flags }; if (vp.kind !== 'damage') delete vp.damageType; return { ...v, part: vp }; });
        else if (of.length > 1 && of.every(([, w]) => typeof w === 'number') && Math.abs(of.reduce((t, [, w]) => t + (w as number), 0) - 1) < 1e-9) {
          // weights summing to 1: a blend of alternatives; a literal `add` applies to each alternative alike (Σ w x (part + add) = blend + add)
          q._variants = of.map(([i, w]) => {
            const hp = draft.parts[i];
            const withAdd = add ? addLinear({ base: hp.base, ratios: hp.ratios, dropped: [] }, { base: add.base ?? Array(maxRank).fill(0), ratios: add.ratios ?? [], dropped: [] }) : { base: hp.base, ratios: hp.ratios };
            const v: EffectPart = { ...first, ...flags, base: withAdd.base, ratios: withAdd.ratios };
            if (v.kind !== 'damage') delete v.damageType;
            if (flags.kind && flags.kind !== 'damage' && !flags.recipient) v.recipient = 'self';
            delete (v as PartProvenance)._variants;
            return { name: (hp as PartProvenance)._src ?? String(i), w: w as number, part: v };
          });
        }
        if (q.kind !== 'damage') delete q.damageType;
        if (flags.kind && flags.kind !== 'damage' && !flags.recipient) q.recipient = 'self';
        return q;
      });
      applied.push(`${slot}.parts(mix)`);
      trusted = true;
    }
    if (ov.parts) { parts = [...(ov.mix ? parts : []), ...ov.parts.flatMap((p) => buildParts(ctx, slot, p))]; applied.push(`${slot}.parts`); trusted = true; }
    if (ov.addParts) { parts = [...parts, ...ov.addParts.flatMap((p) => buildParts(ctx, slot, p))]; applied.push(`${slot}.addParts`); trusted = true; }
    if (ov.trusted) { trusted = true; applied.push(`${slot}.reviewed`); }
    if (ov.cooldown) {
      cooldown = ov.cooldown;
      applied.push(`${slot}.cooldown`);
      passiveOnly = false;
      for (let i = notes.length - 1; i >= 0; i--) if (/placeholder/.test(notes[i])) notes.splice(i, 1);
    }
    if (ov.cooldownStartsOnEnd !== undefined) { cooldownStartsOnEnd = ov.cooldownStartsOnEnd || undefined; applied.push(`${slot}.cooldownStartsOnEnd`); }
    if (ov.cooldownIgnoresHaste !== undefined) { cooldownIgnoresHaste = ov.cooldownIgnoresHaste || undefined; applied.push(`${slot}.cooldownIgnoresHaste`); }
    if (ov.cost) { cost = ov.cost; applied.push(`${slot}.cost`); }
    if (ov.costPerSecond) {
      costPerSecond = typeof ov.costPerSecond === 'string' ? spell.dataValues[ov.costPerSecond.toLowerCase()] : ov.costPerSecond.length ? ov.costPerSecond : undefined;
      if (!costPerSecond && typeof ov.costPerSecond === 'string') throw new Error(`${ctx.id} ${slot}: costPerSecond data value "${ov.costPerSecond}" not found`);
      applied.push(`${slot}.costPerSecond`);
    }
    if (ov.costType) { costType = ov.costType; applied.push(`${slot}.costType`); }
    if (ov.isToggle !== undefined) { isToggle = ov.isToggle; if (ov.isToggle && ov.cooldownStartsOnEnd === undefined) cooldownStartsOnEnd = true; if (!ov.isToggle && ov.cooldownStartsOnEnd === undefined) cooldownStartsOnEnd = undefined; applied.push(`${slot}.isToggle`); }
    if (ov.charges !== undefined) { charges = ov.charges ?? undefined; applied.push(`${slot}.charges`); }
    if (ov.targeting) { targeting = ov.targeting; applied.push(`${slot}.targeting`); }
    if (ov.maxTargets !== undefined) { maxTargets = ov.maxTargets; applied.push(`${slot}.maxTargets`); }
    if (ov.notes) notes.push(...ov.notes);
    if (ov.utilityShare !== undefined) { utility = [ov.utilityShare, ov.utilityRationale ?? '']; applied.push(`${slot}.utilityShare`); }
    if ((ov.notes || ov.approx) && !applied.some((a) => a.startsWith(slot + '.'))) applied.push(`${slot}.notes`);
  }
  if (passiveOnly) {
    // No cooldown in the data: a passive-only ability or an always-available toggle. Toggles keep 1 s (the engine treats a toggle as one
    // cast). A passive that is never cast gets PASSIVE_PLACEHOLDER_COOLDOWN: with the first pass's 1 s the engine counted it as a cast
    // every second (audit: "Twisted Fate's E is modelled as 7 casts", inflating spellblade procs and using up the cast budget).
    if (!isToggle && parts.length === 0) { cooldown = cooldown.map(() => PASSIVE_PLACEHOLDER_COOLDOWN); notes.push(`no cooldown in the data (passive, never cast): cooldown ${PASSIVE_PLACEHOLDER_COOLDOWN} s is a placeholder meaning "not cast in a fight"`); }
    else notes.push('no cooldown in the data (passive / always available): cooldown 1 s is a placeholder');
  }
  let attackModifier: { attacks: number } | undefined = ATTACK_MODIFIERS[`${ctx.id}.${slot}`] ? { attacks: ATTACK_MODIFIERS[`${ctx.id}.${slot}`][0] } : undefined;
  if (ov?.attackModifier !== undefined) { attackModifier = ov.attackModifier ?? undefined; applied.push(`${slot}.attackModifier`); }
  if (attackModifier && !parts.some((p) => p.kind === 'damage')) throw new Error(`${ctx.id} ${slot}: attackModifier on an ability without a damage part`);
  let healthCost: AbilityKit['healthCost'] | undefined;
  if (ov?.healthCost) {
    healthCost = ov.healthCost;
    for (const arr of [healthCost.base, healthCost.percentCurrent]) if (arr && arr.length !== maxRank) throw new Error(`${ctx.id} ${slot}: healthCost needs ${maxRank} values per rank`);
    applied.push(`${slot}.healthCost`);
  }
  const finalIssues = trusted ? [] : issues;
  if (ov?.approx) finalIssues.push(ov.approx);
  for (const i of finalIssues) notes.push(`approximate: ${i}`);
  if (passiveOnly && parts.length && !trusted) finalIssues.push('ability has no cooldown but the heuristics produced per-cast parts');

  const kit: AbilityKit = {
    slot, name, maxRank, cooldown,
    ...(cooldownStartsOnEnd ? { cooldownStartsOnEnd: true } : {}),
    cost,
    ...(costPerSecond ? { costPerSecond } : {}),
    costType, isToggle,
    ...(charges ? { charges } : {}),
    targeting,
    ...(maxTargets !== undefined ? { maxTargets } : {}),
    parts,
    ...(notes.length ? { notes: [...new Set(notes)] } : {}),
    ...(cooldownIgnoresHaste ? { cooldownIgnoresHaste: true } : {}),
    ...(utility ? { utilityShare: utility[0], utilityRationale: utility[1] } : {}),
    ...(attackModifier ? { attackModifier } : {}),
    ...(healthCost ? { healthCost } : {}),
    icon: String(s.image.full),
  };
  return { kit, issues: finalIssues, applied, spell, draft };
}

// ---------------------------------------------------------------- champion
async function loadOverrides(): Promise<Record<string, ChampionOverride>> {
  const dir = path.join(PKG, 'overrides');
  const out: Record<string, ChampionOverride> = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.ts')).sort()) {
    const mod = await import(pathToFileURL(path.join(dir, f)).href);
    const ov: ChampionOverride = mod.default;
    if (!ov || ov.id !== f.replace(/\.ts$/, '')) throw new Error(`override ${f}: default export must have id "${f.replace(/\.ts$/, '')}"`);
    out[ov.id] = ov;
  }
  return out;
}

interface ChampBuilt { preMeta: Record<string, string[]>; metaDraft: Record<string, unknown[]>; kit: ChampionKit; abilities: Record<Slot, Built>; passiveSpell: SpellData | null; passiveDraft: ReturnType<typeof draftFromSpell> | null; statMismatches: string[]; style: { evidence: StyleEvidence; decision: StyleDecision; manual?: string; adaptiveBefore: 'physical' | 'magic' } }

function buildChampion(id: string, ov: ChampionOverride | undefined): ChampBuilt {
  const d = ddragon().data[id];
  const bin = loadBin(id);
  const root = rootRecord(bin);
  const usesMana = d.partype === 'Mana';
  const ctx: Ctx = { id, d, bin, root, usesMana, slotObj: {}, maxRank: { Q: 0, W: 0, E: 0, R: 0 }, cache: new Map() };
  SLOTS.forEach((slot, i) => {
    const obj = findSpell(bin, id, root.spellNames[i]);
    if (!obj) throw new Error(`${id} ${slot}: root spell ${root.spellNames[i]} not found`);
    ctx.slotObj[slot] = obj;
    ctx.maxRank[slot] = d.spells[i].maxrank;
  });
  const passiveObj = root.mCharacterPassiveSpell ? bin[root.mCharacterPassiveSpell] ?? findSpell(bin, id, root.mCharacterPassiveSpell) : null;
  if (passiveObj) ctx.slotObj.P = passiveObj;

  const applied: string[] = [];
  const abilities = {} as Record<Slot, Built>;
  SLOTS.forEach((slot, i) => {
    abilities[slot] = buildAbility(ctx, slot, i, ov?.abilities?.[slot]);
    applied.push(...abilities[slot].applied);
  });

  // passive: override, else persistent on-hit effects found in ability tooltips ("Passive: attacks deal ...")
  let passive: ChampionKit['passive'];
  const lv18 = Array.from({ length: 18 }, (_, i) => i + 1);
  let passiveSpell: SpellData | null = null;
  let passiveDraft: ReturnType<typeof draftFromSpell> | null = null;
  if (passiveObj) {
    passiveSpell = read(ctx, passiveObj, lv18.map(() => 1), lv18);
    passiveDraft = draftFromSpell(passiveSpell, usesMana, undefined, externalFor(ctx, lv18.map(() => 1), lv18));
  }
  if (ov && ov.passive !== undefined) {
    if (ov.passive) passive = { name: ov.passive.name ?? d.passive.name, parts: ov.passive.parts.flatMap((p) => buildParts(ctx, 'P', p)), trigger: ov.passive.trigger, ...(ov.passive.notes ? { notes: ov.passive.notes } : {}) };
    applied.push('passive');
  } else {
    const auto: EffectPart[] = [];
    const names: string[] = [];
    SLOTS.forEach((slot) => {
      if (!abilities[slot].draft.onHit.length || ov?.abilities?.[slot]?.parts) return;
      const { ranks, zeroAt } = pairsFor(ctx, 'P', slot);
      const sp = read(ctx, ctx.slotObj[slot], ranks, lv18);
      const dr = draftFromSpell(sp, usesMana, /@[^@]+@/.test(sp.tooltip) ? undefined : String(d.spells[SLOTS.indexOf(slot)].tooltip ?? ''), externalFor(ctx, ranks, lv18));
      for (const p of dr.onHit) {
        const l = scaleLinear({ base: p.base, ratios: p.ratios, dropped: [] }, zeroAt.map((z) => (z ? 0 : 1)));
        auto.push({ ...p, base: l.base, ratios: l.ratios });
      }
      names.push(`${abilities[slot].kit.name} (${slot})`);
    });
    if (auto.length) passive = { name: names.join(' + '), parts: auto, trigger: 'onHit', notes: ['persistent on-hit damage taken from the ability tooltip; arrays are per champion level (ability rank assumed from a standard skill order)'] };
  }

  const hasAllySupport = SLOTS.some((s) => abilities[s].kit.parts.some((p) => p.kind !== 'damage' && p.recipient === 'ally'));
  let archetype = archetypeFromTags(d.tags, hasAllySupport);
  if (ov?.archetype) { archetype = ov.archetype; applied.push('archetype'); }
  let adaptive: ChampionKit['adaptive'] = root.mAdaptiveForceToAbilityPowerWeight ? 'magic' : 'physical';
  const adaptiveNotes: string[] = [];
  {
    // game flag first; kits whose damage ratios are AP-only while the flag says physical (AP-scaling tanks) follow the ratios
    let ap = 0, ad = 0;
    const scan = (p: EffectPart) => {
      if (p.kind !== 'damage') return;
      for (const ra of p.ratios) {
        const c = Array.isArray(ra.coeff) ? Math.max(...ra.coeff.map(Math.abs)) : Math.abs(ra.coeff);
        if (ra.stat === 'ap') ap += c;
        if (ra.stat === 'ad' || ra.stat === 'bonusAd' || ra.stat === 'baseAd' || ra.stat === 'lethality') ad += c;
        for (const sc of ra.coeffScaling ?? []) { if (sc.stat === 'ap') ap += 0.3; else ad += 0.3; }
      }
    };
    SLOTS.forEach((sl) => abilities[sl].kit.parts.forEach(scan));
    passive?.parts.forEach(scan);
    if (adaptive === 'physical' && ad < 0.3 && ap > 1 && archetype !== 'fighter' && archetype !== 'marksman' && archetype !== 'assassin') {
      adaptive = 'magic';
      adaptiveNotes.push('adaptive set to magic from the kit ratios (AP-only damage scaling); the game flag (mAdaptiveForceToAbilityPowerWeight) says physical');
    }
  }
  if (ov?.adaptive) { adaptive = ov.adaptive; applied.push('adaptive'); }
  const client = clientChampion(Number(d.key));
  const { stats, attackRange, mismatches } = baseStats(root, d, usesMana);
  let attackType: ChampionKit['attackType'] = (client?.tacticalInfo?.attackType ?? (attackRange > 350 ? 'ranged' : 'melee')) === 'ranged' ? 'ranged' : 'melee';
  if (ov?.attackType) { attackType = ov.attackType; applied.push('attackType'); }
  const finalRange = ov?.attackRange ?? attackRange;
  if (ov?.attackRange) applied.push('attackRange');
  let autoUptime = AUTO_UPTIME[archetype];
  if (passive?.trigger === 'onHit') autoUptime += 0.1;
  if ((archetype === 'mage' || archetype === 'enchanter') && attackType === 'melee') autoUptime += 0.1;
  autoUptime = r(Math.min(0.9, autoUptime), 2);
  if (ov?.autoUptime !== undefined) { autoUptime = ov.autoUptime; applied.push('autoUptime'); }

  // ---- build style (D6) and the adaptive type that goes with it
  const kitForEvidence = { abilities: { Q: abilities.Q.kit, W: abilities.W.kit, E: abilities.E.kit, R: abilities.R.kit }, passive, base: stats, autoUptime };
  const evidence: StyleEvidence = { rec: recommendations(bin), kit: kitEvidence(kitForEvidence, String(d.passive?.description ?? '')), cls: classEvidence(id, d, root, client, attackType) };
  const decision = decideStyle(evidence, archetype, adaptive);
  const adaptiveBefore = adaptive;
  let buildStyle = decision.style;
  let styleManual: string | undefined;
  if (ov?.buildStyle) {
    if (!ov.buildStyleWhy) throw new Error(`${id}: buildStyle override needs buildStyleWhy`);
    buildStyle = ov.buildStyle; styleManual = ov.buildStyleWhy; applied.push('buildStyle');
  }
  if (!ov?.adaptive) adaptive = adaptiveFor(buildStyle, evidence, adaptive);
  if (adaptive !== adaptiveBefore) adaptiveNotes.push(`adaptive set to ${adaptive} to match the build style "${buildStyle}" (${styleManual ?? decision.why}); the first pass had ${adaptiveBefore} (game flag: ${evidence.cls.gameFlagAdaptive}, wiki: ${evidence.cls.wikiAdaptive ?? '?'})`);

  // ---- resource pool (D6): energy. max and base regeneration from the bin; kit refunds from the override, with the derivation as a note
  let resourcePool: ChampionKit['resourcePool'];
  if (SLOTS.some((s) => abilities[s].kit.costType === 'energy')) {
    const par = root.primaryAbilityResource ?? {};
    const max = mv(par['{726ee5cd}']), baseRegen = mv(par['{c4ab3550}']);
    if (par.arType !== 1 || !(max > 0) || !(baseRegen > 0)) throw new Error(`${id}: energy costs but no energy pool in the bin (${JSON.stringify(par).slice(0, 120)})`);
    const refund = ov?.resourceRefundPerSecond ?? 0;
    if (refund && !ov?.resourceRefundWhy) throw new Error(`${id}: resourceRefundPerSecond needs resourceRefundWhy`);
    resourcePool = { max, regenPerSecond: r(baseRegen + refund, 2) };
    adaptiveNotes.push(`energy pool ${max}, base regeneration ${baseRegen} per second (bin primaryAbilityResource)${refund ? `; in-fight income ${r(baseRegen + refund, 2)} per second = base + ${refund} from the kit's own refunds: ${ov!.resourceRefundWhy}` : ''}`);
  }

  const partial = SLOTS.filter((s) => abilities[s].issues.length > 0);
  // an ultimate on a real cooldown with no parts means its value is not captured: never 'full'
  const rKit = abilities.R.kit;
  const rUnmodelled = rKit.parts.length === 0 && rKit.cooldown[rKit.cooldown.length - 1] >= 20;
  if (rUnmodelled && !partial.includes('R')) {
    partial.push('R');
    if (!(rKit.notes ?? []).some((n) => /^approximate:/.test(n))) rKit.notes = [...(rKit.notes ?? []), rKit.utilityShare !== undefined
      ? `approximate: utility ultimate without a damage / heal / shield part — its value is carried by utilityShare ${rKit.utilityShare} (judgment)`
      : 'approximate: utility ultimate without a damage / heal / shield part — its value (and therefore ultimate haste) is not captured'];
  }
  let parseQuality: ChampionKit['parseQuality'] = partial.length ? 'partial' : 'full';
  if (ov?.parseQuality) { parseQuality = ov.parseQuality; applied.push('parseQuality'); }
  const notes: string[] = [...(ov?.notes ?? []), ...adaptiveNotes];
  if (parseQuality === 'partial' && partial.length) notes.push(`partial: approximated abilities ${partial.join(', ')} (see their notes)`);
  for (const m of mismatches) notes.push(`base stat mismatch bin vs Data Dragon — ${m} (bin used)`);

  // ---- calculator metadata (docs/SPEC-damage.md §1, §3): labels, alternatives, per-hit amounts, icons. Applied last, so nothing
  // above (adaptive, build style, quality) sees it; src/lib/part-meta.ts explains why the fight model does not see it either.
  const preMeta: Record<string, string[]> = {};
  const metaDraft: Record<string, unknown[]> = {};
  const withMeta = (key: string, parts: EffectPart[], n: number): EffectPart[] => {
    if (parts.length === 0 && !PART_META[key]) return [];
    preMeta[key] = parts.map(describePart);
    if (NO_META) return stripProvenance(parts);
    if (META_DRAFT) {
      metaDraft[key] = parts.map((p) => { const pv = p as EffectPart & PartProvenance; return { describe: describePart(p), src: pv._src, levelScaled: !!pv._levelScaled, variants: pv._variants?.map((v) => `${v.w}x${v.name} = ${describePart(v.part)}`), kind: p.kind, perSecond: !!p.perSecond, recipient: p.recipient, canCrit: !!p.canCrit, hitShare: p.hitShare }; });
      if (!PART_META[key] || PART_META[key].length !== parts.length) return stripProvenance(parts);
    }
    const out = applyPartMeta(key, parts, PART_META[key], n);
    // variant conditions (src/variant-conditions.ts): one per alternative, in part order
    const groups = [...new Set(out.filter((p) => p.variantOf).map((p) => p.variantOf!))];
    for (const g of groups) {
      const conds = VARIANT_CONDITIONS[`${key}.${g}`];
      const members = out.filter((p) => p.variantOf === g);
      if (!conds || conds.length !== members.length) throw new Error(`${key}: variant group "${g}" needs ${members.length} conditions in src/variant-conditions.ts (has ${conds?.length ?? 0})`);
      members.forEach((p, j) => { p.variantCondition = conds[j]; });
    }
    usedConditions.push(...groups.map((g) => `${key}.${g}`));
    // an ability value that grows with champion level is collapsed to the typical level of each rank: say so (the calculator flags it)
    const slot = key.split('.')[1] as Slot | 'P';
    if (slot !== 'P') {
      const lv = levelsForRanks(slot, n).join('/');
      for (const p of out) if ((p as EffectPart & PartProvenance)._levelScaled) p.blend = `${p.blend ? p.blend + '; ' : ''}grows with champion level: the value at level ${lv} is used for rank${n > 1 ? 's' : ''} 1-${n}`;
    }
    return stripProvenance(out);
  };
  for (const slot of SLOTS) { const ak = abilities[slot].kit; ak.parts = withMeta(`${id}.${slot}`, ak.parts, ak.maxRank); }
  // ---- crowd control, self-shield, dash (rune round): wiki keywords + bin tags, hand decisions in src/cc-overrides.ts
  const ccOf = (slot: Slot | 'P', tags: string[], kitSelfShield: boolean) => {
    const files = (WIKI_INDEX[id]?.files ?? []).filter((f) => f.slot === (slot === 'P' ? 'I' : slot)).map((f) => f.file);
    const w = wikiEvidence(path.join(PKG, 'wiki-cache'), files);
    const b = binEvidence(tags);
    const o = CC_OVERRIDES[`${id}.${slot}`];
    if (o) usedCcOverrides.add(`${id}.${slot}`);
    const cc = CC_ORDER.filter((c) => (o?.cc ? o.cc.includes(c) : w.cc.has(c)));
    const dash = o?.dash ?? (w.dash ? 'dash' : w.blink ? 'blink' : 'none');
    const selfShield = o?.selfShield ?? (kitSelfShield || w.shieldSelf);
    const wImm = [...w.cc].some((c) => IMMOBILIZE.has(c)), wMove = w.dash || w.blink;
    // The bin's immobilize tags are complete enough to contradict the wiki in both directions; its dash and shield tags are not
    // (many dashes and passive shields carry none), so for those only a bin YES against a wiki NO needs a decision. Every
    // "wiki yes, bin silent" case was read sentence by sentence (REVIEW.md §18) and is counted in meta.
    const disagree = (wImm !== b.immobilize && o?.cc === undefined) || (!wMove && (b.dash || b.blink) && o?.dash === undefined) || (!w.shield && b.shield && o?.selfShield === undefined && !kitSelfShield);
    if (disagree) ccDisagreements.push(`${id}.${slot}: wiki imm=${wImm} move=${wMove} shield=${w.shield} / bin imm=${b.immobilize} move=${b.dash || b.blink} shield=${b.shield}`);
    if (o === undefined && ((wMove && !(b.dash || b.blink)) || (w.shieldSelf && !b.shield))) ccWikiOnly.push(`${id}.${slot}`);
    ccEvidence[`${id}.${slot}`] = { wikiCc: [...w.cc], wikiDash: w.dash, wikiBlink: w.blink, wikiShieldSelf: w.shieldSelf, binImmobilize: b.immobilize, binDash: b.dash, binBlink: b.blink, binShield: b.shield, ...(o ? { decidedByHand: o.why } : {}) };
    return { ...(cc.length ? { cc } : {}), ...(selfShield ? { selfShield: true } : {}), dash: dash as 'dash' | 'blink' | 'none' };
  };
  for (const slot of SLOTS) {
    const ak = abilities[slot].kit;
    Object.assign(ak, ccOf(slot, abilities[slot].spell.tags, ak.parts.some((p) => p.kind === 'shield' && p.recipient === 'self')));
  }
  if (!passive) passive = { name: d.passive.name, parts: [], trigger: 'none', notes: ['no damage / heal / shield of its own in the kit (listed for its name and icon; trigger none = ignored by the fight model)'] };
  passive.parts = withMeta(`${id}.P`, passive.parts, 18);
  passive.icon = String(d.passive.image.full);
  Object.assign(passive, ccOf('P', passiveSpell?.tags ?? [], passive.parts.some((p) => p.kind === 'shield' && p.recipient === 'self')));
  const allCc = [...SLOTS.flatMap((sl) => abilities[sl].kit.cc ?? []), ...(passive.cc ?? [])];
  const hasImmobilize = allCc.some((c) => IMMOBILIZE.has(c));
  const hasSelfShield = SLOTS.some((sl) => abilities[sl].kit.selfShield) || !!passive.selfShield;
  const hasDash = SLOTS.some((sl) => abilities[sl].kit.dash && abilities[sl].kit.dash !== 'none') || (!!passive.dash && passive.dash !== 'none');

  const kit: ChampionKit = {
    id, key: Number(d.key), name: d.name, tags: d.tags, archetype, adaptive, attackType, attackRange: finalRange,
    resource: d.partype || 'None', usesMana, base: stats, autoUptime, buildStyle,
    ...(resourcePool ? { resourcePool } : {}),
    hasImmobilize, hasSelfShield, hasDash,
    abilities: { Q: abilities.Q.kit, W: abilities.W.kit, E: abilities.E.kit, R: abilities.R.kit },
    ...(passive ? { passive } : {}),
    parseQuality, overridesApplied: applied, icon: d.image.full,
    ...(notes.length ? { notes } : {}),
  };
  return { preMeta, metaDraft, kit, abilities, passiveSpell, passiveDraft, statMismatches: mismatches, style: { evidence, decision, ...(styleManual ? { manual: styleManual } : {}), adaptiveBefore } };
}

// ---------------------------------------------------------------- dump (review aid)
function dump(b: ChampBuilt, verbose: boolean): string {
  const k = b.kit;
  const lines: string[] = [];
  lines.push(`\n### ${k.id} [${k.tags.join('+')}] ${k.archetype}/${k.adaptive} ${k.attackType} ${k.resource} auto=${k.autoUptime} q=${k.parseQuality} ov=${k.overridesApplied.join(',')}`);
  const ps = b.passiveSpell;
  if (ps) {
    const used = new Set((b.passiveDraft?.usedNames ?? []).map((x) => x.toLowerCase()));
    lines.push(`P "${ddragon().data[k.id].passive.name}" TIP: ${(b.passiveDraft?.plain ?? '').slice(0, verbose ? 900 : 420)}`);
    const calcs = Object.values(ps.calcs).map((c) => `${used.has(c.name.toLowerCase()) ? '' : '*'}${c.name}=${describeRankValue({ ...c.value, base: [c.value.base[0], c.value.base[17]], ratios: Object.fromEntries(Object.entries(c.value.ratios).map(([kk, v]) => [kk, [v[0], v[17]]])) })}`);
    if (calcs.length) lines.push(`  CALCS: ${calcs.join('; ').slice(0, verbose ? 2000 : 700)}`);
    if (b.passiveDraft?.parts.length || b.passiveDraft?.onHit.length) lines.push(`  AUTO-P(not used): ${[...b.passiveDraft.parts, ...b.passiveDraft.onHit].map(describePart).join(' || ')}`);
  }
  if (k.passive) lines.push(`  PASSIVE(${k.passive.trigger}) ${k.passive.name}: ${k.passive.parts.map(describePart).join(' || ')}`);
  for (const slot of SLOTS) {
    const a = b.abilities[slot];
    const ak = a.kit;
    const used = new Set(a.draft.usedNames.map((x) => x.toLowerCase()));
    lines.push(`${slot} "${ak.name}" cd ${ak.cooldown.join('/')}${ak.cooldownStartsOnEnd ? '(onEnd)' : ''} cost ${ak.cost.join('/')} ${ak.costType}${ak.costPerSecond ? ' +' + ak.costPerSecond.join('/') + '/s' : ''} ${ak.targeting}${ak.isToggle ? ' TOGGLE' : ''}${a.spell.toggleFlag ? ' (binToggleFlag)' : ''}${ak.charges ? ` charges ${ak.charges.max}@${ak.charges.recharge.join('/')}` : ''}${ak.cooldownIgnoresHaste ? ' noHaste' : ''}`);
    lines.push(`  TIP: ${a.draft.plain.replace(/\{spellmodifierdescriptionappend\}/g, '').slice(0, verbose ? 1500 : 520)}`);
    const calcs = Object.values(a.spell.calcs).filter((c) => verbose || !used.has(c.name.toLowerCase())).map((c) => `${used.has(c.name.toLowerCase()) ? '' : '*'}${c.name}=${describeRankValue(c.value)}`);
    if (calcs.length) lines.push(`  CALCS: ${calcs.join('; ').slice(0, verbose ? 3000 : 600)}`);
    if (verbose) lines.push(`  DV: ${Object.entries(a.spell.dataValues).map(([n, v]) => `${n}=${v[0] === v[v.length - 1] ? v[0] : v.join('/')}`).join('; ').slice(0, 1500)}`);
    lines.push(`  PARTS: ${ak.parts.map(describePart).join(' || ') || '(none)'}`);
    if (a.draft.onHit.length) lines.push(`  ONHIT: ${a.draft.onHit.map(describePart).join(' || ')}`);
    if (ak.notes?.length) lines.push(`  NOTES: ${ak.notes.join(' ;; ').slice(0, 500)}`);
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------- main
const args = process.argv.slice(2);
const dumpArg = args.find((a) => a.startsWith('--dump'));
/** --meta-draft=file: write the parts as they are before src/part-meta.ts (with provenance) and tolerate missing / stale entries */
const META_DRAFT = args.find((a) => a.startsWith('--meta-draft='))?.split('=')[1];
/** --no-meta: write the kits without src/part-meta.ts applied (labels, alternatives, per-hit amounts): the rotation-check baseline */
const NO_META = args.includes('--no-meta');
const verbose = args.includes('--verbose');
const only = args.filter((a) => !a.startsWith('--'));
const overrides = await loadOverrides();
const dd = ddragon();
const ids = Object.keys(dd.data).sort().filter((id) => only.length === 0 || only.includes(id));
for (const id of Object.keys(overrides)) if (!dd.data[id]) throw new Error(`override for unknown champion ${id}`);
for (const id of Object.keys(UTILITY_ULTIMATES)) if (!dd.data[id]) throw new Error(`utility table: unknown champion ${id}`);

if (args.includes('--names')) {
  // helper for writing overrides: calculation and data value names per spell object (any object with --spell=Name)
  const want = args.find((a) => a.startsWith('--spell='))?.split('=')[1];
  for (const id of ids) {
    const bin = loadBin(id);
    const root = rootRecord(bin);
    const objs: [string, any][] = [];
    if (want) { for (const [k, v] of Object.entries<any>(bin)) if (v?.__type === 'SpellObject' && new RegExp(want, 'i').test(k)) objs.push([k.split('/').pop()!, v]); }
    else {
      SLOTS.forEach((sl, i) => objs.push([sl, findSpell(bin, id, root.spellNames[i])]));
      if (root.mCharacterPassiveSpell) objs.push(['P', bin[root.mCharacterPassiveSpell]]);
    }
    for (const [label, obj] of objs) {
      if (!obj) continue;
      const n = Math.min(6, Math.max(1, ...(obj.mSpell?.DataValues ?? []).map((d: any) => (d.values?.length ?? 2) - 1)));
      const sp = readSpell(bin, obj, [1, 3, n >= 5 ? 5 : n], [1, 9, 18]);
      console.log(`${id} ${label} [${sp.objectName}] cd ${sp.cooldown.join('/')} ammo ${sp.maxAmmo ?? '-'} tags ${sp.tags.join(',')}`);
      console.log('   CALC ' + Object.values(sp.calcs).map((c) => `${c.name}=${describeRankValue(c.value)}`).join('; ').slice(0, 1800));
      console.log('   DV ' + Object.entries(sp.dataValues).map(([k, v]) => `${k}=${v[0] === v[2] ? v[0] : v.join('/')}`).join('; ').slice(0, 1400));
      if (args.includes('--tip')) console.log('   TIP ' + draftFromSpell(sp, true).plain.slice(0, 900));
    }
  }
  process.exit(0);
}
if (args.includes('--list-spells')) {
  for (const id of ids) {
    const bin = loadBin(id);
    console.log(id + ': ' + Object.entries<any>(bin).filter(([, v]) => v?.__type === 'SpellObject' && (Object.keys(v.mSpell?.mSpellCalculations ?? {}).length > 0)).map(([k, v]) => `${k.split('/').pop()}(${Object.keys(v.mSpell.mSpellCalculations).length})`).join(' '));
  }
  process.exit(0);
}
const built = ids.map((id) => buildChampion(id, overrides[id]));
if (only.length === 0) {
  const unusedCc = Object.keys(CC_OVERRIDES).filter((k) => !usedCcOverrides.has(k));
  if (unusedCc.length) throw new Error(`src/cc-overrides.ts has entries for unknown abilities: ${unusedCc.join(', ')}`);
  if (ccDisagreements.length) throw new Error(`wiki and bin disagree on crowd control / dash / shield without a decision in src/cc-overrides.ts:\n  ${ccDisagreements.join('\n  ')}`);
}
if (!NO_META && !META_DRAFT && only.length === 0) {
  const unused = Object.keys(VARIANT_CONDITIONS).filter((k) => !usedConditions.includes(k));
  if (unused.length) throw new Error(`src/variant-conditions.ts has entries for groups that do not exist: ${unused.join(', ')}`);
}

// Index-based overrides (mix / drop / patch) refer to positions in the heuristic draft. The lock file pins the draft they were
// written against, so a later change to the heuristics cannot silently re-point them.
{
  const lockPath = path.join(PKG, 'overrides', 'heuristic-lock.json');
  const current: Record<string, string[]> = {};
  for (const b of built) {
    const ov = overrides[b.kit.id];
    for (const slot of SLOTS) {
      const ao = ov?.abilities?.[slot];
      if (ao && (ao.mix || ao.drop || ao.patch)) current[`${b.kit.id}.${slot}`] = b.abilities[slot].draft.parts.map(describePart);
    }
  }
  // The calculator metadata (src/part-meta.ts) is index-based too: its lock pins the parts each entry was written for.
  const metaLockPath = path.join(PKG, 'overrides', 'part-meta-lock.json');
  const metaCurrent: Record<string, string[]> = {};
  for (const b of built) Object.assign(metaCurrent, b.preMeta);
  if (args.includes('--write-lock')) {
    if (only.length) throw new Error('--write-lock needs a full run');
    fs.writeFileSync(lockPath, JSON.stringify(current, null, 1) + '\n');
    fs.writeFileSync(metaLockPath, JSON.stringify(metaCurrent, null, 1) + '\n');
    console.log(`heuristic lock written: ${Object.keys(current).length} abilities; part-meta lock: ${Object.keys(metaCurrent).length} abilities / passives`);
  } else if (fs.existsSync(lockPath)) {
    const lock: Record<string, string[]> = readJson(lockPath);
    const bad = Object.keys(current).filter((k) => JSON.stringify(lock[k]) !== JSON.stringify(current[k]));
    if (bad.length) throw new Error(`heuristic draft changed under index-based overrides (${bad.join(', ')}). Review those overrides, then run "node src/generate.ts --write-lock".`);
    if (!META_DRAFT && !NO_META) {
      if (!fs.existsSync(metaLockPath)) throw new Error('overrides/part-meta-lock.json is missing: run "node src/generate.ts --write-lock" after reviewing src/part-meta.ts');
      const mlock: Record<string, string[]> = readJson(metaLockPath);
      const mbad = Object.keys(metaCurrent).filter((k) => (only.length === 0 || only.includes(k.split('.')[0])) && JSON.stringify(mlock[k]) !== JSON.stringify(metaCurrent[k]));
      if (mbad.length) throw new Error(`parts changed under src/part-meta.ts entries (${mbad.join(', ')}). Review the labels / splits of those parts, then run "node src/generate.ts --write-lock".`);
    }
  } else throw new Error('overrides/heuristic-lock.json is missing: run "node src/generate.ts --write-lock" after reviewing index-based overrides');
  if (META_DRAFT) {
    const all: Record<string, unknown[]> = {};
    for (const b of built) Object.assign(all, b.metaDraft);
    fs.writeFileSync(META_DRAFT, JSON.stringify(all, null, 1) + '\n');
    console.log(`meta draft written: ${META_DRAFT} (${Object.keys(all).length} keys)`);
    process.exit(0);
  }
}
if (dumpArg) {
  const text = built.map((b) => dump(b, verbose)).join('\n');
  const file = dumpArg.split('=')[1];
  if (file) { fs.writeFileSync(file, text + '\n'); console.log(`dump written: ${file} (${text.length} chars)`); } else console.log(text);
} else {
  if (only.length) throw new Error('refusing to write the output file for a champion subset; use --dump');
  const kits = built.map((b) => b.kit);
  const count = <T extends string>(f: (k: ChampionKit) => T) => kits.reduce((acc, k) => ((acc[f(k)] = (acc[f(k)] ?? 0) + 1), acc), {} as Partial<Record<T, number>>);
  const abil = kits.flatMap((k) => SLOTS.map((s) => k.abilities[s]));
  const file: ChampionKitsFile = {
    meta: {
      patch: PATCH,
      generatedAt: new Date().toISOString(),
      counts: {
        champions: kits.length,
        byParseQuality: { full: 0, partial: 0, fallback: 0, ...count((k) => k.parseQuality) },
        byArchetype: { marksman: 0, mage: 0, assassin: 0, fighter: 0, tank: 0, enchanter: 0, ...count((k) => k.archetype) },
        overrides: kits.filter((k) => k.overridesApplied.length > 0).length,
        abilitiesWithParts: abil.filter((a) => a.parts.length > 0).length,
        abilitiesWithoutParts: abil.filter((a) => a.parts.length === 0).length,
        toggles: abil.filter((a) => a.isToggle).length,
        utilityUltimates: kits.filter((k) => k.abilities.R.utilityShare !== undefined).length,
        byBuildStyle: count((k) => k.buildStyle ?? 'none') as Record<string, number>,
        attackModifiers: abil.filter((a) => a.attackModifier).length,
        healthCosts: abil.filter((a) => a.healthCost).length,
        resourcePools: kits.filter((k) => k.resourcePool).length,
        withImmobilize: kits.filter((k) => k.hasImmobilize).length,
        withSelfShield: kits.filter((k) => k.hasSelfShield).length,
        withDash: kits.filter((k) => k.hasDash).length,
      },
      sources: {
        ddragon: `championFull.json ${dd.version}`,
        cdragon: `characters/<champion>.bin.json + lol.stringtable.json, ${readJson(path.join(RAW, 'cdragon/content-metadata.json')).version}`,
        overrides: 'packages/kits/overrides/*.ts',
      },
      conventions: [
        'ability arrays (cooldown, cost, base, array coeff) have maxRank entries; passive part arrays have 18 entries indexed by champion level',
        'a part is the amount one cast realistically delivers to one enemy champion (or one ally for heals/shields); AoE scaling is the engine\'s job via targeting/maxTargets',
        'perSecond parts are per second while active; duration (when known) is how long one cast keeps dealing it',
        'values that scale with champion level are collapsed to the level at which the rank is typical: basic ranks 1-5 -> levels 1/4/7/10/13, ultimate ranks -> 6/11/16',
        'health regen / mana regen are per 5 seconds, [level-1 value, growth per level]',
        'attackSpeedRatio falls back to base attack speed when the bin has no separate ratio',
        'Ratio.coeffScaling, AbilityKit.cooldownIgnoresHaste, AbilityKit.utilityShare / utilityRationale / attackModifier, ChampionKit.buildStyle / resourcePool and ChampionKit.notes are additive extensions to SPEC §4',
        'buildStyle (release-fixlist D6): how the champion is itemised (crit | onhit | lethality | bruiser | ap-bruiser | mage | tank | enchanter); adaptive is the damage type of that build',
        'attackModifier { attacks: N } (D6): the parts are the total delivered by the champion\'s next N basic attacks; hits are limited by attacks landed, no attacks are added',
        'resourcePool { max, regenPerSecond } (D6): energy; max and base regeneration from the bin, regenPerSecond includes the kit\'s own in-fight refunds (see the champion notes)',
        `passive-only abilities without a cooldown in the data carry a ${PASSIVE_PLACEHOLDER_COOLDOWN} s placeholder cooldown (never cast in a fight); always-available toggles carry 1 s`,
        'utilityShare (0-0.5, ultimates only so far): value that is not damage / heal / shield; intended meaning: additional output = utilityShare x (rest of the champion\'s offense) / (1 - utilityShare), gated by ultimate availability. Scale 0.10 minor / 0.20 significant / 0.30 defining (src/utility.ts). Not yet used by the engine.',
        `autoUptime archetype defaults: ${JSON.stringify(AUTO_UPTIME)}; +0.10 with a persistent on-hit passive, +0.10 for melee mages/enchanters, cap 0.90; per-champion overrides are listed in overridesApplied`,
      ],
    },
    kits,
  };
  // evidence behind cc / selfShield / dash, for REVIEW.md §18
  fs.writeFileSync(path.join(PKG, 'cc-evidence.json'), JSON.stringify({ note: 'Written by src/generate.ts: wiki keywords and bin tags per ability (P = passive); decidedByHand = src/cc-overrides.ts. wikiOnly = a dash or self-shield the wiki states and the bin does not tag (accepted after reading each sentence).', wikiOnly: ccWikiOnly, abilities: ccEvidence }, null, 1) + '\n');
  // evidence behind buildStyle / adaptive, for REVIEW.md (scripts/review.ts)
  fs.writeFileSync(path.join(PKG, 'build-style-evidence.json'), JSON.stringify({
    note: 'Written by src/generate.ts. One row per champion: the evidence columns behind ChampionKit.buildStyle and adaptive (rule: src/lib/buildstyle.ts).',
    rows: built.map((b) => ({
      id: b.kit.id, archetype: b.kit.archetype, buildStyle: b.kit.buildStyle, adaptive: b.kit.adaptive, adaptiveFirstPass: b.style.adaptiveBefore,
      decidedBy: b.style.manual ? 'hand' : b.style.decision.by, why: b.style.manual ?? b.style.decision.why,
      votes: b.style.decision.votes, rec: b.style.evidence.rec, kit: b.style.evidence.kit, cls: b.style.evidence.cls,
    })),
  }, null, 1) + '\n');
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(file, null, 1) + '\n');
  console.log(`wrote ${OUT_FILE}: ${kits.length} kits`, JSON.stringify(file.meta.counts));
}
