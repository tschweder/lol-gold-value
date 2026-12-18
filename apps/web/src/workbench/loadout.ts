/**
 * The last workbench loadout on this device (localStorage gv.loadout): champion, level, stage/target, items, runes,
 * pinned build. Restored only when the workbench is opened with no loadout parameter — a shared link always wins.
 */
import type { Patch } from '@/state/url';

const KEY = 'gv.loadout';
export const LOADOUT_PARAMS = ['champ', 'lvl', 'scn', 'items', 'rp', 'cmp'] as const;

export const hasLoadoutParams = (p: URLSearchParams): boolean => LOADOUT_PARAMS.some((k) => p.has(k));

export function readLoadout(): Patch | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Record<string, unknown> | null;
    if (!v || typeof v !== 'object') return null;
    const out: Patch = {};
    for (const k of LOADOUT_PARAMS) if (typeof v[k] === 'string') out[k] = v[k] as string;
    return Object.keys(out).length ? out : null;
  } catch { return null; }
}

export function saveLoadout(p: URLSearchParams): void {
  const out: Record<string, string> = {};
  for (const k of LOADOUT_PARAMS) { const v = p.get(k); if (v !== null) out[k] = v; }
  try { if (Object.keys(out).length) localStorage.setItem(KEY, JSON.stringify(out)); } catch { /* private mode */ }
}
