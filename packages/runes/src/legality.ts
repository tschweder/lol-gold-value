// Legality of a rune page (docs/SPEC-runes.md §1) against the trees of runes.json. Pure function, no I/O.
import type { RunePage, RunesFile } from './types.ts';

/** Problems with a page; an empty list means the page is legal. */
export function pageProblems(page: RunePage, file: Pick<RunesFile, 'trees' | 'shardRows'>): string[] {
  const out: string[] = [];
  const primary = file.trees.find((t) => t.id === page.primaryStyle);
  const sub = file.trees.find((t) => t.id === page.subStyle);
  if (!primary) out.push(`primary style ${page.primaryStyle} is not a tree`);
  if (!sub) out.push(`secondary style ${page.subStyle} is not a tree`);
  if (primary && sub && primary.id === sub.id) out.push('primary and secondary tree are the same');
  if (!Array.isArray(page.perks) || page.perks.length !== 6) out.push(`perks must hold 6 runes (has ${page.perks?.length})`);
  if (!Array.isArray(page.shards) || page.shards.length !== 3) out.push(`shards must hold 3 (has ${page.shards?.length})`);
  if (primary && page.perks?.length === 6) primary.rows.forEach((row, i) => { if (!row.includes(page.perks[i])) out.push(`primary row ${i}: ${page.perks[i]} is not one of ${row.join('/')}`); });
  if (sub && page.perks?.length === 6) {
    const rows = page.perks.slice(4, 6).map((id) => sub.rows.findIndex((row, i) => i > 0 && row.includes(id)));
    rows.forEach((ri, k) => { if (ri < 0) out.push(`secondary rune ${page.perks[4 + k]} is not in rows 1-3 of ${sub.name}`); });
    if (rows[0] >= 0 && rows[0] === rows[1]) out.push('the two secondary runes come from the same row');
  }
  if (page.shards?.length === 3) file.shardRows.forEach((row, i) => { if (!row.includes(page.shards[i])) out.push(`shard row ${i}: ${page.shards[i]} is not one of ${row.join('/')}`); });
  return out;
}
