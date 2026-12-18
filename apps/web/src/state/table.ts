import { useMemo } from 'react';
import type { ItemValuation } from '@/engine';
import type { AppView } from '@/engine/view';
import { useApp, useCtx } from './app';

/**
 * Efficiency is anchored on basic-item prices, so it only means something
 * against the item's own class. `par` is the class median of the GENERIC
 * efficiency over the rankable items of the class (what a typical buyer gets),
 * or null when the class has too few ranked items to have one. A champion's
 * own figure is read against the same par: "is this item as good for my
 * champion as a typical item of its class is for its typical buyer?"
 */
export interface ClassPar { generic: number | null; n: number }
export interface TableData { rows: ItemValuation[]; byId: Map<number, ItemValuation>; par: Record<string, ClassPar> }

const median = (a: number[]): number | null => {
  if (a.length < 3) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const cache = new WeakMap<ItemValuation[], TableData>();

export function tableData(view: AppView, rows: ItemValuation[]): TableData {
  const hit = cache.get(rows);
  if (hit) return hit;
  const g: Record<string, number[]> = {};
  const byId = new Map<number, ItemValuation>();
  for (const v of rows) {
    byId.set(v.itemId, v);
    const item = view.itemById.get(v.itemId);
    if (!item || !item.rankable) continue;
    if (v.totals.genericEfficiency != null) (g[item.cls] ??= []).push(v.totals.genericEfficiency);
  }
  const par: Record<string, ClassPar> = {};
  for (const cls of Object.keys(g)) par[cls] = { generic: median(g[cls]), n: g[cls].length };
  const out = { rows, byId, par };
  cache.set(rows, out);
  return out;
}

/** All item valuations for the shared context, plus class medians. One memoised engine call. */
export function useTable(): TableData {
  const { view, engine } = useApp();
  const ctx = useCtx();
  return useMemo(() => tableData(view, engine.tableRows(ctx.evalCtx)), [view, engine, ctx.evalCtx]);
}
