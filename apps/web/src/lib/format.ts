const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

export const MINUS = '−';

/** Whole gold, thousands-separated. */
export const fmtGold = (n: number): string => nf0.format(Math.round(n)).replace('-', MINUS);
export const fmtNum = (n: number, digits: 0 | 1 | 2 = 0): string => (digits === 0 ? nf0 : digits === 1 ? nf1 : nf2).format(n).replace('-', MINUS);
/** 1.21 → "121%" */
export const fmtPct = (ratio: number): string => `${Math.round(ratio * 100)}%`;
export const fmtSigned = (n: number, digits: 0 | 1 = 0): string => {
  const r = digits === 0 ? Math.round(n) : Math.round(n * 10) / 10;
  if (r === 0) return '±0';
  return `${r > 0 ? '+' : MINUS}${(digits === 0 ? nf0 : nf1).format(Math.abs(r))}`;
};
/** Signed difference between two ratios, in percentage points. */
export const fmtPts = (a: number, b: number): string => fmtSigned(Math.round(a * 100) - Math.round(b * 100));
export const fmtFit = (fit: number): string => `×${fit.toFixed(2)}`;

/** Efficiency as a percentage; null (an item or build that costs nothing) is "n/a", never 0%. */
export const fmtEff = (ratio: number | null | undefined): string => (ratio === null || ratio === undefined || !Number.isFinite(ratio) ? 'n/a' : fmtPct(ratio));

export type Tone = 'over' | 'under' | 'par';
/** Tone of an efficiency against a par (the class median): neutral within ±3 points. */
export const toneVs = (ratio: number | null | undefined, par: number | null | undefined): Tone => {
  if (ratio == null || par == null) return 'par';
  const d = Math.round(ratio * 100) - Math.round(par * 100);
  return d > 3 ? 'over' : d < -3 ? 'under' : 'par';
};
export const ptsVs = (ratio: number, par: number): number => Math.round(ratio * 100) - Math.round(par * 100);
/** Efficiency / fit tone with a neutral band of ±3 %. */
export const toneOf = (ratio: number): Tone => (ratio > 1.03 ? 'over' : ratio < 0.97 ? 'under' : 'par');
export const toneWord = (t: Tone): string => (t === 'over' ? 'over' : t === 'under' ? 'under' : 'par');
export const toneArrow = (t: Tone): string => (t === 'over' ? '▲' : t === 'under' ? '▼' : '◆');

/**
 * Item texts give values that grow with level as "150-200 (lvl 1-18) (melee) / 120-160 (lvl 1-18) (ranged)".
 * Purely local rewrites to "150–200 (melee, by level) / 120–160 (ranged, by level)"; anything that does not
 * match the exact pattern is left alone.
 */
export const prettyPassive = (text: string): string => text
  .replace(/(\d[\d.,]*)\s*-\s*(\d[\d.,]*)(%?)\s*\(lvl (\d+)-(\d+)\)(\s*\((melee|ranged)\))?/g,
    (_m, a: string, b: string, pct: string, l0: string, l1: string, _g: string | undefined, kind: string | undefined) => {
      const by = l0 === '1' && l1 === '18' ? 'by level' : `by level ${l0}–${l1}`;
      return `${a}–${b}${pct} (${kind ? `${kind}, ` : ''}${by})`;
    });

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const cx = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(' ');
