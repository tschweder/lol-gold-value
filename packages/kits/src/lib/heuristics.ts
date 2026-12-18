// Heuristics: tooltip + named calculations -> EffectPart[] for one spell.
// The tooltip tags tell what a number is (damage type / heal / shield); the wording
// around it tells how to count it (per second, "instead" variants, min-max ranges,
// minion-only values, %-health basis). Everything the rules cannot decide is recorded
// in `issues` (drives parseQuality) and is expected to be settled by an override.
import type { EffectPart, Ratio, RatioStat } from '../types.ts';
import type { RankValue, SpellData } from './extract.ts';
import { lookup } from './extract.ts';
import { parseTooltip } from './tooltip.ts';
import type { TipRef } from './tooltip.ts';
import { r } from './util.ts';

export interface Draft {
  parts: EffectPart[];
  onHit: EffectPart[];        // persistent "attacks deal additional X" effects found in the tooltip (not counted in parts)
  notes: string[];
  issues: string[];           // reasons the result is approximate
  usedNames: string[];
  plain: string;
}

const KEY_MAP: Record<string, RatioStat> = {
  'abilityPower:total': 'ap', 'abilityPower:bonus': 'ap',
  'attackDamage:total': 'ad', 'attackDamage:bonus': 'bonusAd', 'attackDamage:base': 'baseAd',
  'maxHealth:total': 'maxHealth', 'maxHealth:bonus': 'bonusHealth',
  'armor:total': 'armor', 'armor:bonus': 'bonusArmor',
  'magicResist:total': 'mr', 'magicResist:bonus': 'bonusMr',
  'resource:total': 'maxMana', 'resource:bonus': 'bonusMana',
  'lethality:total': 'lethality', 'lethality:bonus': 'lethality',
  'critChance:total': 'critChance', 'critChance:bonus': 'critChance',
  'attackSpeed:total': 'attackSpeed',
  'moveSpeed:total': 'moveSpeed',
  // QA (second pass): 'attackSpeed:bonus' and 'moveSpeed:bonus' are deliberately NOT mapped. The kit vocabulary only has the TOTAL
  // stats (attacks per second, total move speed), so a ratio on the bonus part would be evaluated against the wrong quantity
  // (Janna W: 30% of BONUS move speed was read as 30% of total move speed, +100 damage per cast). Such terms are reported as dropped
  // and have to be settled in an override.
};

const compact = (arr: number[]): number | number[] => (arr.every((x) => x === arr[0]) ? arr[0] : arr);
const scaleArr = (arr: number[], k: number | number[]) => arr.map((x, i) => r(x * (Array.isArray(k) ? k[i] ?? k[k.length - 1] : k), 5));

export interface Linear { base: number[]; ratios: Ratio[]; dropped: string[]; critK?: number; /** some term grows with champion level (collapsed to the typical level per rank) */ levelScaled?: boolean }

/**
 * Generator-internal provenance carried on parts while a kit is built (stripped before the file is written):
 * `_src` = bin names the part was read from, `_variants` = the real alternatives a heuristic blend averages (min / max, "instead"),
 * `_levelScaled` = a term grows with champion level (ability values are collapsed to the typical level per rank).
 */
export interface PartProvenance { _src?: string; _variants?: { name: string; part: EffectPart; w: number }[]; _levelScaled?: boolean }

/** RankValue (bin stat keys) -> base + Ratio[] in kit vocabulary. Unmappable terms are reported in `dropped`. */
export function toLinear(v: RankValue, usesMana: boolean, scale: number | number[] = 1): Linear {
  const out: Linear = { base: scaleArr(v.base, scale), ratios: [], dropped: [...v.opaque.map((o) => `unmodelled: ${o.slice(0, 110)}`)] };
  if (v.critK) out.critK = v.critK;
  if (v.levelScaled) out.levelScaled = true;
  for (const [k, c] of Object.entries(v.ratios)) {
    let stat = KEY_MAP[k];
    if (stat && (stat === 'maxMana' || stat === 'bonusMana') && !usesMana) stat = undefined as any;
    if (!stat) { out.dropped.push(`ratio on ${k} (${compact(c.map((x) => r(x, 4)))}) not representable`); continue; }
    const scaled = scaleArr(c, scale).map((x) => r(x, 6));
    const ex = out.ratios.find((x) => x.stat === stat);
    if (ex) ex.coeff = compact((Array.isArray(ex.coeff) ? ex.coeff : scaled.map(() => ex.coeff as number)).map((x, i) => r(x + scaled[i], 6)));
    else out.ratios.push({ stat, coeff: compact(scaled) });
  }
  return out;
}

export function addLinear(a: Linear, b: Linear): Linear {
  const out: Linear = { base: a.base.map((x, i) => r(x + (b.base[i] ?? 0), 5)), ratios: a.ratios.map((x) => ({ ...x })), dropped: [...a.dropped, ...b.dropped] };
  if (a.critK || b.critK) out.critK = a.critK ?? b.critK;
  if (a.levelScaled || b.levelScaled) out.levelScaled = true;
  const n = a.base.length;
  const arr = (c: number | number[]) => (Array.isArray(c) ? c : Array(n).fill(c));
  for (const rb of b.ratios) {
    const ex = out.ratios.find((x) => x.stat === rb.stat && !x.coeffScaling && !rb.coeffScaling);
    if (ex) ex.coeff = compact(arr(ex.coeff).map((x: number, i: number) => r(x + arr(rb.coeff)[i], 6)));
    else out.ratios.push({ ...rb });
  }
  return out;
}
export function scaleLinear(a: Linear, k: number | number[]): Linear {
  const n = a.base.length;
  const arr = (c: number | number[]) => (Array.isArray(c) ? c : Array(n).fill(c));
  const ki = (i: number) => (Array.isArray(k) ? k[i] ?? k[k.length - 1] : k);
  // values are rounded once, after the multiplication, to 9 decimals: rounding the product to 5 decimals first lost up to 7% of
  // small per-AP %-health scalings (0.7 x 0.00015 became 0.0001), and 1/3 of a value could not be multiplied back exactly
  return {
    base: a.base.map((v, i) => r(v * ki(i), 9)),
    ratios: a.ratios.map((x) => ({
      ...x,
      coeff: compact(arr(x.coeff).map((v, i) => r(v * ki(i), 9))),
      ...(x.coeffScaling ? { coeffScaling: x.coeffScaling.map((s) => ({ stat: s.stat, coeff: compact(arr(s.coeff).map((v, i) => r(v * ki(i), 9))) })) } : {}),
    })),
    dropped: [...a.dropped],
    ...(a.critK ? { critK: a.critK } : {}),
    ...(a.levelScaled ? { levelScaled: true } : {}),
  };
}
/** "X% of <health basis>" -> a Ratio on that basis (coefficient as a fraction), with its own AP/AD scaling kept in coeffScaling. */
export function asHealthRatio(lin: Linear, basis: RatioStat): Linear {
  const ratio: Ratio = { stat: basis, coeff: compact(lin.base.map((x) => r(x, 6))) };
  const sc = lin.ratios.filter((x) => !x.coeffScaling).map((x) => ({ stat: x.stat, coeff: x.coeff }));
  if (sc.length) ratio.coeffScaling = sc;
  return { base: lin.base.map(() => 0), ratios: [ratio], dropped: [...lin.dropped], ...(lin.critK ? { critK: lin.critK } : {}), ...(lin.levelScaled ? { levelScaled: true } : {}) };
}
const isZeroLin = (l: Linear) => l.base.every((x) => Math.abs(x) < 1e-9) && l.ratios.every((x) => (Array.isArray(x.coeff) ? x.coeff.every((c) => Math.abs(c) < 1e-9) : Math.abs(x.coeff) < 1e-9));

type Kind = 'damage' | 'heal' | 'shield';
interface Cand {
  ref: TipRef; kind: Kind; damageType?: 'physical' | 'magic' | 'true'; name: string; lin: Linear;
  perSecond: boolean; duration?: number; persistentOnHit: boolean; instead: boolean; role: 'min' | 'max' | null; self: boolean; ally: boolean; label: string;
}

const MINION_NAME = /minion|monster|jungle|nonchamp|noncham|npc|epic|turret|tower|structure|creep|pve|ward|pet(?!al)|cap$|maxdamagetomonsters/i;
const MINION_TEXT = /\b(minions?|monsters?|non-champions?|turrets?|structures?|wards?)\b/i;

function kindOf(ref: TipRef): { kind: Kind; damageType?: 'physical' | 'magic' | 'true' } | null {
  for (let i = ref.tags.length - 1; i >= 0; i--) {
    const t = ref.tags[i];
    if (t === 'magicdamage') return { kind: 'damage', damageType: 'magic' };
    if (t === 'physicaldamage') return { kind: 'damage', damageType: 'physical' };
    if (t === 'truedamage') return { kind: 'damage', damageType: 'true' };
    if (t === 'healing') return { kind: 'heal' };
    if (t === 'shield') return { kind: 'shield' };
    if (t === 'lifesteal' || t === 'omnivamp' || t === 'speed' || t === 'attackspeed' || t === 'status') return null;
  }
  const m = /^\s*%?\s*(?:of [a-z' ]+?)?(?:(?:max(?:imum)?|current|missing)[ -]health )?(?:bonus )?(magic|physical|true) damage/i.exec(ref.after);
  if (m) return { kind: 'damage', damageType: m[1].toLowerCase() as any };
  return null;
}

/** Numeric value of a "{name} seconds" placeholder near a damage number (max rank). */
function secondsNear(text: string, spell: SpellData): number | undefined {
  const m = /(?:over|for|lasts?|lasting|every second for)\s+(?:the next\s+)?(?:\{([a-z0-9_.:{}]+)\}|(\d+(?:\.\d+)?))\s+seconds?/i.exec(text);
  if (!m) return undefined;
  if (m[2]) return Number(m[2]);
  const l = lookup(spell, m[1]);
  if (!l || Object.keys(l.value.ratios).length || l.value.opaque.length) return undefined;
  const v = l.value.base[l.value.base.length - 1];
  return v > 0 && v < 60 ? r(v, 3) : undefined;
}

/** Resolver for "{spell.othername:value}" placeholders (values that live on another spell object of the champion). */
export type External = (spellName: string, valueName: string) => ReturnType<typeof lookup>;

export function draftFromSpell(spell: SpellData, usesMana: boolean, tooltipOverride?: string, ext?: External): Draft {
  const parsed = parseTooltip(tooltipOverride ?? spell.tooltip);
  const draft: Draft = { parts: [], onHit: [], notes: [], issues: [], usedNames: [], plain: parsed.plain };
  const cands: Cand[] = [];
  for (const ref of parsed.refs) {
    const k = kindOf(ref);
    if (!k) continue;
    let res = lookup(spell, ref.name);
    if (!res && ext) {
      const xm = /^spell\.([a-z0-9_]+):([a-z0-9_{}]+)$/.exec(ref.name);
      if (xm) res = ext(xm[1], xm[2]);
    }
    if (!res) {
      if (!/^(spellmodifierdescriptionappend|abilityresourcename)$/.test(ref.name)) draft.issues.push(`placeholder {${ref.name}} in a ${k.kind} tag could not be resolved from the bin`);
      continue;
    }
    const afterNear = ref.after.split('{')[0].toLowerCase();
    const beforeNear = ref.before.split('}').pop()!.toLowerCase();
    // skip "% of damage dealt" style heals and pure percentages that are modifiers
    if (/^%?\s*of (the |all )?(pre-mitigation |post-mitigation |premitigation )?damage/.test(afterNear)) continue;
    if (k.kind !== 'damage' && /increas|reduc|amplif/.test(beforeNear) && /%/.test(afterNear.slice(0, 2))) continue;
    if (/^\s*%?\s*(bonus |total )?(attack damage|ability power|armor|magic resist|move speed|movement speed|attack speed|attack range|lethality)\b/.test(afterNear)) continue;
    let lin = toLinear(res.value, usesMana);
    // %-health basis
    const hm = /^(%?)\s*(?:of\s+(?:the\s+)?(target's|targets'|their|its|his|her|your|the enemy's|enemy's)?\s*)?(bonus |max(?:imum)? |current |missing[ -])health/.exec(afterNear);
    let label = res.name;
    if (hm) {
      const which = hm[3].trim().replace('-', '');
      const pctSign = hm[1] === '%';
      // fraction form: calc flagged percent, or "*100" in the placeholder; otherwise the number is in percent points
      const maxBase = Math.max(...lin.base.map(Math.abs), ...lin.ratios.flatMap((x) => (Array.isArray(x.coeff) ? x.coeff : [x.coeff])).map(Math.abs));
      const isFraction = res.value.percent || ref.mult === 100 || (!pctSign && maxBase <= 1.5);
      if (!isFraction) lin = scaleLinear(lin, 0.01);
      const selfBasis = k.kind !== 'damage' || /^(his|her|your)$/.test(hm[2] ?? '');
      let basis: RatioStat;
      if (selfBasis) {
        basis = which === 'bonus' ? 'bonusHealth' : 'maxHealth';
        if (which === 'missing') { lin = scaleLinear(lin, 0.5); draft.notes.push(`${res.name}: scales with own missing health — evaluated at 50% health`); }
        if (which === 'current') { lin = scaleLinear(lin, 0.5); draft.notes.push(`${res.name}: scales with own current health — evaluated at 50% health`); }
      } else {
        basis = which.startsWith('max') ? 'targetMaxHealth' : which === 'current' ? 'targetCurrentHealth' : which === 'missing' ? 'targetMissingHealth' : 'targetMaxHealth';
        if (which === 'bonus') draft.issues.push(`${res.name}: scales with target bonus health — treated as max health`);
      }
      lin = asHealthRatio(lin, basis);
    } else if (res.value.percent && k.kind === 'damage') {
      // a percentage inside a damage tag without a recognisable basis (damage amp, % of AD ...) — not a damage number
      continue;
    } else if (ref.mult !== 1) {
      lin = scaleLinear(lin, ref.mult);
    }
    const sentenceL = ref.sentence.toLowerCase();
    const perSecond = /^[^.{]*\b(per second|each second|every second|a second)\b/.test(afterNear) || /^[^{]*(magic|physical|true) damage per second/.test(afterNear);
    const overDur = /(magic|physical|true)? ?damage (?:to [a-z ]+ )?over\b/.test(afterNear) || /^\s*(health )?over\b/.test(afterNear);
    const persistentOnHit = (/(attacks?|basic attacks?) (deal|deals|dealing|also deal|apply|applies)|on-hit|:onhit%/.test(sentenceL) && !/next (basic )?attack|next \{?[a-z0-9]*\}? ?(basic )?attacks?|first attack|empower/.test(sentenceL));
    const instead = false; // set below: the last value of a sentence containing "instead" replaces the previous one
    let role: Cand['role'] = null;
    if (/(between|from)\s*$/.test(beforeNear)) role = 'min';
    if (/(increased (up )?to|up to( a max(imum)? of)?|max(imum)? of|increasing (up )?to|capped at|maximum damage:?|max damage:?)\s*(an additional\s*)?$/.test(beforeNear)) role = 'max';
    const minion = MINION_NAME.test(res.name) || (MINION_TEXT.test(afterNear.split(/[.,;]/)[0]) && !/champion/.test(afterNear.split(/[.,;]/)[0])) || /(against|to|versus) (minions|monsters|non-champions)[^.]*$/.test(beforeNear);
    if (minion) { draft.notes.push(`${res.name}: minion/monster-only value ignored`); continue; }
    if (isZeroLin(lin) && lin.dropped.length === 0) continue;
    cands.push({
      ref, ...k, name: res.name, lin, perSecond, duration: perSecond || overDur ? secondsNear(ref.after, spell) ?? secondsNear(ref.sentence, spell) : undefined,
      persistentOnHit, instead, role, self: false, label,
      ally: /\b(ally|allies|allied)\b/.test(sentenceL),
    });
  }
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i];
    if (!/\binstead\b/.test(c.ref.sentence.toLowerCase())) continue;
    const later = cands.slice(i + 1).some((x) => x.ref.sentenceIndex === c.ref.sentenceIndex && x.kind === c.kind);
    if (!later) c.instead = true;
  }
  // min/max: "between {a} and {b}", "{a} to {b}", "{a} - {b}"
  for (let i = 0; i + 1 < cands.length; i++) {
    const a = cands[i], b = cands[i + 1];
    if (a.kind !== b.kind || a.ref.sentenceIndex !== b.ref.sentenceIndex) continue;
    const between = a.ref.after.slice(0, a.ref.after.indexOf('{' + b.ref.name + '}') >= 0 ? a.ref.after.indexOf('{' + b.ref.name + '}') : 0).trim().toLowerCase();
    if (/^(%?\s*(-|to|and))$/.test(between)) { a.role = 'min'; b.role = 'max'; }
  }
  // merge "X plus Y% max health" terms of one damage instance
  const merged: Cand[] = [];
  for (const c of cands) {
    const prev = merged[merged.length - 1];
    const joiner = c.ref.before.split('}').pop()!.trim().toLowerCase();
    if (prev && prev.kind === c.kind && prev.ref.sentenceIndex === c.ref.sentenceIndex && /^(%? ?(max health |magic damage |physical damage )?(plus|\+|and an additional))$/.test(joiner) && (prev.damageType === c.damageType || c.kind !== 'damage')) {
      prev.lin = addLinear(prev.lin, c.lin);
      prev.label += '+' + c.label;
      prev.perSecond ||= c.perSecond;
      prev.duration ??= c.duration;
      prev.instead ||= c.instead;
      draft.usedNames.push(c.name);
      continue;
    }
    merged.push({ ...c });
  }
  // variants: min/max pairs and "instead" alternatives are blended 50/50
  const finals: (Cand & { note?: string; variants?: { name: string; lin: Linear; w: number }[] })[] = [];
  for (const c of merged) {
    const prev = finals[finals.length - 1];
    const sameKind = prev && prev.kind === c.kind;
    if (sameKind && c.role === 'max' && c.ref.sentenceIndex - prev.ref.sentenceIndex <= 1 && !prev.note) {
      prev.variants = [{ name: prev.label, lin: prev.lin, w: 0.5 }, { name: c.label, lin: c.lin, w: 0.5 }];
      prev.lin = addLinear(scaleLinear(prev.lin, 0.5), scaleLinear(c.lin, 0.5));
      prev.note = `blend 50% ${prev.label} / 50% ${c.label} (minimum–maximum range)`;
      prev.label = `${prev.label}~${c.label}`;
      if (c.kind === 'damage' && c.damageType) prev.damageType = c.damageType;
      draft.usedNames.push(c.name);
      continue;
    }
    if (sameKind && c.instead && c.ref.sentenceIndex - prev.ref.sentenceIndex <= 2 && !prev.note && prev.persistentOnHit === c.persistentOnHit) {
      prev.variants = [{ name: prev.label, lin: prev.lin, w: 0.5 }, { name: c.label, lin: c.lin, w: 0.5 }];
      prev.lin = addLinear(scaleLinear(prev.lin, 0.5), scaleLinear(c.lin, 0.5));
      prev.note = `blend 50% ${prev.label} / 50% ${c.label} ("instead" variant)`;
      prev.label = `${prev.label}|${c.label}`;
      draft.usedNames.push(c.name);
      continue;
    }
    finals.push({ ...c });
  }
  for (const c of finals) {
    draft.usedNames.push(c.name);
    for (const d of c.lin.dropped) draft.issues.push(`${c.label}: ${d}`);
    if (isZeroLin(c.lin)) continue;
    if (c.note) draft.notes.push(c.note);
    const mk = (lin: Linear, canCrit?: boolean, k = 1): EffectPart => {
      const p: EffectPart & PartProvenance = { kind: c.kind, base: lin.base, ratios: lin.ratios };
      if (c.kind === 'damage') p.damageType = c.damageType;
      if (c.perSecond) p.perSecond = true;
      if (c.duration !== undefined) p.duration = c.duration;
      if (canCrit) p.canCrit = true;
      if (c.kind === 'damage') { if (spell.applyAttackEffect) p.appliesOnHit = true; }
      p.recipient = c.kind === 'damage' ? 'enemy' : c.ally ? 'ally' : 'self';
      p._src = c.label;
      if (lin.levelScaled) p._levelScaled = true;
      if (c.variants) p._variants = c.variants.map((v) => ({ name: v.name, w: v.w, part: { ...p, base: scaleLinear(v.lin, k).base, ratios: scaleLinear(v.lin, k).ratios, _variants: undefined } as EffectPart }));
      return p;
    };
    const target = c.persistentOnHit ? draft.onHit : draft.parts;
    if (c.lin.critK) {
      const k = Math.min(1, c.lin.critK);
      if (k < 1) target.push(mk(scaleLinear(c.lin, 1 - k), false, 1 - k));
      target.push(mk(scaleLinear(c.lin, k), true, k));
      draft.notes.push(`${c.label}: scales with ${r(c.lin.critK * 100, 1)}% of critical strike chance x (crit damage − 1); expressed as a ${r(k * 100, 1)}% share with canCrit`);
    } else target.push(mk(c.lin));
    if (c.persistentOnHit) draft.notes.push(`${c.label}: persistent on-hit effect — not counted as a per-cast part`);
  }
  return draft;
}

export function describePart(p: EffectPart): string {
  const arr = (a: number | number[]) => (Array.isArray(a) ? (a.every((x) => x === a[0]) ? String(r(a[0], 4)) : a.length > 6 ? `${r(a[0], 4)}..${r(a[a.length - 1], 4)}` : a.map((x) => r(x, 4)).join('/')) : String(r(a, 4)));
  const bits: string[] = [];
  if (p.base.some((x) => x !== 0)) bits.push(arr(p.base));
  for (const ra of p.ratios) bits.push(`${arr(ra.coeff)}${ra.coeffScaling ? '(+' + ra.coeffScaling.map((s) => `${arr(s.coeff)}/${s.stat}`).join(',') + ')' : ''} ${ra.stat}`);
  const flags = [p.perSecond ? '/s' : '', p.duration !== undefined ? `dur${p.duration}` : '', p.canCrit ? 'crit' : '', p.appliesOnHit ? 'onhit' : '', p.hitShare !== undefined ? `share${p.hitShare}` : '', p.recipient && p.recipient !== 'enemy' ? p.recipient : ''].filter(Boolean).join(',');
  return `${p.kind}${p.damageType ? ':' + p.damageType : ''} ${bits.join(' + ') || '0'}${flags ? ' [' + flags + ']' : ''}`;
}
