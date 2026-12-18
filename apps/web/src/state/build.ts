import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useApp } from './app';
import type { ChampionKit } from '@/engine';
import type { AppView } from '@/engine/view';
import { parseIds, useQuery } from './url';
import { showToast } from './toast';

export const MAX_SLOTS = 6;

/** Session-wide undo stack of previous `items` values (the URL holds the present). */
const history: string[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

const DEFAULT_BUILDS: Record<ChampionKit['archetype'], number[]> = {
  marksman: [6672, 3006, 3031, 3046],
  mage: [3089, 3020, 4645, 3157],
  assassin: [3142, 3158, 3814, 6694],
  fighter: [3078, 3047, 3053, 3071],
  tank: [3068, 3111, 3075, 3084],
  enchanter: [6617, 3158, 3107, 3504],
};
export const DEFAULT_CHAMPION = 'Jinx';

/** A sensible pre-filled build for the champion's archetype — never an empty first screen. */
export function defaultBuildFor(view: AppView, championId: string | undefined): number[] {
  const kit = championId ? view.kitById.get(championId) : undefined;
  const ids = DEFAULT_BUILDS[kit?.archetype ?? 'marksman'].filter((id) => view.itemById.has(id));
  return ids.length ? ids : view.items.filter((i) => i.cls === 'legendary').slice(0, 4).map((i) => i.id);
}

export function useBuild() {
  const { params, set } = useQuery();
  const { view } = useApp();
  const raw = params.get('items');
  // Ids that are not in this patch (a stale shared link) are dropped.
  const ids = useMemo(() => parseIds(raw).filter((id) => view.itemById.has(id)).slice(0, MAX_SLOTS), [raw, view]);
  const canUndo = useSyncExternalStore(subscribe, () => history.length > 0, () => false);

  const commit = useCallback((next: number[], record = true) => {
    if (record) { history.push(ids.join(',')); if (history.length > 50) history.shift(); emit(); }
    set({ items: next.slice(0, MAX_SLOTS).join(',') });
  }, [ids, set]);

  const undo = useCallback(() => {
    const prev = history.pop();
    if (prev === undefined) return false;
    emit();
    set({ items: prev });
    return true;
  }, [set]);

  const withUndoToast = useCallback((message: string) => showToast(message, { label: 'Undo', run: () => { undo(); } }), [undo]);

  return useMemo(() => ({
    ids, canUndo, undo,
    isFull: ids.length >= MAX_SLOTS,
    setAll: (next: number[]) => commit(next),
    /** Puts an item into a slot: replaces a filled slot, otherwise appends (no gaps). */
    place: (slot: number, id: number) => {
      const next = [...ids];
      if (slot < next.length) next[slot] = id; else next.push(id);
      commit(next);
    },
    add: (id: number) => { if (ids.length < MAX_SLOTS) commit([...ids, id]); },
    removeAt: (slot: number, name?: string) => {
      if (slot >= ids.length) return;
      commit(ids.filter((_, i) => i !== slot));
      withUndoToast(`Removed ${name ?? 'item'}`);
    },
    move: (from: number, to: number) => {
      if (from === to || from >= ids.length || to < 0 || to >= ids.length) return;
      const next = [...ids];
      const [x] = next.splice(from, 1);
      next.splice(to, 0, x);
      commit(next);
    },
    clear: () => { if (ids.length) { commit([]); withUndoToast('Cleared the build'); } },
  }), [ids, canUndo, undo, commit, withUndoToast]);
}
