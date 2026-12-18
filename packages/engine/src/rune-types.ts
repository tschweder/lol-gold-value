// Runes and stat shards (docs/SPEC-runes.md). The rune data (data/generated/runes.json, written by packages/runes),
// the default pages (data/generated/rune-pages.json, when the game data provides them), the encodings
// (packages/models/src/runes/*.ts, one RuneModel per rune and shard) and the page rules. Browser-safe, pure.

import type { Effect, Tunable } from './model-types.ts';

export type RuneTreeName = 'Precision' | 'Domination' | 'Sorcery' | 'Resolve' | 'Inspiration' | 'Shards';

/** What a participant's `perks.styles[].selections[].var1..3` reports for this rune (SPEC-runes.md §1). */
export interface RuneEndOfGameStat {
  var: 1 | 2 | 3;
  label: string;
  meaning?: 'damage' | 'healing' | 'shielding' | 'mitigated' | 'gold' | 'time' | 'stacks' | 'other';
  /** how the meaning was established, doubts (packages/runes RESEARCH.md) */
  note?: string;
}

/** One rune or stat shard as packages/runes writes it (SPEC-runes.md §1). */
export interface RuneRecord {
  id: number;
  key: string;
  name: string;
  tree: RuneTreeName;
  treeId: number;
  /** 0 = keystone (shards: 0 offense, 1 flex, 2 defense) */
  row: 0 | 1 | 2 | 3;
  icon: string;
  text: string;
  rawText: string;
  textHash: string;
  values: { key: string; kind: 'constant' | 'calculation'; [k: string]: unknown }[];
  cooldown?: number | number[];
  endOfGameStats?: RuneEndOfGameStat[];
}

/** A rune tree: the legal choices per row (row 0 = keystones). */
export interface RuneTree { id: number; name: string; icon: string; rows: number[][] }

/** What the engine reads from data/generated/runes.json. */
export interface RuneData {
  runes: RuneRecord[];
  trees: RuneTree[];
  /** the three stat-shard rows: offense, flex, defense */
  shardRows: number[][];
}

/** A rune page (SPEC-runes.md §2). perks: keystone, three primary runes (rows 1-3), two secondary runes. */
export interface RunePage {
  primaryStyle: number;
  subStyle: number;
  perks: number[];
  shards: number[];
}

/** How a request names the page: a page, the champion's default page, or no runes. */
export type RunePageSpec = RunePage | 'default' | 'none';

/** One encoding per rune and shard: packages/models/src/runes/<id>-<kebab-name>.ts (SPEC-runes.md §2). */
export interface RuneModel {
  runeId: number;
  name: string;
  reviewedPatch: string;
  /** from runes.json; a mismatch means the rune's text changed since the review */
  textHash: string;
  tunables?: Record<string, Tunable>;
  /** the SAME Effect union as item passives; every sentence covered by an effect or an `ignored` */
  effects: Effect[];
  modelNotes?: string;
}

/** Default rune pages per champion id (data/generated/rune-pages.json), when the game data provides them. */
export type RunePages = Record<string, RunePage>;

/**
 * Checks a page against the rune data: the primary tree's keystone and one rune from each of its rows 1-3, two runes
 * of the secondary tree (a different tree, not the shards) from two different rows 1-3, and one shard from each shard
 * row. Returns the problems in player language (empty = legal).
 */
export function runePageProblems(page: RunePage, data: RuneData): string[] {
  const out: string[] = [];
  const name = (id: number) => data.runes.find((r) => r.id === id)?.name ?? String(id);
  const tree = (id: number) => data.trees.find((t) => t.id === id);
  const primary = tree(page.primaryStyle), secondary = tree(page.subStyle);
  if (!primary) out.push(`primary tree ${page.primaryStyle} is not a rune tree`);
  if (!secondary) out.push(`secondary tree ${page.subStyle} is not a rune tree`);
  if (primary && secondary && primary.id === secondary.id) out.push('the secondary tree must differ from the primary tree');
  const perks = Array.isArray(page.perks) ? page.perks : [];
  const shards = Array.isArray(page.shards) ? page.shards : [];
  if (perks.length !== 6) out.push(`a page has 6 runes (keystone, 3 primary, 2 secondary); this one has ${perks.length}`);
  if (shards.length !== 3) out.push(`a page has 3 stat shards; this one has ${shards.length}`);
  if (primary && perks.length >= 1) {
    if (!(primary.rows[0] ?? []).includes(perks[0])) out.push(`${name(perks[0])} is not a keystone of ${primary.name}`);
    const rowsUsed = new Set<number>();
    for (const id of perks.slice(1, 4)) {
      const row = primary.rows.findIndex((r, i) => i > 0 && r.includes(id));
      if (row < 0) out.push(`${name(id)} is not a rune of ${primary.name} (rows 1-3)`);
      else if (rowsUsed.has(row)) out.push(`two primary runes from row ${row} of ${primary.name}`);
      else rowsUsed.add(row);
    }
  }
  if (secondary && perks.length >= 5) {
    const rowsUsed = new Set<number>();
    for (const id of perks.slice(4, 6)) {
      const row = secondary.rows.findIndex((r, i) => i > 0 && r.includes(id));
      if (row < 0) out.push(`${name(id)} is not a rune of ${secondary.name} (rows 1-3; no keystone in the secondary tree)`);
      else if (rowsUsed.has(row)) out.push(`the two secondary runes must come from different rows of ${secondary.name}`);
      else rowsUsed.add(row);
    }
  }
  shards.forEach((id, i) => { if (!(data.shardRows[i] ?? []).includes(id)) out.push(`${name(id)} is not a stat shard of shard row ${i + 1}`); });
  return out;
}

/** The participant's perks as Riot's Match-V5 reports them (RiotParticipant.perks). */
export interface RiotPerks {
  statPerks?: { offense?: number; flex?: number; defense?: number };
  styles?: { description?: string; style: number; selections: { perk: number; var1?: number; var2?: number; var3?: number }[] }[];
}

/** The page and the end-of-game var1..3 values from a participant's perks; undefined when the participant has none. */
export function runePageFromPerks(perks: RiotPerks | undefined): { page: RunePage; vars: Map<number, [number, number, number]> } | undefined {
  if (!perks?.styles?.length) return undefined;
  const primary = perks.styles.find((s) => s.description === 'primaryStyle') ?? perks.styles[0];
  const sub = perks.styles.find((s) => s.description === 'subStyle') ?? perks.styles.find((s) => s !== primary);
  const vars = new Map<number, [number, number, number]>();
  const num = (x: number | undefined) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
  for (const s of [primary, sub]) for (const sel of s?.selections ?? []) vars.set(sel.perk, [num(sel.var1), num(sel.var2), num(sel.var3)]);
  const sp = perks.statPerks ?? {};
  return {
    page: {
      primaryStyle: primary.style, subStyle: sub?.style ?? 0,
      perks: [...primary.selections.map((x) => x.perk), ...(sub?.selections ?? []).map((x) => x.perk)],
      shards: [sp.offense, sp.flex, sp.defense].filter((x): x is number => typeof x === 'number' && x > 0),
    },
    vars,
  };
}
