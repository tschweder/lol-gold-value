import { useSyncExternalStore } from 'react';

export interface Toast { id: number; message: string; action?: { label: string; run: () => void } }

let current: Toast | null = null;
let seq = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showToast(message: string, action?: Toast['action'], ms = 6000): void {
  current = { id: ++seq, message, action };
  clearTimeout(timer);
  timer = setTimeout(dismissToast, ms);
  emit();
}
export function dismissToast(): void {
  if (!current) return;
  current = null;
  clearTimeout(timer);
  emit();
}
export function useToast(): Toast | null {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => current, () => null);
}
