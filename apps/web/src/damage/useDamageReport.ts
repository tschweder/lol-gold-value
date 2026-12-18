/** The calculator request and report for one champion: dummy, ranks, combo, stacks, the build's items and runes. */
import { useMemo } from 'react';
import type { ChampionKit } from '@/engine';
import { damageCalc, type DamageCalcRequest, type DamageReport } from '@/engine/damage';
import { runeSpecOf, runeStateFor, useApp, useCtx } from '@/state/app';
import { useBuild } from '@/state/build';
import { useQuery } from '@/state/url';
import { useDamageState } from './state';

export function useDamageReport(kit: ChampionKit) {
  const { engine, view } = useApp();
  const ctx = useCtx();
  const build = useBuild();
  const st = useDamageState(kit);
  const { params } = useQuery();
  const itemIds = build.ids;
  const rpRaw = params.get('rp');
  // The page for THIS champion (the champion page's damage tab may differ from the context's champion).
  const runes = useMemo(() => runeStateFor(view, engine, kit.id, rpRaw), [view, engine, kit.id, rpRaw]);
  const req = useMemo((): DamageCalcRequest => ({
    championId: kit.id, level: st.level, itemIds, target: { ...st.target, level: st.level }, crit: st.crit,
    tunables: ctx.tunables, ...(st.ranks ? { ranks: st.ranks } : {}), ...(st.combo ? { combo: st.combo } : {}),
    ...(Object.keys(st.stacks).length ? { stacks: st.stacks } : {}),
    ...(runes ? { runes: runeSpecOf(runes) } : {}), ...(Object.keys(ctx.runeTunables).length ? { runeTunables: ctx.runeTunables } : {}),
  }), [kit.id, st.level, itemIds, st.target, st.crit, ctx.tunables, st.ranks, st.combo, st.stacks, runes, ctx.runeTunables]);
  const report = useMemo<DamageReport | { error: string }>(() => {
    try { return damageCalc(engine, req); } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
  }, [engine, req]);
  const curHp = st.target.maxHealth * (st.target.currentHealthPercent ?? 100) / 100;
  return { st, runes, req, report, curHp, build, itemIds };
}
