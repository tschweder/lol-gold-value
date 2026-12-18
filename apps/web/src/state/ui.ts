import { useSyncExternalStore } from 'react';

/** Tiny cross-component flags (not view state — nothing here belongs in a shared link). */
type Flags = { championPicker: boolean };
let flags: Flags = { championPicker: false };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

export function setFlag<K extends keyof Flags>(key: K, value: Flags[K]): void {
  if (flags[key] === value) return;
  flags = { ...flags, [key]: value };
  listeners.forEach((l) => l());
}
export const useFlag = <K extends keyof Flags>(key: K): Flags[K] => useSyncExternalStore(subscribe, () => flags[key], () => flags[key]);
export const openChampionPicker = () => setFlag('championPicker', true);

const RECENT_KEY = 'gv.recent-champions';
export function readRecentChampions(): string[] {
  try { const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 8) : []; } catch { return []; }
}
export function pushRecentChampion(id: string): void {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecentChampions().filter((x) => x !== id)].slice(0, 8))); } catch { /* private mode: recents are a convenience only */ }
}
