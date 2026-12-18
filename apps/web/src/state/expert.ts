/**
 * Simple / Expert: Simple by default; Expert shows every detail. Per device (localStorage gv.expert), not in the URL,
 * kept in sync across tabs (storage event).
 */
import { useSyncExternalStore } from 'react';

const KEY = 'gv.expert';
const listeners = new Set<() => void>();
let value = read();

function read(): boolean { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } }
function emit() { for (const l of listeners) l(); }

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === KEY) { value = read(); emit(); } });
}

export function setExpert(on: boolean): void {
  value = on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* private mode: this tab only */ }
  emit();
}
export const toggleExpert = (): void => setExpert(!value);

export function useExpert(): boolean {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => value, () => false);
}
