#!/usr/bin/env node
// Structural validation of data/generated/champion-kits.json against the SPEC §4 types
// (src/types.ts). Exit code 1 on any error.   npm run validate
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AbilityKit, ChampionKit, ChampionKitsFile, EffectPart, Ratio } from '../src/types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..', '..');
const file: ChampionKitsFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/generated/champion-kits.json'), 'utf8'));
const dd = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/raw/ddragon/championFull.json'), 'utf8')).data;

const STATS = new Set(['ap', 'ad', 'bonusAd', 'baseAd', 'maxHealth', 'bonusHealth', 'armor', 'bonusArmor', 'mr', 'bonusMr', 'maxMana', 'bonusMana', 'lethality', 'critChance', 'attackSpeed', 'moveSpeed', 'targetMaxHealth', 'targetCurrentHealth', 'targetMissingHealth']);
const ARCH = new Set(['marksman', 'mage', 'assassin', 'fighter', 'tank', 'enchanter']);
const errors: string[] = [];
const warnings: string[] = [];
const err = (m: string) => errors.push(m);
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const numArr = (a: unknown, n: number): a is number[] => Array.isArray(a) && a.length === n && a.every(num);
const KEYS = {
  part: new Set(['kind', 'damageType', 'base', 'ratios', 'perSecond', 'duration', 'appliesOnHit', 'canCrit', 'recipient', 'hitShare', 'label', 'variantOf', 'variantWeight', 'variantCondition', 'blend', 'hits']),
  ability: new Set(['slot', 'name', 'maxRank', 'cooldown', 'cooldownStartsOnEnd', 'cost', 'costPerSecond', 'costType', 'isToggle', 'charges', 'targeting', 'maxTargets', 'parts', 'notes', 'cooldownIgnoresHaste', 'utilityShare', 'utilityRationale', 'attackModifier', 'healthCost', 'icon', 'cc', 'selfShield', 'dash']),
  passive: new Set(['name', 'parts', 'trigger', 'notes', 'icon', 'cc', 'selfShield', 'dash']),
  kit: new Set(['id', 'key', 'name', 'tags', 'archetype', 'adaptive', 'attackType', 'attackRange', 'resource', 'usesMana', 'base', 'autoUptime', 'abilities', 'passive', 'parseQuality', 'overridesApplied', 'icon', 'notes', 'buildStyle', 'resourcePool', 'hasImmobilize', 'hasSelfShield', 'hasDash']),
};
const unknownKeys = (o: object, allowed: Set<string>, where: string) => { for (const k of Object.keys(o)) if (!allowed.has(k)) err(`${where}: unknown field "${k}"`); };

function checkRatio(ra: Ratio, n: number, where: string) {
  if (!STATS.has(ra.stat)) err(`${where}: invalid ratio stat "${ra.stat}"`);
  // plausibility: health-based coefficients are fractions (a value above 1 means percent points slipped through)
  const maxC = Array.isArray(ra.coeff) ? Math.max(...ra.coeff.map(Math.abs)) : Math.abs(ra.coeff);
  if (/Health/.test(ra.stat) && maxC > 1) err(`${where}: ${ra.stat} coefficient ${maxC} is above 100% of the health pool`);
  if (/^target/.test(ra.stat) && !ra.stat.includes('Missing') && maxC > 0.4) warnings.push(`${where}: ${ra.stat} coefficient ${maxC} is unusually large`);
  if (maxC > 12) warnings.push(`${where}: ${ra.stat} coefficient ${maxC} is unusually large`);
  if (!(num(ra.coeff) || numArr(ra.coeff, n))) err(`${where}: ratio coeff must be a number or ${n} numbers`);
  for (const sc of ra.coeffScaling ?? []) {
    if (!STATS.has(sc.stat)) err(`${where}: invalid coeffScaling stat "${sc.stat}"`);
    if (!(num(sc.coeff) || numArr(sc.coeff, n))) err(`${where}: coeffScaling coeff must be a number or ${n} numbers`);
  }
}
function checkPart(p: EffectPart, n: number, where: string) {
  unknownKeys(p, KEYS.part, where);
  if (!['damage', 'heal', 'shield'].includes(p.kind)) err(`${where}: kind ${p.kind}`);
  if (p.kind === 'damage' && !['physical', 'magic', 'true'].includes(p.damageType as string)) err(`${where}: damage part needs damageType`);
  if (p.kind !== 'damage' && p.damageType !== undefined) err(`${where}: ${p.kind} part must not have damageType`);
  if (!numArr(p.base, n)) err(`${where}: base must have ${n} finite numbers (has ${Array.isArray(p.base) ? (p.base as unknown[]).length : typeof p.base})`);
  if (!Array.isArray(p.ratios)) err(`${where}: ratios missing`);
  else p.ratios.forEach((ra, i) => checkRatio(ra, n, `${where}.ratios[${i}]`));
  if (p.recipient !== undefined && !['enemy', 'self', 'ally'].includes(p.recipient)) err(`${where}: recipient ${p.recipient}`);
  if (p.kind === 'damage' && p.recipient !== 'enemy') err(`${where}: damage part must target the enemy`);
  if (p.kind !== 'damage' && p.recipient === 'enemy') err(`${where}: ${p.kind} part cannot target the enemy`);
  if (p.hitShare !== undefined && !(num(p.hitShare) && p.hitShare > 0 && p.hitShare <= 1)) err(`${where}: hitShare must be in (0, 1]`);
  if (p.duration !== undefined && !(num(p.duration) && p.duration > 0)) err(`${where}: duration must be positive`);
  for (const f of ['perSecond', 'appliesOnHit', 'canCrit'] as const) if (p[f] !== undefined && typeof p[f] !== 'boolean') err(`${where}: ${f} must be boolean`);
  // calculator fields (docs/SPEC-damage.md §1)
  if (typeof p.label !== 'string' || !/^[A-Z0-9][A-Za-z0-9 ()%/+',.:&!?-]{0,58}$/.test(p.label)) err(`${where}: every part needs a short plain label (has ${JSON.stringify(p.label)})`);
  if (p.blend !== undefined && !(typeof p.blend === 'string' && p.blend.length >= 8 && p.blend.length <= 220)) err(`${where}: blend must be a short sentence`);
  if (p.hits !== undefined && !((num(p.hits) && p.hits > 0 && p.hits <= 60) || (numArr(p.hits, n) && p.hits.every((x) => x > 0 && x <= 60)))) err(`${where}: hits must be a positive number or ${n} positive numbers`);
  if ((p.variantOf === undefined) !== (p.variantWeight === undefined)) err(`${where}: variantOf and variantWeight go together`);
  if (p.variantOf !== undefined && !(typeof p.variantOf === 'string' && /^[a-z0-9][a-z0-9-]{0,30}$/.test(p.variantOf))) err(`${where}: variantOf "${p.variantOf}"`);
  if (p.variantWeight !== undefined && !(num(p.variantWeight) && p.variantWeight > 0 && p.variantWeight <= 1)) err(`${where}: variantWeight must be in (0, 1]`);
  if ((p.variantOf === undefined) !== (p.variantCondition === undefined)) err(`${where}: variantCondition goes with variantOf (every alternative says when it applies)`);
  if (p.variantCondition !== undefined) {
    const c = p.variantCondition;
    for (const k of Object.keys(c)) if (!['targetHealthBelowPercent', 'targetHealthAbovePercent', 'stacks', 'empowered', 'note'].includes(k)) err(`${where}: variantCondition has an unknown field "${k}"`);
    for (const k of ['targetHealthBelowPercent', 'targetHealthAbovePercent'] as const) if (c[k] !== undefined && !(num(c[k]) && c[k]! >= 0 && c[k]! <= 100)) err(`${where}: variantCondition.${k} must be 0..100`);
    if (c.stacks !== undefined && !(Number.isInteger(c.stacks) && c.stacks >= 0)) err(`${where}: variantCondition.stacks`);
    if (c.empowered !== undefined && typeof c.empowered !== 'boolean') err(`${where}: variantCondition.empowered`);
    if (c.note !== undefined && !(typeof c.note === 'string' && c.note.length >= 3 && c.note.length <= 160)) err(`${where}: variantCondition.note`);
    if (Object.keys(c).length === 0) err(`${where}: empty variantCondition`);
  }
  const zero = Array.isArray(p.base) && p.base.every((x) => x === 0) && p.ratios.every((ra) => (Array.isArray(ra.coeff) ? ra.coeff.every((c) => c === 0) : ra.coeff === 0) && !ra.coeffScaling);
  if (zero) err(`${where}: part is all zeros`);
  if (Array.isArray(p.base) && p.base.some((x) => x < 0)) warnings.push(`${where}: negative base value`);
}
/** variantOf groups: at least two alternatives, weights summing to 1, labels unique within the ability / passive. */
function checkGroups(parts: EffectPart[], where: string) {
  const groups = new Map<string, EffectPart[]>();
  for (const p of parts) if (p.variantOf !== undefined) groups.set(p.variantOf, [...(groups.get(p.variantOf) ?? []), p]);
  for (const [g, ps] of groups) {
    if (ps.length < 2) err(`${where}: variant group "${g}" has a single alternative`);
    const w = ps.reduce((t, p) => t + (p.variantWeight ?? 0), 0);
    if (Math.abs(w - 1) > 1e-6) err(`${where}: variant weights of "${g}" sum to ${w}`);
  }
  const labels = parts.map((p) => p.label);
  const dup = labels.filter((l, i) => labels.indexOf(l) !== i);
  if (dup.length) err(`${where}: duplicate part labels ${[...new Set(dup)].join(', ')}`);
}
const CC_TYPES = ['stun', 'root', 'knockup', 'knockback', 'pull', 'suppression', 'charm', 'fear', 'taunt', 'sleep', 'polymorph', 'silence', 'slow', 'blind', 'ground'];
const IMMOBILIZING = new Set(CC_TYPES.slice(0, 11));
/** crowd control / self-shield / dash fields (rune round), on an ability or the passive */
function checkMobility(o: { cc?: string[]; selfShield?: boolean; dash?: string }, where: string) {
  if (o.cc !== undefined && !(Array.isArray(o.cc) && o.cc.length > 0 && o.cc.every((c) => CC_TYPES.includes(c)) && new Set(o.cc).size === o.cc.length)) err(`${where}: cc must be a non-empty list of distinct crowd-control types (omit when none)`);
  if (o.selfShield !== undefined && o.selfShield !== true) err(`${where}: selfShield is true or absent`);
  if (!['dash', 'blink', 'none'].includes(o.dash as string)) err(`${where}: dash must be dash / blink / none`);
}
function checkAbility(a: AbilityKit, slot: string, where: string, ddSpell: any) {
  checkMobility(a, where);
  unknownKeys(a, KEYS.ability, where);
  if (a.slot !== slot) err(`${where}: slot ${a.slot}`);
  if (typeof a.name !== 'string' || !a.name) err(`${where}: name`);
  if (!Number.isInteger(a.maxRank) || a.maxRank < 1 || a.maxRank > 6) err(`${where}: maxRank ${a.maxRank}`);
  if (ddSpell && a.maxRank !== ddSpell.maxrank) err(`${where}: maxRank ${a.maxRank} != Data Dragon ${ddSpell.maxrank}`);
  const n = a.maxRank;
  if (!numArr(a.cooldown, n)) err(`${where}: cooldown must have ${n} numbers`);
  else if (a.cooldown.some((x) => !(x > 0))) err(`${where}: cooldown must be > 0 (${a.cooldown.join('/')})`);
  if (!numArr(a.cost, n)) err(`${where}: cost must have ${n} numbers`);
  else if (a.cost.some((x) => x < 0)) err(`${where}: negative cost`);
  if (a.costPerSecond !== undefined && !numArr(a.costPerSecond, n)) err(`${where}: costPerSecond must have ${n} numbers`);
  if (!['mana', 'energy', 'health', 'none', 'other'].includes(a.costType)) err(`${where}: costType ${a.costType}`);
  if (typeof a.isToggle !== 'boolean') err(`${where}: isToggle`);
  if (a.charges !== undefined) {
    if (!Number.isInteger(a.charges.max) || a.charges.max < 2) err(`${where}: charges.max`);
    if (!numArr(a.charges.recharge, n) || a.charges.recharge.some((x) => !(x > 0))) err(`${where}: charges.recharge must have ${n} positive numbers`);
  }
  if (!['single', 'aoe', 'global'].includes(a.targeting)) err(`${where}: targeting ${a.targeting}`);
  if (a.maxTargets !== undefined && !(Number.isInteger(a.maxTargets) && a.maxTargets >= 1)) err(`${where}: maxTargets`);
  if (!Array.isArray(a.parts)) err(`${where}: parts`);
  else { a.parts.forEach((p, i) => checkPart(p, n, `${where}.parts[${i}]`)); checkGroups(a.parts, where); }
  if (ddSpell && a.icon !== ddSpell.image?.full) err(`${where}: icon "${a.icon}" is not the Data Dragon spell image "${ddSpell.image?.full}"`);
  if (a.utilityShare !== undefined) {
    if (!(num(a.utilityShare) && a.utilityShare > 0 && a.utilityShare <= 0.5)) err(`${where}: utilityShare must be in (0, 0.5]`);
    if (typeof a.utilityRationale !== 'string' || a.utilityRationale.length < 10) err(`${where}: utilityShare needs a utilityRationale`);
    if (a.isToggle) err(`${where}: utilityShare on a toggle`);
  } else if (a.utilityRationale !== undefined) err(`${where}: utilityRationale without utilityShare`);
  if (a.attackModifier !== undefined) {
    if (!(Number.isInteger(a.attackModifier.attacks) && a.attackModifier.attacks >= 1 && a.attackModifier.attacks <= 10) || Object.keys(a.attackModifier).length !== 1) err(`${where}: attackModifier must be { attacks: 1..10 }`);
    if (!a.parts.some((p) => p.kind === 'damage')) err(`${where}: attackModifier on an ability without a damage part`);
    if (a.isToggle) err(`${where}: attackModifier on a toggle`);
  }
  if (a.healthCost !== undefined) {
    const h = a.healthCost;
    for (const k of Object.keys(h)) if (!['base', 'ratios', 'percentCurrent'].includes(k)) err(`${where}: healthCost has an unknown field "${k}"`);
    if (h.base !== undefined && !(numArr(h.base, n) && h.base.every((x) => x >= 0))) err(`${where}: healthCost.base must be ${n} non-negative numbers`);
    if (h.percentCurrent !== undefined && !(numArr(h.percentCurrent, n) && h.percentCurrent.every((x) => x >= 0 && x <= 50))) err(`${where}: healthCost.percentCurrent must be ${n} percentages (0..50)`);
    if (h.ratios !== undefined && !(Array.isArray(h.ratios) && h.ratios.every((r) => typeof r.stat === 'string' && (num(r.coeff) ? r.coeff >= 0 && r.coeff <= 1 : numArr(r.coeff, n) && r.coeff.every((x) => x >= 0 && x <= 1))))) err(`${where}: healthCost.ratios`);
    if (!h.base && !h.ratios?.length && !h.percentCurrent) err(`${where}: empty healthCost`);
    if (a.isToggle) err(`${where}: healthCost on a toggle (per-cast costs only)`);
  }
  // every ability the game charges health for carries the cost (costType 'health' with a zero `cost` array says nothing)
  if (a.costType === 'health' && a.healthCost === undefined && !(a.notes ?? []).some((x) => /health cost/i.test(x))) err(`${where}: costType "health" without healthCost (or a note saying why the health cost is not modelled)`);
  if (a.notes !== undefined && !(Array.isArray(a.notes) && a.notes.every((x) => typeof x === 'string'))) err(`${where}: notes`);
  if (a.isToggle && a.parts.some((p) => p.kind === 'damage' && !p.perSecond)) warnings.push(`${where}: toggle with a damage part that is not perSecond`);
  if ((a.notes ?? []).some((x) => /placeholder/.test(x)) && a.parts.length > 0 && !a.isToggle) err(`${where}: placeholder cooldown on an ability that has per-cast parts`);
}
function checkKit(k: ChampionKit) {
  const w = k.id;
  unknownKeys(k, KEYS.kit, w);
  const d = dd[k.id];
  if (!d) { err(`${w}: not a Data Dragon champion id`); return; }
  if (k.key !== Number(d.key)) err(`${w}: key`);
  if (k.name !== d.name) err(`${w}: name`);
  if (JSON.stringify(k.tags) !== JSON.stringify(d.tags)) err(`${w}: tags`);
  if (!ARCH.has(k.archetype)) err(`${w}: archetype ${k.archetype}`);
  if (!['physical', 'magic'].includes(k.adaptive)) err(`${w}: adaptive`);
  if (!['melee', 'ranged'].includes(k.attackType)) err(`${w}: attackType`);
  if (!(num(k.attackRange) && k.attackRange >= 100 && k.attackRange <= 700)) err(`${w}: attackRange ${k.attackRange}`);
  if (typeof k.resource !== 'string' || !k.resource) err(`${w}: resource`);
  if (k.usesMana !== (d.partype === 'Mana')) err(`${w}: usesMana does not match Data Dragon partype "${d.partype}"`);
  const b = k.base;
  for (const f of ['health', 'mana', 'armor', 'magicResist', 'attackDamage', 'healthRegen', 'manaRegen'] as const) if (!numArr(b[f], 2)) err(`${w}: base.${f} must be [value, growth]`);
  for (const f of ['attackSpeed', 'attackSpeedRatio', 'attackSpeedGrowthPercent', 'moveSpeed'] as const) if (!num(b[f])) err(`${w}: base.${f}`);
  if (!(b.health[0] > 300 && b.health[1] > 0)) err(`${w}: base health ${b.health}`);
  if (!(b.attackDamage[0] > 20)) err(`${w}: base attack damage`);
  if (!(b.attackDamage[1] > 0)) warnings.push(`${w}: attack damage growth is ${b.attackDamage[1]}`);
  if (!(b.attackSpeed > 0.3 && b.attackSpeed < 1 && b.attackSpeedRatio > 0.3 && b.attackSpeedRatio < 1)) err(`${w}: base attack speed`);
  if (!(b.moveSpeed >= 300 && b.moveSpeed <= 360)) err(`${w}: move speed ${b.moveSpeed}`);
  if (!k.usesMana && (b.mana[0] !== 0 || b.manaRegen[0] !== 0)) err(`${w}: non-mana champion with mana stats`);
  if (k.usesMana && !(b.mana[0] > 0)) err(`${w}: mana champion without mana`);
  if (Math.abs(b.attackDamage[0] - d.stats.attackdamage) > 0.011 || Math.abs(b.health[0] - d.stats.hp) > 0.011 || Math.abs(b.armor[0] - d.stats.armor) > 0.011) err(`${w}: base stats differ from Data Dragon`);
  if (!(num(k.autoUptime) && k.autoUptime >= 0 && k.autoUptime <= 1)) err(`${w}: autoUptime`);
  const slots = Object.keys(k.abilities ?? {});
  if (slots.join() !== 'Q,W,E,R') err(`${w}: abilities must be exactly Q, W, E, R (has ${slots.join()})`);
  (['Q', 'W', 'E', 'R'] as const).forEach((s, i) => { if (k.abilities[s]) checkAbility(k.abilities[s], s, `${w}.${s}`, d.spells[i]); });
  // summaries over the abilities and the passive
  const holders = [k.abilities.Q, k.abilities.W, k.abilities.E, k.abilities.R, ...(k.passive ? [k.passive] : [])];
  if (k.passive) checkMobility(k.passive, `${w}.passive`);
  if (k.hasImmobilize !== holders.some((h) => (h.cc ?? []).some((c) => IMMOBILIZING.has(c)))) err(`${w}: hasImmobilize does not match the cc lists`);
  if (k.hasSelfShield !== holders.some((h) => h.selfShield === true)) err(`${w}: hasSelfShield does not match`);
  if (k.hasDash !== holders.some((h) => h.dash === 'dash' || h.dash === 'blink')) err(`${w}: hasDash does not match`);
  // every champion has a passive object (for its name and icon); one without parts is ignored by the fight model (trigger none)
  if (!k.passive) err(`${w}: passive missing`);
  else {
    unknownKeys(k.passive, KEYS.passive, `${w}.passive`);
    if (typeof k.passive.name !== 'string' || !k.passive.name) err(`${w}.passive: name`);
    if (!['onHit', 'perSecond', 'onAbility', 'none'].includes(k.passive.trigger)) err(`${w}.passive: trigger`);
    if (!Array.isArray(k.passive.parts)) err(`${w}.passive: parts`);
    else if (k.passive.parts.length === 0 && k.passive.trigger !== 'none') err(`${w}.passive: no parts but trigger ${k.passive.trigger}`);
    else { k.passive.parts.forEach((p, i) => checkPart(p, 18, `${w}.passive.parts[${i}]`)); checkGroups(k.passive.parts, `${w}.passive`); }
    if (k.passive.icon !== d.passive?.image?.full) err(`${w}.passive: icon "${k.passive.icon}" is not the Data Dragon passive image "${d.passive?.image?.full}"`);
  }
  if (!['crit', 'onhit', 'lethality', 'bruiser', 'ap-bruiser', 'mage', 'tank', 'enchanter'].includes(k.buildStyle as string)) err(`${w}: buildStyle ${k.buildStyle}`);
  if ((k.buildStyle === 'mage' || k.buildStyle === 'ap-bruiser') && k.adaptive !== 'magic') err(`${w}: buildStyle ${k.buildStyle} with adaptive ${k.adaptive}`);
  if (['crit', 'lethality', 'bruiser'].includes(k.buildStyle as string) && k.adaptive !== 'physical') err(`${w}: buildStyle ${k.buildStyle} with adaptive ${k.adaptive}`);
  const energyCosts = (['Q', 'W', 'E', 'R'] as const).some((s) => k.abilities[s].costType === 'energy');
  if (energyCosts !== (k.resourcePool !== undefined)) err(`${w}: resourcePool must be present exactly when an ability has costType energy`);
  if (k.resourcePool !== undefined) {
    if (!(num(k.resourcePool.max) && k.resourcePool.max >= 100 && k.resourcePool.max <= 1000 && num(k.resourcePool.regenPerSecond) && k.resourcePool.regenPerSecond > 0 && k.resourcePool.regenPerSecond <= 60)) err(`${w}: resourcePool ${JSON.stringify(k.resourcePool)}`);
    if (k.usesMana) err(`${w}: resourcePool on a mana champion`);
  }
  if (!['full', 'partial', 'fallback'].includes(k.parseQuality)) err(`${w}: parseQuality`);
  if (k.parseQuality !== 'full') {
    const explained = (k.notes ?? []).length > 0 || (['Q', 'W', 'E', 'R'] as const).some((s) => (k.abilities[s].notes ?? []).some((x) => /^approximate:/.test(x)));
    if (!explained) err(`${w}: parseQuality ${k.parseQuality} without an explaining note`);
  }
  if (k.parseQuality === 'full') {
    for (const s of ['Q', 'W', 'E', 'R'] as const) if ((k.abilities[s].notes ?? []).some((x) => /^approximate:/.test(x))) err(`${w}.${s}: approximate note on a champion marked full`);
    const r = k.abilities.R;
    if (r.parts.length === 0 && r.cooldown[r.cooldown.length - 1] >= 20) err(`${w}.R: ultimate on a real cooldown without parts on a champion marked full`);
  }
  if (!Array.isArray(k.overridesApplied) || !k.overridesApplied.every((x) => typeof x === 'string')) err(`${w}: overridesApplied`);
  if (k.icon !== d.image.full) err(`${w}: icon`);
}

if (!file.meta || file.meta.patch !== '16.23.1') err('meta.patch must be 16.23.1');
if (!file.meta?.generatedAt || Number.isNaN(Date.parse(file.meta.generatedAt))) err('meta.generatedAt');
const ids = Object.keys(dd).sort();
if (!Array.isArray(file.kits)) err('kits must be an array');
else {
  const got = file.kits.map((k) => k.id);
  if (got.length !== ids.length || got.slice().sort().join() !== ids.join()) err(`kits must cover exactly the ${ids.length} Data Dragon champions (has ${got.length}; missing ${ids.filter((i) => !got.includes(i)).join(',') || '-'})`);
  if (new Set(got).size !== got.length) err('duplicate champion ids');
  file.kits.forEach(checkKit);
  const c = file.meta.counts;
  const cnt = (f: (k: ChampionKit) => boolean) => file.kits.filter(f).length;
  if (c.champions !== file.kits.length) err('meta.counts.champions');
  for (const q of ['full', 'partial', 'fallback'] as const) if (c.byParseQuality[q] !== cnt((k) => k.parseQuality === q)) err(`meta.counts.byParseQuality.${q}`);
  for (const a of ARCH) if ((c.byArchetype as any)[a] !== cnt((k) => k.archetype === a)) err(`meta.counts.byArchetype.${a}`);
  const abil = file.kits.flatMap((k) => (['Q', 'W', 'E', 'R'] as const).map((s) => k.abilities[s]));
  if (c.abilitiesWithParts !== abil.filter((a) => a.parts.length > 0).length || c.abilitiesWithoutParts !== abil.filter((a) => a.parts.length === 0).length) err('meta.counts.abilitiesWith(out)Parts');
  if (c.toggles !== abil.filter((a) => a.isToggle).length) err('meta.counts.toggles');
  if (c.utilityUltimates !== undefined && c.utilityUltimates !== cnt((k) => k.abilities.R.utilityShare !== undefined)) err('meta.counts.utilityUltimates');
  if (c.overrides !== cnt((k) => k.overridesApplied.length > 0)) err('meta.counts.overrides');
}
// the JSON must not contain NaN / null where numbers are expected
(function walk(o: unknown, where: string) {
  if (o === null) err(`${where}: null value`);
  else if (typeof o === 'number' && !Number.isFinite(o)) err(`${where}: non-finite number`);
  else if (Array.isArray(o)) o.forEach((v, i) => walk(v, `${where}[${i}]`));
  else if (typeof o === 'object') for (const [k, v] of Object.entries(o as object)) walk(v, `${where}.${k}`);
})(file, 'file');

for (const w of warnings) console.log('warning: ' + w);
if (errors.length) {
  for (const e of errors) console.error('ERROR: ' + e);
  console.error(`\nvalidation FAILED: ${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exit(1);
}
console.log(`validation OK: ${file.kits.length} kits, ${file.kits.length * 4} abilities, ${warnings.length} warning(s)`);
