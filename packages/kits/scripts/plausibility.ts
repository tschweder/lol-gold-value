#!/usr/bin/env node
// Scale and unit sweep over data/generated/champion-kits.json (all champions, every part of every ability).
//
//   npm run plausibility            (inside packages/kits)   -> writes plausibility-report.json, exit 1 on an unexplained flag
//   node scripts/plausibility.ts --list [--all] [--kits=<file>] [Champion ...]   -> print the open (or all) flags, no file written
//
// Every part is evaluated at a plausible stat line for the champion's archetype at levels 6, 11 and 16 against a
// 2500 HP target at half health. A flag is a *question*, not an error: each one is answered by hand in
// plausibility-verdicts.json (verdict + evidence from the bin / wiki). The report (plausibility-report.json) lists
// every flag with its verdict, plus the flags that disappeared because the data was fixed.
//
// ---- stat line (documented assumptions; self-contained on purpose: no engine import) -------------------------------
//  * level L base stats: base + growth x (L-1) x (0.7025 + 0.0175 x (L-1))   (the game's growth formula)
//  * gold budget by level: the baselineGold of the scenario presets in data/model/scenarios.json (6 -> early-*, 11 -> mid-*, 16 -> late-*)
//  * the budget is spent on the archetype template below (same shares as the engine's standard loadouts,
//    packages/engine/src/loadout.ts), at the wiki prices in data/model/stat-values.json
//  * AP or AD template: AP when the kit's summed AP coefficients exceed its summed AD coefficients + 2 x autoUptime, else AD
//  * ability rank at level L: ultimate 1/2/3 at 6/11/16; basic abilities min(maxRank, ceil(L/2)) (the rank cap)
//  * target: 2500 max health, 50% current health (so current = missing = 1250), amounts are PRE-mitigation
//  * a perSecond part counts amount x duration; without a duration: x 7 s for toggles (10 s fight at 70% uptime), x 2.5 s otherwise
//  * hitShare is NOT applied (the sweep looks at the scale of the numbers, not at how often they land)
//  * calculator fields (docs/SPEC-damage.md §1): a part with `hits` is checked as amount x hits (one cast); each `variantOf`
//    alternative is checked on its own (one cast deals one of them) and counts with its variantWeight in the fight total;
//    a passive's fight total applies its hitShare (how often it procs: "every third attack" is hitShare 1/3 on the game's number)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AbilityKit, ChampionKit, ChampionKitsFile, EffectPart, Ratio, RatioStat } from '../src/types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(here, '..');
const ROOT = path.resolve(PKG, '..', '..');
const readJson = (p: string): any => JSON.parse(fs.readFileSync(p, 'utf8'));

export const TARGET = { maxHealth: 2500, currentHealth: 1250, missingHealth: 1250 };
export const LEVELS = [6, 11, 16] as const;
export const THRESHOLDS = {
  damageHigh: 0.6,          // one cast of one part > 60% of the target's max health
  damageLow: 0.01,          // one cast of one damaging part < 1% of the target's max health
  healShieldHigh: 0.5,      // one cast heals / shields more than 50% of the caster's own max health
  coeffApAd: 3.0,           // ratio coefficient on ap / ad / bonusAd / baseAd
  coeffHealth: 0.5,         // ratio coefficient on any health pool (own or target), including coeffScaling at the stat line
  coeffOther: 3.0,          // armor / mr / lethality ratios
  coeffMana: 0.5,           // maxMana / bonusMana ratios
  costMana: 150,            // flat mana cost per cast
  costPoolShare: 0.35,      // one cast costs more than 35% of the champion's base mana pool at that level
  costPerSecond: 80,
  abilityFightTotal: 1.5,   // one ability over a 10 s fight (cooldown-limited casts) > 150% of the target's max health
  passivePerApplication: 0.25,
};

type Variant = 'AP' | 'AD';
const TEMPLATES: Record<ChampionKit['archetype'], Record<Variant, Record<string, number>>> = {
  marksman: { AD: { attackDamage: 0.45, critChancePercent: 0.25, attackSpeedPercent: 0.20, armorPenPercent: 0.05, lifeStealPercent: 0.05 }, AP: { abilityPower: 0.50, attackSpeedPercent: 0.25, abilityHaste: 0.10, magicPenPercent: 0.05, magicPenFlat: 0.05, health: 0.05 } },
  mage: { AP: { abilityPower: 0.55, abilityHaste: 0.15, health: 0.10, magicPenFlat: 0.08, magicPenPercent: 0.07, mana: 0.05 }, AD: { attackDamage: 0.55, abilityHaste: 0.15, lethality: 0.15, health: 0.10, mana: 0.05 } },
  assassin: { AD: { attackDamage: 0.60, lethality: 0.18, abilityHaste: 0.15, health: 0.07 }, AP: { abilityPower: 0.60, abilityHaste: 0.13, magicPenFlat: 0.10, magicPenPercent: 0.05, health: 0.12 } },
  fighter: { AD: { attackDamage: 0.38, health: 0.32, abilityHaste: 0.10, attackSpeedPercent: 0.06, armor: 0.08, magicResist: 0.06 }, AP: { abilityPower: 0.40, health: 0.32, abilityHaste: 0.14, armor: 0.08, magicResist: 0.06 } },
  tank: { AD: { health: 0.35, armor: 0.25, magicResist: 0.20, abilityHaste: 0.15, attackDamage: 0.05 }, AP: { health: 0.35, armor: 0.25, magicResist: 0.20, abilityHaste: 0.15, abilityPower: 0.05 } },
  enchanter: { AP: { abilityPower: 0.30, healShieldPowerPercent: 0.22, abilityHaste: 0.18, baseManaRegenPercent: 0.15, health: 0.12, mana: 0.03 }, AD: { attackDamage: 0.30, healShieldPowerPercent: 0.22, abilityHaste: 0.18, baseManaRegenPercent: 0.15, health: 0.12, mana: 0.03 } },
};

export interface StatLine {
  level: number; variant: Variant; gold: number;
  ap: number; ad: number; bonusAd: number; baseAd: number;
  maxHealth: number; bonusHealth: number; armor: number; bonusArmor: number; mr: number; bonusMr: number;
  maxMana: number; bonusMana: number; lethality: number; critChance: number; attackSpeed: number; moveSpeed: number;
}

const maxAbs = (c: number | number[]) => (Array.isArray(c) ? Math.max(0, ...c.map(Math.abs)) : Math.abs(c));
function variantOf(kit: ChampionKit): Variant {
  let ap = 0, ad = 0;
  const visit = (rs: Ratio[]) => {
    for (const r of rs) {
      if (r.stat === 'ap') ap += maxAbs(r.coeff);
      else if (r.stat === 'ad' || r.stat === 'bonusAd' || r.stat === 'baseAd') ad += maxAbs(r.coeff);
      for (const cs of r.coeffScaling ?? []) { if (cs.stat === 'ap') ap += maxAbs(cs.coeff) * 100; else if (cs.stat === 'ad' || cs.stat === 'bonusAd') ad += maxAbs(cs.coeff) * 100; }
    }
  };
  for (const s of ['Q', 'W', 'E', 'R'] as const) kit.abilities[s].parts.forEach((p) => visit(p.ratios));
  kit.passive?.parts.forEach((p) => visit(p.ratios));
  ad += kit.autoUptime * 2;
  if (ap > ad * 1.15) return 'AP';
  if (ad > ap * 1.15) return 'AD';
  return kit.adaptive === 'magic' ? 'AP' : 'AD';
}

export function statLine(kit: ChampionKit, level: number, prices: Record<string, { goldPerPoint: number }>, goldByLevel: Record<number, number>): StatLine {
  const g = (level - 1) * (0.7025 + 0.0175 * (level - 1));
  const at = (p: [number, number]) => p[0] + p[1] * g;
  const variant = variantOf(kit);
  const gold = goldByLevel[level];
  const bag: Record<string, number> = {};
  for (const [k, share] of Object.entries(TEMPLATES[kit.archetype][variant])) bag[k] = (share * gold) / prices[k].goldPerPoint;
  const b = kit.base;
  const baseAd = at(b.attackDamage), bonusAd = bag.attackDamage ?? 0;
  const baseHp = at(b.health), bonusHp = bag.health ?? 0;
  const baseMana = kit.usesMana ? at(b.mana) : 0, bonusMana = kit.usesMana ? bag.mana ?? 0 : 0;
  const bonusAs = b.attackSpeedGrowthPercent * g + (bag.attackSpeedPercent ?? 0);
  return {
    level, variant, gold,
    ap: bag.abilityPower ?? 0, ad: baseAd + bonusAd, bonusAd, baseAd,
    maxHealth: baseHp + bonusHp, bonusHealth: bonusHp,
    armor: at(b.armor) + (bag.armor ?? 0), bonusArmor: bag.armor ?? 0,
    mr: at(b.magicResist) + (bag.magicResist ?? 0), bonusMr: bag.magicResist ?? 0,
    maxMana: baseMana + bonusMana, bonusMana,
    lethality: bag.lethality ?? 0, critChance: Math.min(1, (bag.critChancePercent ?? 0) / 100),
    attackSpeed: Math.min(2.5, b.attackSpeed + (b.attackSpeedRatio || b.attackSpeed) * bonusAs / 100), moveSpeed: b.moveSpeed,
  };
}
function statValue(stat: RatioStat, s: StatLine): number {
  switch (stat) {
    case 'targetMaxHealth': return TARGET.maxHealth;
    case 'targetCurrentHealth': return TARGET.currentHealth;
    case 'targetMissingHealth': return TARGET.missingHealth;
    default: return (s as any)[stat] as number;
  }
}
const at = (c: number | number[], idx: number) => (Array.isArray(c) ? c[Math.min(idx, c.length - 1)] ?? 0 : c);
/** Effective coefficient of a ratio at the stat line (coeffScaling included). */
function effCoeff(r: Ratio, idx: number, s: StatLine): number {
  let c = at(r.coeff, idx);
  for (const cs of r.coeffScaling ?? []) c += at(cs.coeff, idx) * statValue(cs.stat, s);
  return c;
}
/** Amount of one application of a part, all its hits included (no hitShare, no duration). */
export function partAmount(p: EffectPart, idx: number, s: StatLine): number {
  let v = at(p.base, idx);
  for (const r of p.ratios) v += effCoeff(r, idx, s) * statValue(r.stat, s);
  return v * (p.hits === undefined ? 1 : at(p.hits, idx));
}
export function rankAt(slot: string, maxRank: number, level: number): number {
  if (slot === 'R' && maxRank <= 4) return Math.min(maxRank, level >= 16 ? 3 : level >= 11 ? 2 : level >= 6 ? 1 : 0);
  return Math.min(maxRank, Math.ceil(level / 2));
}

export interface Flag { id: string; champion: string; where: string; check: string; detail: string; value: number | string }

const fmt = (x: number) => (Math.abs(x) >= 100 ? String(Math.round(x)) : String(Math.round(x * 1000) / 1000));
const nonDecreasing = (a: number[]) => a.every((x, i) => i === 0 || x >= a[i - 1] - 1e-9);
const nonIncreasing = (a: number[]) => a.every((x, i) => i === 0 || x <= a[i - 1] + 1e-9);
const HEALTH_STATS = new Set(['maxHealth', 'bonusHealth', 'targetMaxHealth', 'targetCurrentHealth', 'targetMissingHealth']);
const APAD = new Set(['ap', 'ad', 'bonusAd', 'baseAd']);

export function sweep(kits: ChampionKit[], prices: any, goldByLevel: Record<number, number>, tooltips: Record<string, string[]> = {}): Flag[] {
  const flags = new Map<string, Flag>();
  const add = (champion: string, where: string, check: string, value: number | string, detail: string, worse = false) => {
    const id = `${champion}.${where}:${check}`;
    const ex = flags.get(id);
    if (!ex || worse) flags.set(id, { id, champion, where, check, detail, value });
  };
  for (const kit of kits) {
    const lines = LEVELS.map((L) => statLine(kit, L, prices, goldByLevel));
    const checkPartStatic = (p: EffectPart, where: string, n: number, toggle: boolean) => {
      // ---- unit checks on the coefficients themselves
      p.ratios.forEach((r) => {
        const c = maxAbs(r.coeff);
        if (APAD.has(r.stat) && c > THRESHOLDS.coeffApAd) add(kit.id, where, `coeff-${r.stat}`, c, `${r.stat} coefficient ${fmt(c)} > ${THRESHOLDS.coeffApAd}`);
        if (HEALTH_STATS.has(r.stat)) {
          const eff = Math.max(...lines.map((s) => Math.max(...Array.from({ length: n }, (_, i) => Math.abs(effCoeff(r, i, s))))));
          if (c > THRESHOLDS.coeffHealth) add(kit.id, where, `coeff-${r.stat}`, c, `${r.stat} coefficient ${fmt(c)} > ${THRESHOLDS.coeffHealth} (percent written as a whole number?)`);
          else if (eff > THRESHOLDS.coeffHealth) add(kit.id, where, `coeff-${r.stat}`, eff, `${r.stat} coefficient reaches ${fmt(eff)} with its coeffScaling at the stat line (> ${THRESHOLDS.coeffHealth})`);
        }
        if ((r.stat === 'maxMana' || r.stat === 'bonusMana') && c > THRESHOLDS.coeffMana) add(kit.id, where, `coeff-${r.stat}`, c, `${r.stat} coefficient ${fmt(c)} > ${THRESHOLDS.coeffMana}`);
        if (['armor', 'bonusArmor', 'mr', 'bonusMr', 'lethality'].includes(r.stat) && c > THRESHOLDS.coeffOther) add(kit.id, where, `coeff-${r.stat}`, c, `${r.stat} coefficient ${fmt(c)} > ${THRESHOLDS.coeffOther}`);
        if (['attackSpeed', 'moveSpeed', 'critChance'].includes(r.stat)) add(kit.id, where, `ratio-on-${r.stat}`, c, `ratio on ${r.stat} (coefficient ${fmt(c)}): unit of the stat must be checked`);
        const neg = Array.isArray(r.coeff) ? r.coeff.some((x) => x < 0) : r.coeff < 0;
        if (neg) add(kit.id, where, `negative-coeff-${r.stat}`, Array.isArray(r.coeff) ? Math.min(...r.coeff) : r.coeff, `negative ${r.stat} coefficient`);
        if (Array.isArray(r.coeff) && !nonDecreasing(r.coeff)) add(kit.id, where, `coeff-not-monotonic-${r.stat}`, r.coeff.join('/'), `${r.stat} coefficient array decreases: ${r.coeff.join('/')}`);
        for (const cs of r.coeffScaling ?? []) if (Array.isArray(cs.coeff) && !nonDecreasing(cs.coeff)) add(kit.id, where, `coeff-not-monotonic-${r.stat}`, cs.coeff.join('/'), `coeffScaling array decreases: ${cs.coeff.join('/')}`);
      });
      if (!nonDecreasing(p.base)) add(kit.id, where, 'base-not-monotonic', p.base.join('/'), `base array decreases: ${p.base.join('/')}`);
      if (p.base.some((x) => x < 0)) add(kit.id, where, 'negative-base', Math.min(...p.base), `negative base value`);
      if (p.perSecond && p.duration === undefined && !toggle) add(kit.id, where, 'per-second-without-duration', 'perSecond', 'per-second part without a duration on an ability that is not a toggle');
      if (p.hitShare !== undefined && p.hitShare < 0.2) add(kit.id, where, 'hitShare-very-low', p.hitShare, `hitShare ${p.hitShare} < 0.2`);
    };
    const scaleCheck = (p: EffectPart, where: string, idx: number, s: StatLine, seconds: number, label: string) => {
      const one = partAmount(p, idx, s);
      if (one === 0) return 0;
      const cast = one * seconds;
      if (p.kind === 'damage') {
        const share = cast / TARGET.maxHealth;
        if (share > THRESHOLDS.damageHigh) add(kit.id, where, 'damage-high', share, `${label}: ${fmt(cast)} damage per cast = ${fmt(share * 100)}% of a 2500 HP target (level ${s.level})`, share > Number(flags.get(`${kit.id}.${where}:damage-high`)?.value ?? 0));
        if (share < THRESHOLDS.damageLow) add(kit.id, where, 'damage-low', share, `${label}: ${fmt(cast)} damage per cast = ${fmt(share * 100)}% of a 2500 HP target (level ${s.level})`, share < Number(flags.get(`${kit.id}.${where}:damage-low`)?.value ?? 1));
      } else {
        const share = cast / s.maxHealth;
        if (share > THRESHOLDS.healShieldHigh) add(kit.id, where, `${p.kind}-high`, share, `${label}: ${fmt(cast)} ${p.kind} per cast = ${fmt(share * 100)}% of the caster's ${fmt(s.maxHealth)} max health (level ${s.level})`, share > Number(flags.get(`${kit.id}.${where}:${p.kind}-high`)?.value ?? 0));
        if (cast < 0) add(kit.id, where, `${p.kind}-negative`, cast, `${label}: negative ${p.kind}`);
      }
      return cast;
    };

    for (const slot of ['Q', 'W', 'E', 'R'] as const) {
      const a: AbilityKit = kit.abilities[slot];
      const w = slot;
      // ---- ability-level checks
      if (!nonIncreasing(a.cooldown)) add(kit.id, w, 'cooldown-increases', a.cooldown.join('/'), `cooldown increases with rank: ${a.cooldown.join('/')}`);
      if (a.charges && !nonIncreasing(a.charges.recharge)) add(kit.id, w, 'recharge-increases', a.charges.recharge.join('/'), `charge recharge increases with rank: ${a.charges.recharge.join('/')}`);
      if (a.charges && a.charges.recharge.some((x, i) => x < a.cooldown[i])) add(kit.id, w, 'recharge-below-lockout', a.charges.recharge.join('/'), `charge recharge ${a.charges.recharge.join('/')} is shorter than the lockout ${a.cooldown.join('/')}`);
      if (slot === 'R' && !a.isToggle && a.parts.length > 0 && a.cooldown[a.cooldown.length - 1] < 20 && !a.charges) add(kit.id, w, 'ultimate-short-cooldown', a.cooldown.join('/'), `ultimate with parts on a ${a.cooldown.join('/')} s cooldown`);
      if (slot !== 'R' && a.parts.length > 0 && !a.isToggle && a.cooldown[a.cooldown.length - 1] < 1.5 && !a.charges) add(kit.id, w, 'basic-very-short-cooldown', a.cooldown.join('/'), `ability with per-cast parts on a ${a.cooldown.join('/')} s cooldown`);
      if (a.costType === 'mana' || a.costType === 'energy') {
        const maxCost = Math.max(...a.cost);
        if (maxCost > THRESHOLDS.costMana) add(kit.id, w, 'cost-high', maxCost, `cost ${a.cost.join('/')} ${a.costType}`);
        if (a.costType === 'mana') {
          const s = lines[1];
          const pool = s.maxMana - s.bonusMana;
          const c = a.cost[Math.max(0, rankAt(slot, a.maxRank, 11) - 1)] ?? 0;
          if (pool > 0 && c / pool > THRESHOLDS.costPoolShare) add(kit.id, w, 'cost-pool-share', c / pool, `one cast costs ${c} of a ${fmt(pool)} base mana pool at level 11`);
        }
        if (a.cost.some((x, i) => i > 0 && x < a.cost[i - 1] - 1e-9)) add(kit.id, w, 'cost-decreases', a.cost.join('/'), `cost decreases with rank: ${a.cost.join('/')}`);
        if (a.costPerSecond && Math.max(...a.costPerSecond) > THRESHOLDS.costPerSecond) add(kit.id, w, 'cost-per-second-high', Math.max(...a.costPerSecond), `cost per second ${a.costPerSecond.join('/')}`);
      }
      if (a.costType === 'energy' && Math.max(...a.cost) > 130) add(kit.id, w, 'cost-high', Math.max(...a.cost), `energy cost ${a.cost.join('/')}`);
      if (kit.usesMana && a.costType !== 'mana' && a.cost.some((x) => x > 0)) add(kit.id, w, 'cost-type', a.costType, `mana champion, cost ${a.cost.join('/')} with costType ${a.costType}`);
      if (!kit.usesMana && a.costType === 'mana') add(kit.id, w, 'cost-type', a.costType, `champion does not use mana but the ability has costType mana`);
      if (a.targeting !== 'single' && a.maxTargets === undefined && a.parts.some((p) => p.kind !== 'damage' && p.recipient === 'ally')) add(kit.id, w, 'ally-part-multiplied', a.targeting, `ally heal / shield on an "${a.targeting}" ability without maxTargets: the engine multiplies it by the number of allies affected`);
      if (a.targeting === 'global' && a.maxTargets === undefined && a.parts.some((p) => p.kind === 'damage')) add(kit.id, w, 'global-without-maxTargets', a.targeting, `global damage ability without maxTargets (the engine treats it as area damage)`);

      a.parts.forEach((p, i) => {
        const where = `${slot}.parts[${i}]`;
        checkPartStatic(p, where, a.maxRank, a.isToggle);
        // a duration on a part that is not perSecond means "base is the TOTAL over that time": a per-tick / per-second number here is under-counted
        if (p.duration !== undefined && !p.perSecond) add(kit.id, where, 'duration-total', p.duration, `part has duration ${p.duration} s but is not perSecond: base ${p.base.join('/')} must be the total over the duration, not a per-second value`);
      });
      // targeting: an area / global ability multiplies its damage by the targets hit. Two tooltip patterns say "one target":
      const dmgParts = a.parts.some((p) => p.kind === 'damage');
      const tipT = (tooltips[kit.id]?.[['Q', 'W', 'E', 'R'].indexOf(slot)] ?? '').replace(/<[^>]+>/g, '');
      if (a.targeting !== 'single' && a.maxTargets === undefined && dmgParts) {
        if (/(to|of|on|into|impaling|Rooting|Stunning and revealing|Knocking Back|attaches to|explodes on|collid\w+ with) the first (enemy|champion|target|unit)|first champion hit|stops on the first|on the first enemy hit/i.test(tipT)) add(kit.id, w, 'first-hit-area', a.targeting, 'the tooltip says the ability stops at / hits the first enemy, but it is an area ability without maxTargets (damage multiplied by the targets hit)');
        if (/next (\w+ |\{\{[^}]+\}\} )?(basic )?Attacks?|Attacks? (deal|gain|for the next)/i.test(tipT)) add(kit.id, w, 'attack-bonus-area', a.targeting, 'the tooltip describes bonus damage on attacks, but it is an area ability without maxTargets (damage multiplied by the targets hit)');
      }
      // the tooltip talks about an amount "per second" but no part of the ability is perSecond
      const tip = (tooltips[kit.id]?.[['Q', 'W', 'E', 'R'].indexOf(slot)] ?? '').replace(/<[^>]+>/g, ' ');
      if (a.parts.length > 0 && !a.parts.some((p) => p.perSecond) && /\b(per|each|every|a) second\b/i.test(tip)) add(kit.id, w, 'per-second-wording', 'tooltip', 'the tooltip mentions an amount per second but no part is perSecond');
      let fightTotalWorst = 0, fightDetail = '';
      for (const s of lines) {
        const rank = rankAt(slot, a.maxRank, s.level);
        if (rank <= 0) continue;
        const idx = rank - 1;
        let castTotal = 0;
        a.parts.forEach((p, i) => {
          const seconds = p.perSecond ? (p.duration ?? (a.isToggle ? 7 : 2.5)) : 1;
          const cast = scaleCheck(p, `${slot}.parts[${i}]`, idx, s, seconds, `rank ${rank}`);
          if (p.kind === 'damage') castTotal += cast * (p.hitShare ?? 1) * (p.variantWeight ?? 1);
        });
        // cooldown-limited casts in a 10 s fight (no haste): the scale of what the ability contributes when spammed
        const cd = Math.max(1, a.cooldown[idx] ?? 1);
        let casts = a.isToggle ? 1 : 1 + 10 / cd;
        if (a.charges) casts = Math.min(a.charges.max + 10 / Math.max(1, a.charges.recharge[idx] ?? cd), 1 + 10 / cd);
        const total = castTotal * casts / TARGET.maxHealth;
        if (total > fightTotalWorst) { fightTotalWorst = total; fightDetail = `level ${s.level}: ${fmt(castTotal)} per cast x ${fmt(casts)} casts in 10 s = ${fmt(total * 100)}% of a 2500 HP target (single target, hitShare applied)`; }
      }
      if (fightTotalWorst > THRESHOLDS.abilityFightTotal) add(kit.id, w, 'fight-total-high', fightTotalWorst, fightDetail);
    }
    if (kit.passive) {
      const tr = kit.passive.trigger;
      kit.passive.parts.forEach((p, i) => {
        const where = `passive.parts[${i}]`;
        checkPartStatic(p, where, 18, true);
        for (const s of lines) {
          const one = partAmount(p, s.level - 1, s);
          if (one === 0) continue;
          const seconds = p.duration && (p.perSecond || tr === 'perSecond') ? 1 : 1;
          const times = tr === 'onHit' ? Math.max(1, s.attackSpeed * kit.autoUptime * 10) : tr === 'perSecond' ? 10 : 3;
          if (p.kind === 'damage') {
            // the fight total counts how often the passive really procs (hitShare: e.g. every third attack), one application does not
            const single = one * seconds / TARGET.maxHealth, fight = single * times * (p.hitShare ?? 1) * (p.variantWeight ?? 1);
            if (single > THRESHOLDS.passivePerApplication) add(kit.id, where, 'damage-high', single, `one ${tr} application: ${fmt(one)} = ${fmt(single * 100)}% of a 2500 HP target (level ${s.level})`, true);
            if (fight > THRESHOLDS.damageHigh) add(kit.id, where, 'fight-total-high', fight, `${fmt(times)} ${tr} applications in 10 s: ${fmt(one * times)} = ${fmt(fight * 100)}% of a 2500 HP target (level ${s.level})`, true);
            if (fight < THRESHOLDS.damageLow) add(kit.id, where, 'damage-low', fight, `${fmt(times)} ${tr} applications in 10 s: ${fmt(one * times)} = ${fmt(fight * 100)}% of a 2500 HP target (level ${s.level})`);
          } else if (one / s.maxHealth > THRESHOLDS.healShieldHigh) add(kit.id, where, `${p.kind}-high`, one / s.maxHealth, `${fmt(one)} ${p.kind} per application = ${fmt(one / s.maxHealth * 100)}% of own max health (level ${s.level})`);
        }
      });
    }
  }
  return [...flags.values()].sort((x, y) => x.id.localeCompare(y.id));
}

// ---------------------------------------------------------------- main
export interface Verdict { verdict: 'fixed' | 'false-positive' | 'accepted-approximation'; note: string; evidence?: string; before?: string; after?: string }

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  // --kits=<file> sweeps another kits file (used once to list the flags of the first-pass data); only meaningful with --list
  const kitsArg = args.find((x) => x.startsWith('--kits='))?.slice(7);
  if (kitsArg && !args.includes('--list')) throw new Error('--kits needs --list (the report is always about the generated file)');
  const file: ChampionKitsFile = readJson(kitsArg ?? path.join(ROOT, 'data/generated/champion-kits.json'));
  const prices = readJson(path.join(ROOT, 'data/model/stat-values.json')).stats;
  const scenarios: any[] = readJson(path.join(ROOT, 'data/model/scenarios.json')).scenarios;
  const goldByLevel: Record<number, number> = {};
  for (const L of LEVELS) { const sc = scenarios.find((x) => x.level === L); if (!sc) throw new Error(`no scenario preset at level ${L}`); goldByLevel[L] = sc.baselineGold; }
  const only = args.filter((x) => !x.startsWith('--'));
  const dd = readJson(path.join(ROOT, 'data/raw/ddragon/championFull.json')).data;
  const tooltips: Record<string, string[]> = Object.fromEntries(Object.entries<any>(dd).map(([id, d]) => [id, d.spells.map((sp: any) => String(sp.tooltip ?? ''))]));
  const flags = sweep(file.kits, prices, goldByLevel, tooltips).filter((f) => only.length === 0 || only.includes(f.champion));
  const verdictPath = path.join(PKG, 'plausibility-verdicts.json');
  const verdicts: Record<string, Verdict> = fs.existsSync(verdictPath) ? readJson(verdictPath).verdicts : {};
  if (args.includes('--list')) {
    for (const f of flags) if (!verdicts[f.id] || args.includes('--all')) console.log(`${f.id}\t${f.detail}`);
    console.log(`${flags.length} flags, ${flags.filter((f) => !verdicts[f.id]).length} without a verdict`);
    process.exit(0);
  }
  const open = flags.filter((f) => !verdicts[f.id]);
  const stale = flags.filter((f) => verdicts[f.id]?.verdict === 'fixed');
  const raisedIds = new Set(flags.map((f) => f.id));
  const resolved = Object.entries(verdicts).filter(([id, v]) => !raisedIds.has(id) && v.verdict === 'fixed');
  const orphans = Object.entries(verdicts).filter(([id, v]) => !raisedIds.has(id) && v.verdict !== 'fixed');
  const count = (v: Verdict['verdict']) => flags.filter((f) => verdicts[f.id]?.verdict === v).length;
  const byCheck: Record<string, number> = {};
  for (const f of flags) byCheck[f.check] = (byCheck[f.check] ?? 0) + 1;
  for (const [id] of resolved) { const c = id.split(':').pop()!; byCheck[c] = (byCheck[c] ?? 0) + 1; }
  const report = {
    meta: {
      patch: file.meta.patch,
      kitsGeneratedAt: file.meta.generatedAt,
      target: TARGET, levels: LEVELS, thresholds: THRESHOLDS, goldByLevel,
      method: 'see the header of scripts/plausibility.ts; verdicts are written by hand in plausibility-verdicts.json',
      counts: {
        flagsRaisedInTotal: flags.length + resolved.length,
        stillRaised: flags.length,
        fixedAndGone: resolved.length,
        falsePositive: count('false-positive'),
        acceptedApproximation: count('accepted-approximation'),
        unexplained: open.length,
        byCheck,
      },
    },
    fixed: resolved.map(([id, v]) => ({ id, ...v })),
    flags: flags.map((f) => ({ ...f, value: typeof f.value === 'number' ? Math.round(f.value * 10000) / 10000 : f.value, ...(verdicts[f.id] ?? { verdict: 'UNEXPLAINED', note: '' }) })),
  };
  fs.writeFileSync(path.join(PKG, 'plausibility-report.json'), JSON.stringify(report, null, 1) + '\n');
  console.log(`plausibility: ${report.meta.counts.flagsRaisedInTotal} flags in total — ${resolved.length} fixed (no longer raised), ${count('false-positive')} false positives, ${count('accepted-approximation')} accepted approximations, ${open.length} unexplained`);
  for (const f of open) console.error(`UNEXPLAINED ${f.id}: ${f.detail}`);
  for (const f of stale) console.error(`STILL RAISED although its verdict says fixed: ${f.id}: ${f.detail}`);
  for (const [id] of orphans) console.error(`warning: verdict for a flag that is not raised: ${id}`);
  if (open.length || stale.length) process.exit(1);
}
