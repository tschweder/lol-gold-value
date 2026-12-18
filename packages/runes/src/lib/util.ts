// Small helpers (copied from packages/kits/src/lib/util.ts; packages/runes is self-contained).
// Pure data handling: nothing from the raw snapshot is ever evaluated or executed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PKG = path.resolve(here, '..', '..');
export const ROOT = path.resolve(PKG, '..', '..');
export const RAW = path.join(ROOT, 'data', 'raw');
export const RUNES_RAW = path.join(PKG, 'raw');
export const OUT_RUNES = path.join(ROOT, 'data', 'generated', 'runes.json');
export const OUT_PAGES = path.join(ROOT, 'data', 'generated', 'rune-pages.json');
export const PATCH = '16.23.1';

export const readJson = (p: string): any => JSON.parse(fs.readFileSync(p, 'utf8'));

/** 32-bit FNV-1a over the lower-cased string — how League bins hash names ("{xxxxxxxx}"). */
export function fnv1a(str: string): number {
  let h = 0x811c9dc5;
  const s = str.toLowerCase();
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
export const binHash = (str: string): string => '{' + fnv1a(str).toString(16).padStart(8, '0') + '}';

/** Round float32 noise (0.30000001192092896 -> 0.3). */
export function r(x: number, digits = 4): number {
  if (typeof x !== 'number' || !Number.isFinite(x)) return x;
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}
/** bin "modifiable" stat fields are either a number or { baseValue }. */
export const mv = (o: any): number => (o && typeof o === 'object' ? o.baseValue ?? 0 : o ?? 0);
