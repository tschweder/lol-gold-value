/**
 * Stat caps in a build (crit chance 100 %). The engine is adding `BuildValuation.caps` and `StatLine.overCap`
 * (attributed in slot order); this reads them when present. Until then the cap facts — how much of a capped
 * stat the build holds and which slot pushes it over — are derived here from the item stat blocks, in the same
 * slot order. Only the engine can say what the wasted part is worth, so `fromEngine` tells the UI whether it may
 * print a gold figure for it.
 */
import type { BuildValuation, StatKey, StatLine } from './contract';
import type { AppView } from './view';

export interface CapInfo { stat: StatKey; total: number; cap: number; wasted: number; wastedOn: number[] }
export interface SlotCap { stat: StatKey; wasted: number; cap: number; total: number; gold?: number }
export interface BuildCaps { caps: CapInfo[]; bySlot: SlotCap[][]; fromEngine: boolean }

type EngineBuild = BuildValuation & { caps?: CapInfo[] };

const CAPS: Partial<Record<StatKey, number>> = { critChancePercent: 100 };

export function buildCaps(bv: BuildValuation, view: AppView): BuildCaps {
  const eb = bv as EngineBuild;
  if (Array.isArray(eb.caps)) {
    // The engine values the wasted points at nothing and attributes them in slot order (stat lines and passive grants).
    const caps = eb.caps.filter((c) => c.wasted > 0);
    const bySlot = bv.items.map((v) => {
      const out: SlotCap[] = v.stats.filter((l) => (l.overCap?.wasted ?? 0) > 1e-9).map((l) => ({ stat: l.stat, wasted: l.overCap!.wasted, cap: l.overCap!.cap, total: l.overCap!.total, gold: 0 }));
      for (const e of v.effects) {
        if (!e.overCap || e.overCap.wasted <= 1e-9) continue;
        const stat = caps.find((c) => c.wastedOn.includes(v.itemId))?.stat ?? caps[0]?.stat ?? 'critChancePercent';
        const same = out.find((x) => x.stat === stat);
        if (same) same.wasted += e.overCap.wasted; else out.push({ stat, wasted: e.overCap.wasted, cap: e.overCap.cap, total: e.overCap.total, gold: 0 });
      }
      return out;
    });
    return { caps, bySlot, fromEngine: true };
  }
  // fallback: same rule, slot order, owned items only
  const bySlot: SlotCap[][] = bv.items.map(() => []);
  const caps: CapInfo[] = [];
  for (const [stat, cap] of Object.entries(CAPS) as [StatKey, number][]) {
    let total = 0;
    const wastedOn: number[] = [];
    bv.items.forEach((v, i) => {
      if (v.notOwnable) return;
      const amount = view.itemById.get(v.itemId)?.stats.find(([k]) => k === stat)?.[1] ?? 0;
      if (!amount) return;
      const before = total; total += amount;
      const wasted = Math.max(0, Math.min(amount, total - Math.max(cap, before)));
      if (wasted > 0) { bySlot[i].push({ stat, wasted, cap, total }); wastedOn.push(v.itemId); }
    });
    if (total > cap) caps.push({ stat, total, cap, wasted: total - cap, wastedOn });
  }
  for (const list of bySlot) for (const c of list) c.total = caps.find((x) => x.stat === c.stat)?.total ?? c.total;
  return { caps, bySlot, fromEngine: false };
}

/** Over-cap part of one candidate's stats when it is added to (or swapped into) a build: engine line info first. */
export function candidateOverCap(lines: StatLine[], ownedTotals: Partial<Record<StatKey, number>>): SlotCap[] {
  const out: SlotCap[] = [];
  for (const l of lines) {
    const o = l.overCap;
    if (o) { if (o.wasted > 1e-9) out.push({ stat: l.stat, wasted: o.wasted, cap: o.cap, total: o.total, gold: 0 }); continue; }
    const cap = CAPS[l.stat];
    if (cap === undefined) continue;
    const before = ownedTotals[l.stat] ?? 0;
    const wasted = Math.max(0, Math.min(l.amount, before + l.amount - Math.max(cap, before)));
    if (wasted > 0) out.push({ stat: l.stat, wasted, cap, total: before + l.amount });
  }
  return out;
}
