/**
 * Rune read-model for the UI: lookups over data/generated/runes.json, and the compact URL encoding of a page.
 *
 * URL `rp=` (carried between pages like the items):
 *   absent  → the champion's default page (the game's recommended page; engine `'default'`)
 *   `none`  → no runes
 *   `P3112I1021-002` → a page: primary tree letter + the chosen index in each of its four rows (keystone first),
 *            secondary tree letter + (row, index) of its two runes, `-`, the index in each of the three shard rows.
 *            Tree letters: P Precision, D Domination, S Sorcery, R Resolve, I Inspiration.
 * A string that does not decode is ignored (the default page), never an error.
 */
import type { RuneData, RunePage, RuneRecord, RuneTree } from '@/engine';

export interface RuneView {
  data: RuneData;
  runeById: Map<number, RuneRecord>;
  trees: RuneTree[];               // the five trees, game order
  treeById: Map<number, RuneTree>;
  shardRows: number[][];
}

const LETTER: Record<string, string> = { Precision: 'P', Domination: 'D', Sorcery: 'S', Resolve: 'R', Inspiration: 'I' };

export function buildRuneView(data: RuneData | undefined): RuneView | undefined {
  if (!data?.runes?.length || !data.trees?.length) return undefined;
  const trees = data.trees.filter((t) => t.name !== 'Shards' && t.rows.length >= 4);
  return { data, runeById: new Map(data.runes.map((r) => [r.id, r])), trees, treeById: new Map(trees.map((t) => [t.id, t])), shardRows: data.shardRows };
}

export const runeIconUrl = (icon: string | undefined, id: number): string => `${import.meta.env.BASE_URL}img/rune/${(icon || `${id}.png`).split('/').pop()}`;

const letterOf = (t: RuneTree) => LETTER[t.name] ?? t.name.charAt(0).toUpperCase();

export function encodePage(rv: RuneView, page: RunePage): string | null {
  const p = rv.treeById.get(page.primaryStyle), s = rv.treeById.get(page.subStyle);
  if (!p || !s || page.perks.length !== 6 || page.shards.length !== 3) return null;
  const prim = page.perks.slice(0, 4).map((id, row) => p.rows[row]?.indexOf(id) ?? -1);
  const sec = page.perks.slice(4, 6).map((id) => { const row = s.rows.findIndex((r, i) => i > 0 && r.includes(id)); return row < 0 ? null : [row, s.rows[row].indexOf(id)]; });
  const sh = page.shards.map((id, i) => rv.shardRows[i]?.indexOf(id) ?? -1);
  if (prim.some((i) => i < 0 || i > 9) || sec.some((x) => !x) || sh.some((i) => i < 0 || i > 9)) return null;
  return `${letterOf(p)}${prim.join('')}${letterOf(s)}${sec.map((x) => x!.join('')).join('')}-${sh.join('')}`;
}

export function decodePage(rv: RuneView, raw: string): RunePage | null {
  const m = /^([A-Z])(\d)(\d)(\d)(\d)([A-Z])(\d)(\d)(\d)(\d)-(\d)(\d)(\d)$/.exec(raw);
  if (!m) return null;
  const tree = (l: string) => rv.trees.find((t) => letterOf(t) === l);
  const p = tree(m[1]), s = tree(m[6]);
  if (!p || !s) return null;
  const pick = (t: RuneTree, row: number, i: number) => t.rows[row]?.[i];
  const perks = [pick(p, 0, +m[2]), pick(p, 1, +m[3]), pick(p, 2, +m[4]), pick(p, 3, +m[5]), pick(s, +m[7], +m[8]), pick(s, +m[9], +m[10])];
  const shards = [rv.shardRows[0]?.[+m[11]], rv.shardRows[1]?.[+m[12]], rv.shardRows[2]?.[+m[13]]];
  if (perks.some((x) => x === undefined) || shards.some((x) => x === undefined)) return null;
  return { primaryStyle: p.id, subStyle: s.id, perks: perks as number[], shards: shards as number[] };
}

export const samePage = (a: RunePage | null | undefined, b: RunePage | null | undefined): boolean =>
  !!a && !!b && a.primaryStyle === b.primaryStyle && a.subStyle === b.subStyle && a.perks.join() === b.perks.join() && a.shards.join() === b.shards.join();

/** A full legal page in a tree pair: the first rune of every row (used when a tree changes and nothing fits). */
export function firstPage(rv: RuneView, primary: number, sub: number, shards?: number[]): RunePage {
  const p = rv.treeById.get(primary)!, s = rv.treeById.get(sub)!;
  return { primaryStyle: p.id, subStyle: s.id, perks: [p.rows[0][0], p.rows[1][0], p.rows[2][0], p.rows[3][0], s.rows[1][0], s.rows[2][0]], shards: shards ?? rv.shardRows.map((r) => r[0]) };
}
