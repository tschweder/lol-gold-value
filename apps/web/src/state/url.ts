import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Every view-defining piece of state lives in the query string (Expert mode does not: it is per device).
 *
 * Shared context (carried between pages by the nav and links):
 *   champ=<championId>       champion (absent = generic). Never written silently by visiting a page.
 *   scn=<phase>-<target>     scenario preset. Absent = mid-bruiser; on the workbench (/) the phase is then AUTO (the
 *                            preset whose budget is nearest the build's cost). `auto-<target>` keeps the phase automatic.
 *   lvl=<1..18>              level override (absent = the preset's level)
 *   g=ab | a                 grade filter (absent = all)                                       [Expert]
 *   play=<0..100> | neutral  playstyle: percent of the champion's job that is damage (absent = the champion's
 *                            default); `neutral` = no role weighting. Ignored without a champion. [Expert]
 *   t.<itemId>.<key>=<n>     tunable overrides                                                  [Expert]
 *   items=<id,id,…>          the loadout's items (present-but-empty = empty build)
 *   cmp=<id,id,…>            pinned build B for comparison
 *   dt=<preset>, d.hp d.bhp d.cur d.ar d.mr d.dr, crit=none|always   target dummy and crit mode [d.*, crit: Expert]
 *   rp=<page>|none           rune page (absent = the champion's default page; see src/runes/model.ts)
 *   rt.<runeId>.<key>=<n>    rune tunable overrides                                             [Expert]
 * Page state (dropped when navigating to another page):
 *   workbench (/): tab=damage|stats|next (absent = value), dv=cast|combo (damage view; absent = over a fight),
 *                  dur=<1..60>, fm=autos|custom, prio=<QWERA>, kill=0 (fight simulation; fm, prio, kill: Expert),
 *                  ranks=<Q><W><E><R>, combo=<tokens Q W E R A>, stk.<slot>=<stacks> [Expert],
 *                  from=match:<matchId>:<participantId> (opened from a match), item (drawer)
 *   items (/items): q, sort, dir, cls (absent = legendary), stat, nr (show the not-ranked group), item (drawer)
 *   match: p=<participantId>, tab=timeline|totals, m=mitigated|healing, id & pf (the search it came from)
 * Old addresses (/build, /dummy, /champions/:id/damage, table links on /, /methodology) redirect with their
 * parameters — see src/pages/Redirects.tsx. Unknown or stale values (renamed tunables, removed items, old presets)
 * are ignored, never an error.
 */
export type Patch = Record<string, string | number | null | undefined>;

const CARRIED = new Set(['champ', 'scn', 'lvl', 'g', 'play', 'items', 'cmp', 'dt', 'crit', 'rp']);
/** `d.*` = target dummy overrides (damage view): carried, so a shared link keeps its dummy. */
export const isCarried = (key: string): boolean => CARRIED.has(key) || key.startsWith('t.') || key.startsWith('d.') || key.startsWith('rt.');

export function carriedSearch(params: URLSearchParams, extra?: Patch): string {
  const out = new URLSearchParams();
  for (const [k, v] of params) if (isCarried(k)) out.set(k, v);
  if (extra) applyPatch(out, extra);
  const s = out.toString();
  return s ? `?${s}` : '';
}

export function applyPatch(params: URLSearchParams, patch: Patch): void {
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined) params.delete(k);
    else params.set(k, String(v));
  }
}

export function useQuery() {
  const [params, setParams] = useSearchParams();
  /** Merges a patch into the query string. Defaults to replace (no history entry). */
  const set = useCallback((patch: Patch, opts?: { push?: boolean }) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      applyPatch(next, patch);
      return next;
    }, { replace: !opts?.push, preventScrollReset: true });
  }, [setParams]);
  return { params, set };
}

export const parseIds = (raw: string | null): number[] => (raw ?? '').split(',').map((s) => Number(s)).filter((n) => Number.isInteger(n) && n > 0);

export function parseTunables(params: URLSearchParams, prefix = 't'): Record<number, Record<string, number>> {
  const out: Record<number, Record<string, number>> = {};
  const re = new RegExp(`^${prefix}\\.(\\d+)\\.(.+)$`);
  for (const [k, v] of params) {
    const m = re.exec(k);
    if (!m) continue;
    const n = Number(v);
    if (!Number.isFinite(n)) continue;
    (out[Number(m[1])] ??= {})[m[2]] = n;
  }
  return out;
}

export type GradeMode = 'all' | 'ab' | 'a';
export const GRADES: Record<GradeMode, ('A' | 'B' | 'C')[]> = { all: ['A', 'B', 'C'], ab: ['A', 'B'], a: ['A'] };
export const parseGrade = (raw: string | null): GradeMode => (raw === 'ab' || raw === 'a' ? raw : 'all');

/** Stable string of only the tunable params — a cheap memo key. */
export function useTunables(params: URLSearchParams, prefix = 't') {
  const key = useMemo(() => [...params].filter(([k]) => k.startsWith(`${prefix}.`)).map(([k, v]) => `${k}=${v}`).sort().join('&'), [params, prefix]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => parseTunables(params, prefix), [key]);
}
