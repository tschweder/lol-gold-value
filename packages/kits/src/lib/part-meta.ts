// Applies the calculator metadata of src/part-meta.ts (docs/SPEC-damage.md §1) to the parts of one ability / passive.
//
// Everything here is a change of REPRESENTATION that the fight model does not see:
//   - `hits: N`   the part holds the total of N hits; it becomes the per-hit amount (÷ N) with `hits: N` (the engine multiplies back)
//   - `share: k`  the part holds k x the game number (a realistic-landing factor baked into the amount); it becomes the game number
//                 (÷ k) and hitShare is multiplied by k (the engine multiplies hitShare in exactly where it multiplied the amount)
//   - `split`     a blended part becomes its real alternatives (`variantOf` group, `variantWeight` = the blend weight):
//                 from: 'variants' -> the alternatives the blend was built from (heuristic min / max or "instead" pairs, override mixes)
//                 factor           -> alternative = part x factor; Σ weight x factor must be 1
//                 the generator checks that Σ weight x alternative equals the blended part, so the fight average is unchanged.
// scripts/rotation-check.ts verifies the end result through the engine for all champions.
import type { EffectPart, Ratio } from '../types.ts';
import type { PartProvenance } from './heuristics.ts';
import { r } from './util.ts';

export interface SplitSpec {
  /** variantOf group id, unique within the ability (lower-case, dashes) */
  group: string;
  /** 'variants' = use the alternatives the blend was built from, in their order; otherwise each variant needs `factor` */
  from?: 'variants';
  variants: { l: string; factor?: number; w?: number; blend?: string }[];
}
/**
 * One piece of an `expand`: part x factor, labelled; pieces with the same `group` are alternatives (variantOf, weight w),
 * pieces without a group are summed. Σ (ungrouped factor) + Σ groups Σ (w x factor) must be 1, so the fight average is unchanged.
 * A piece's own `hits` turns its amount into a per-hit amount (as the entry-level `hits` does).
 */
export interface Piece { l: string; factor: number; group?: string; w?: number; hits?: number | number[]; blend?: string }
/**
 * `alt`: the part is already one of several alternatives that the kit weights through hitShare (e.g. 70% of casts shield an ally,
 * 30% damage an enemy): it joins `group` with variantWeight `w`, and hitShare is divided by w (the product is unchanged).
 */
export type PartMetaEntry = string | { l: string; blend?: string; hits?: number | number[]; share?: number; split?: SplitSpec; expand?: Piece[]; alt?: { group: string; w: number } };

const LABEL_RE = /^[A-Z0-9][A-Za-z0-9 ()%/+',.:&!?-]{0,58}$/;
const GROUP_RE = /^[a-z0-9][a-z0-9-]{0,30}$/;

const at = (k: number | number[], i: number) => (Array.isArray(k) ? k[i] ?? k[k.length - 1] : k);
function scalePart(p: EffectPart, k: number | number[], n: number): Pick<EffectPart, 'base' | 'ratios'> {
  const arr = (c: number | number[]) => (Array.isArray(c) ? c : Array(n).fill(c));
  const compact = (a: number[], d: number) => { const x = a.map((v) => r(v, d)); return x.every((v) => v === x[0]) ? x[0] : x; };
  return {
    base: p.base.map((x, i) => r(x * at(k, i), 6)), // 6 decimals: removes the 1e-9 noise of a value divided and multiplied back
    ratios: p.ratios.map((ra): Ratio => ({
      stat: ra.stat,
      coeff: compact(arr(ra.coeff).map((c, i) => c * at(k, i)), 7),
      ...(ra.coeffScaling ? { coeffScaling: ra.coeffScaling.map((s) => ({ stat: s.stat, coeff: compact(arr(s.coeff).map((c, i) => c * at(k, i)), 9) })) } : {}),
    })),
  };
}
/** Reference stat sheet for comparing two parts by value (a mid-game champion against a 2500-health target). */
const REF: Record<string, number> = {
  ap: 200, ad: 220, bonusAd: 100, baseAd: 120, maxHealth: 2200, bonusHealth: 600, armor: 90, bonusArmor: 40, mr: 60, bonusMr: 20,
  maxMana: 1200, bonusMana: 300, lethality: 15, critChance: 0.4, attackSpeed: 1.2, moveSpeed: 380,
  targetMaxHealth: 2500, targetCurrentHealth: 1500, targetMissingHealth: 1000,
};
/** Largest relative difference between two parts' values per rank at the reference stats (the fight model is linear in these). */
function diffValues(a: Pick<EffectPart, 'base' | 'ratios'>, b: Pick<EffectPart, 'base' | 'ratios'>, n: number): number {
  const val = (p: Pick<EffectPart, 'base' | 'ratios'>, i: number) => p.base[i] + p.ratios.reduce((t, ra) => t + (at(ra.coeff, i) + (ra.coeffScaling ?? []).reduce((u, cs) => u + at(cs.coeff, i) * (REF[cs.stat] ?? 0), 0)) * (REF[ra.stat] ?? 0), 0);
  let worst = 0;
  for (let i = 0; i < n; i++) { const x = val(a, i), y = val(b, i); worst = Math.max(worst, Math.abs(x - y) / Math.max(Math.abs(x), Math.abs(y), 1)); }
  return worst;
}
/** Largest relative difference between two parts' base / coefficients (same ratio list order assumed by stat). */
function diffParts(a: Pick<EffectPart, 'base' | 'ratios'>, b: Pick<EffectPart, 'base' | 'ratios'>, n: number): number {
  const vec = (p: Pick<EffectPart, 'base' | 'ratios'>) => {
    const m = new Map<string, number[]>();
    const add = (key: string, c: number | number[]) => { const v = Array.from({ length: n }, (_, i) => at(c, i)); const e = m.get(key); m.set(key, e ? e.map((x, i) => x + v[i]) : v); };
    add('base', p.base);
    for (const ra of p.ratios) { add(ra.stat, ra.coeff); for (const s of ra.coeffScaling ?? []) add(`${ra.stat}/${s.stat}`, s.coeff); }
    return m;
  };
  const va = vec(a), vb = vec(b);
  let worst = 0;
  for (const key of new Set([...va.keys(), ...vb.keys()])) {
    const x = va.get(key) ?? Array(n).fill(0), y = vb.get(key) ?? Array(n).fill(0);
    x.forEach((v, i) => { const d = Math.abs(v - y[i]); const s = Math.max(Math.abs(v), Math.abs(y[i])); if (d > 1e-6) worst = Math.max(worst, s > 1e-9 ? d / s : d); });
  }
  return worst;
}
function sumParts(list: { part: Pick<EffectPart, 'base' | 'ratios'>; w: number }[], n: number): Pick<EffectPart, 'base' | 'ratios'> {
  const base = Array(n).fill(0);
  type Acc = { stat: Ratio['stat']; coeff: number[]; sc?: Map<string, number[]> };
  const ratios = new Map<string, Acc>();
  for (const { part, w } of list) {
    part.base.forEach((x, i) => (base[i] += x * w));
    for (const ra of part.ratios) {
      const e: Acc = ratios.get(ra.stat) ?? { stat: ra.stat, coeff: Array(n).fill(0) };
      e.coeff = e.coeff.map((x, i) => x + at(ra.coeff, i) * w);
      for (const s of ra.coeffScaling ?? []) { e.sc ??= new Map(); const c = e.sc.get(s.stat) ?? Array(n).fill(0); e.sc.set(s.stat, c.map((x, i) => x + at(s.coeff, i) * w)); }
      ratios.set(ra.stat, e);
    }
  }
  return { base, ratios: [...ratios.values()].map((e) => ({ stat: e.stat, coeff: e.coeff, ...(e.sc ? { coeffScaling: [...e.sc].map(([stat, coeff]) => ({ stat: stat as Ratio['stat'], coeff })) } : {}) })) };
}

/**
 * `n` = entries per array (maxRank, or 18 for a passive). Returns the new part list; throws on any inconsistency so a stale
 * table entry cannot silently mislabel or change a kit.
 */
export function applyPartMeta(key: string, parts: EffectPart[], meta: PartMetaEntry[] | undefined, n: number): EffectPart[] {
  if (!meta) throw new Error(`${key}: no entry in src/part-meta.ts (every part needs a label)`);
  if (meta.length !== parts.length) throw new Error(`${key}: src/part-meta.ts has ${meta.length} entries for ${parts.length} parts`);
  const out: EffectPart[] = [];
  const groups = new Set<string>();
  const altGroups = new Map<string, number>();
  parts.forEach((p0, i) => {
    const m = typeof meta[i] === 'string' ? { l: meta[i] as string } : (meta[i] as Exclude<PartMetaEntry, string>);
    if (!LABEL_RE.test(m.l)) throw new Error(`${key}[${i}]: label "${m.l}" is not a short plain label`);
    const p = p0 as EffectPart & PartProvenance;
    // 1. alternatives (computed from the blended amount, before the per-hit / share transforms)
    let list: { part: EffectPart; l: string; w?: number; blend?: string }[];
    if (m.split) {
      const sp = m.split;
      if (!GROUP_RE.test(sp.group)) throw new Error(`${key}[${i}]: variant group "${sp.group}"`);
      if (groups.has(sp.group)) throw new Error(`${key}[${i}]: variant group "${sp.group}" used twice`);
      groups.add(sp.group);
      if (sp.from === 'variants') {
        const comps = p._variants;
        if (!comps || comps.length !== sp.variants.length) throw new Error(`${key}[${i}]: split from variants needs ${sp.variants.length} recorded alternatives, the part has ${comps?.length ?? 0}`);
        // compared by value: the kit's averaged coefficients carry rounding (5 decimals) that the exact alternatives do not
        const d = diffValues(sumParts(comps, n), p, n);
        if (d > 2e-3) throw new Error(`${key}[${i}]: the recorded alternatives do not average to the part (difference ${d}; by coefficient ${diffParts(sumParts(comps, n), p, n)})`);
        list = comps.map((c, j) => ({ part: { ...p, base: c.part.base, ratios: c.part.ratios }, l: sp.variants[j].l, w: sp.variants[j].w ?? c.w, blend: sp.variants[j].blend }));
        const wsum = list.reduce((t, x) => t + (x.w ?? 0), 0);
        if (Math.abs(wsum - 1) > 1e-9 || list.some((x, j) => Math.abs((x.w ?? 0) - comps[j].w) > 1e-9)) throw new Error(`${key}[${i}]: weights of a split from variants must be the blend weights (${comps.map((c) => c.w).join('/')})`);
      } else {
        if (sp.variants.some((v) => v.factor === undefined || v.w === undefined)) throw new Error(`${key}[${i}]: factor split needs factor and w for every variant`);
        const t = sp.variants.reduce((s, v) => s + v.factor! * v.w!, 0), ws = sp.variants.reduce((s, v) => s + v.w!, 0);
        if (Math.abs(t - 1) > 1e-6 || Math.abs(ws - 1) > 1e-9) throw new Error(`${key}[${i}]: factor split must have Σ w = 1 and Σ w x factor = 1 (got ${ws}, ${t})`);
        list = sp.variants.map((v) => ({ part: { ...p, ...scalePart(p, v.factor!, n) }, l: v.l, w: v.w, blend: v.blend }));
      }
    } else if (m.expand) {
      const ex = m.expand;
      const gw = new Map<string, number>();
      let total = 0;
      for (const pc of ex) {
        if (pc.group !== undefined) {
          if (!GROUP_RE.test(pc.group) || pc.w === undefined) throw new Error(`${key}[${i}]: expand piece "${pc.l}" needs a group id and w`);
          gw.set(pc.group, (gw.get(pc.group) ?? 0) + pc.w);
          total += pc.w * pc.factor;
        } else total += pc.factor;
      }
      for (const [g, w] of gw) { if (Math.abs(w - 1) > 1e-9) throw new Error(`${key}[${i}]: weights of group "${g}" sum to ${w}`); if (groups.has(g)) throw new Error(`${key}[${i}]: variant group "${g}" used twice`); groups.add(g); }
      if (Math.abs(total - 1) > 1e-6) throw new Error(`${key}[${i}]: expand pieces add up to ${total} x the part, not 1`);
      list = ex.map((pc) => {
        let q: EffectPart = { ...p, ...scalePart(p, pc.factor, n) };
        if (pc.hits !== undefined) q = { ...q, ...scalePart(q, Array.isArray(pc.hits) ? pc.hits.map((v) => 1 / v) : 1 / pc.hits, n), hits: pc.hits };
        if (pc.group !== undefined) { q.variantOf = pc.group; q.variantWeight = pc.w; }
        return { part: q, l: pc.l, w: pc.w, blend: pc.blend };
      });
    } else list = [{ part: { ...p }, l: m.l, blend: m.blend }];
    // 2. per-hit amounts and baked-in landing shares
    for (const x of list) {
      let q: EffectPart = x.part;
      if (m.hits !== undefined) {
        const h = m.hits;
        if ((Array.isArray(h) ? h : [h]).some((v) => !(v > 0) || v > 60)) throw new Error(`${key}[${i}]: hits ${JSON.stringify(h)}`);
        if (q.hits !== undefined) throw new Error(`${key}[${i}]: part already has hits (entry-level hits and piece hits cannot both be set)`);
        q = { ...q, ...scalePart(q, Array.isArray(h) ? h.map((v) => 1 / v) : 1 / h, n), hits: Array.isArray(h) && h.every((v) => v === h[0]) ? h[0] : h };
      }
      if (m.share !== undefined) {
        if (!(m.share > 0 && m.share <= 1)) throw new Error(`${key}[${i}]: share ${m.share}`);
        q = { ...q, ...scalePart(q, 1 / m.share, n), hitShare: r((q.hitShare ?? 1) * m.share, 6) };
      }
      if (m.alt) {
        if (!GROUP_RE.test(m.alt.group) || !(m.alt.w > 0 && m.alt.w <= 1)) throw new Error(`${key}[${i}]: alt ${JSON.stringify(m.alt)}`);
        if (m.split || m.expand) throw new Error(`${key}[${i}]: alt cannot be combined with split / expand`);
        const hs = (q.hitShare ?? 1) / m.alt.w;
        if (hs > 1 + 1e-9) throw new Error(`${key}[${i}]: alt weight ${m.alt.w} is larger than the part's hitShare ${q.hitShare ?? 1}`);
        q = { ...q, variantOf: m.alt.group, variantWeight: m.alt.w };
        if (Math.abs(hs - 1) < 1e-9) delete q.hitShare; else q.hitShare = r(hs, 6);
        altGroups.set(m.alt.group, (altGroups.get(m.alt.group) ?? 0) + m.alt.w);
      }
      q.label = x.l;
      if (m.split) { q.variantOf = m.split.group; q.variantWeight = x.w; }
      const blend = x.blend ?? m.blend;
      if (blend) q.blend = blend;
      out.push(q);
    }
  });
  for (const [g, w] of altGroups) {
    if (groups.has(g)) throw new Error(`${key}: alt group "${g}" also used by a split / expand`);
    if (Math.abs(w - 1) > 1e-9) throw new Error(`${key}: alt weights of group "${g}" sum to ${w}`);
  }
  return out;
}

/** Remove the generator-internal provenance fields (`_src`, `_variants`, `_levelScaled`) before a kit is written. */
export function stripProvenance(parts: EffectPart[]): EffectPart[] {
  return parts.map((p) => {
    const q: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(p)) if (!k.startsWith('_') && v !== undefined) q[k] = v;
    return q as unknown as EffectPart;
  });
}
