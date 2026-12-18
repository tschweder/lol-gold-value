/** Build results of the workbench: stage, hero, per item, per stat, next item / swap. */
import { lazy, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { Help } from '@/components/Popover';
import { Link } from 'react-router-dom';
import type { BuildValuation, ItemValuation, StatKey } from '@/engine';
import type { UiItem } from '@/engine/view';
import { useApp, useCtx } from '@/state/app';
import { carriedSearch, GRADES, parseIds, useQuery } from '@/state/url';
import { DEFAULT_CHAMPION, defaultBuildFor, MAX_SLOTS, useBuild } from '@/state/build';
import { useTable, type TableData } from '@/state/table';
import { useSetScenario } from '@/state/scenario';
import { showToast } from '@/state/toast';
import { openChampionPicker } from '@/state/ui';
import { useMeta } from '@/lib/meta';
import { ChampIcon, Chip, EmptyState, Est, Gold, ItemIcon, Kbd, SectionLabel, Segmented, Skeleton, StatTag, useDialogFocus, useHotkey, useIsMobile, useLockBodyScroll } from '@/components/ui';
import { BulletBar, DivergingBar, ValueBar } from '@/components/bars';
import { cx, fmtEff, fmtFit, fmtGold, fmtNum, fmtPct, fmtSigned, prettyPassive, ptsVs, toneArrow, toneOf, toneVs, toneWord } from '@/lib/format';
import { classLabel, fmtStatAmount, STAT, STAT_GROUPS, statMeta, type StatGroup } from '@/lib/stats';
import { makeMatcher } from '@/lib/search';
import { ItemPicker, Slots } from '@/components/ItemSlots';
import { Tabs, TabPanel } from '@/components/Tabs';
import { buildCaps, candidateOverCap, type BuildCaps, type SlotCap } from '@/engine/caps';
import { RuneEditor } from '@/runes/RuneEditor';
import { RunesSection } from '@/runes/RuneResults';
export const WARN_NOTE = /over the|past 100|wasted|worth nothing|capped at/i;
export const ESTIMATE_NOTE = /floor|assum|estimate|judg/i;
export const PLAYSTYLE_NOTE = /^playstyle/i;
export const BUDGET_WARNING = /pick a later preset|scenario assumes/i;

/** The class median an item is read against (generic: what a typical buyer of that class gets). */
export const parOf = (table: TableData, cls: string | undefined): number | null => (cls ? table.par[cls]?.generic ?? null : null);



/**
 * What the workbench shows for the current loadout: the valuation (and the pinned build B),
 * par for these items, what playstyle weighting takes off, caps, and the engine's notes — each fact once.
 */
export function useBuildResults(ids: number[]) {
  const { view, engine } = useApp();
  const ctx = useCtx();
  const { params } = useQuery();
  const table = useTable();
  const bv = useMemo(() => engine.valueBuild(ids, ctx.evalCtx), [engine, ids, ctx.evalCtx]);
  const cmpRaw = params.get('cmp');
  const cmpIds = useMemo(() => (cmpRaw === null ? null : parseIds(cmpRaw).filter((id) => view.itemById.has(id)).slice(0, MAX_SLOTS)), [cmpRaw, view]);
  const cv = useMemo(() => (cmpIds ? engine.valueBuild(cmpIds, ctx.evalCtx) : null), [engine, cmpIds, ctx.evalCtx]);
  const parGold = useMemo(() => bv.items.reduce((s, v) => s + (v.notOwnable ? 0 : v.cost * (parOf(table, view.itemById.get(v.itemId)?.cls) ?? 1)), 0), [bv, table, view]);
  const neutral = useMemo(() => {
    if (!ctx.kit || ctx.playstyle?.neutral) return null;
    try { return engine.valueBuild(ids, { ...ctx.evalCtx, offenseShare: 'neutral' }); } catch { return null; }
  }, [engine, ids, ctx.evalCtx, ctx.kit, ctx.playstyle?.neutral]);
  const roleLoss = useMemo(() => bv.items.map((v, i) => {
    const n = neutral?.items[i]?.totals.totalGold;
    if (n === undefined || v.notOwnable) return 0;
    const loss = n - v.totals.totalGold;
    return loss > Math.max(25, n * 0.02) ? loss : 0;
  }), [bv, neutral]);
  const roleLossTotal = roleLoss.reduce((s, x) => s + x, 0);
  const caps = useMemo(() => buildCaps(bv, view), [bv, view]);
  const suppressedBySlot = bv.items.map((v) => !!v.notOwnable || v.effects.some((e) => e.suppressedBy));
  const overCapBySlot = caps.bySlot.map((list) => list.map((c) => `${fmtNum(c.wasted, 0)}% ${statMeta(c.stat).label.toLowerCase()} over the ${c.cap}% cap`).join(', '));
  const runeProblems = bv.runePage?.problems ?? [];
  const notices = [...new Set([
    ...bv.warnings.filter((w) => !runeProblems.some((p) => w.includes(p))),
    ...bv.suppressed.filter((s) => !bv.warnings.some((w) => w.includes(s.reason))).map((s) => `${view.itemById.get(s.itemId)?.name ?? 'Item'}: ${s.reason}.`),
  ])];
  return { bv, cv, cmpIds, table, parGold, roleLoss, roleLossTotal, caps, suppressedBySlot, overCapBySlot, notices };
}

// ───────────────────────── fight stage ─────────────────────────

export function StageControl({ bv }: { bv: BuildValuation }) {
  const { view } = useApp();
  const ctx = useCtx();
  const { phaseChoice, setPhase } = useSetScenario();
  const auto = phaseChoice === 'auto';
  const bvCost = bv.totals.cost;
  // With "Auto" the engine picks the stage (matchStageToBuild) and reports it; this only displays its answer.
  const st = bv.stage;
  const phase = view.phases.find((p) => p.id === (st?.scenarioId ?? ctx.scenarioId).split('-')[0]);
  const title = (st?.label ?? ctx.scenario.label).split(/\s*[(,]|\s+vs\s/)[0];
  const budget = st?.baselineGold ?? ctx.scenario.baselineGold;
  const ratio = budget > 0 ? bvCost / budget : 0;
  return (
    <div className="stage" data-testid="stage" data-auto={auto} data-phase={phase?.id ?? ctx.phase} data-stage={st?.scenarioId ?? ctx.scenarioId}>
      <div className="stage__row">
        <span className="label">Fight stage</span>
        <Segmented size="sm" label="Fight stage" value={auto ? 'auto' : ctx.phase} onChange={setPhase}
          options={[{ value: 'auto', label: 'Auto' }, ...view.phases.map((p) => ({ value: p.id, label: p.label, title: `${p.title}: level ${p.level}, ${fmtGold(p.baselineGold)} g standard budget` }))]} />
      </div>
      <p className="stage__note" data-testid="stage-note">
        {auto && st ? (
          <><span className="tag tag--ok">auto-selected</span> <strong data-testid="stage-label">{st.label}</strong>: its {fmtGold(st.baselineGold)} g standard budget is the nearest to this {fmtGold(bvCost)} g build. Champion fit is judged against champions with that much gold.</>
        ) : auto ? (
          <>Follows the build’s cost: <strong>{title}</strong> for now.</>
        ) : (
          <>Set by you: <strong>{title}</strong> ({fmtGold(budget)} g budget){ratio > 1.5 || (ratio > 0 && ratio < 0.5) ? <> — this build costs {fmtGold(bvCost)} g, so its efficiency will read {ratio > 1.5 ? 'too high' : 'low'} here.</> : '.'} <button type="button" className="link" onClick={() => setPhase('auto')}>Back to auto</button></>
        )}
      </p>
    </div>
  );
}

// ───────────────────────── hero ─────────────────────────

export function Hero({ bv, cv, champName, grade, ref_, parGold, stage, roleLoss, overstated }: { bv: BuildValuation; cv: BuildValuation | null; champName?: string; grade: string; ref_: React.RefObject<HTMLElement>; parGold: number; stage: string; roleLoss: number; overstated: boolean }) {
  const t = bv.totals;
  const owned = bv.items.filter((v) => !v.notOwnable);
  const par = t.cost > 0 && parGold > 0 ? parGold / t.cost : null;
  const tone = toneVs(t.efficiency, par);
  const empty = bv.items.length === 0;
  const estGold = GRADES[grade as 'all'].includes('C') ? bv.items.reduce((s, v) => s + v.totals.passiveGoldByGrade.C, 0) : 0;
  const dCmp = cv ? t.totalGold - cv.totals.totalGold : 0;
  // The number, taken apart: stats at wiki prices + passives for a typical buyer = the generic value;
  // the rest is what THIS champion gets out of the same items beyond (or short of) the typical buyer.
  const wikiStats = owned.reduce((s, v) => s + v.stats.reduce((x, l) => x + l.genericGold, 0), 0);
  const generic = t.genericTotalGold;
  const genericPassives = generic - wikiStats;
  const champDelta = champName ? t.totalGold - generic : 0;
  const gEff = t.cost > 0 ? generic / t.cost : null;
  const dTone = champDelta > 0.5 ? 'over' : champDelta < -0.5 ? 'under' : 'par';
  return (
    <section className="hero" ref={ref_} aria-label="Build value">
      <div className="wrap hero__inner">
        <div className="hero__main">
          <p className="label">{champName ? `Gold value for ${champName}` : 'Gold value'} <span className="hero__stage" data-testid="hero-stage">· {stage}</span>{overstated && <span className="hero__filter" data-testid="hero-overstated"> · overstated: build far above this stage’s budget</span>}{grade !== 'all' && <span className="hero__filter"> · grades {grade === 'ab' ? 'A+B' : 'A'} only</span>}</p>
          <p className="hero__value" aria-live="polite"><span className="num" data-testid="hero-value">{fmtGold(t.totalGold)}</span><span className="hero__unit">g</span>{estGold !== 0 && <Est title={`Includes ${fmtGold(estGold)} g of grade C estimates — open an item to read the rationale or adjust it, or switch the grade filter to A+B`} />}</p>
        </div>
        <dl className="hero__facts">
          <div className="hide-mobile"><dt>Gold spent</dt><dd className="num cost" data-testid="hero-cost">{fmtGold(t.cost)}<span className="unit">g</span></dd></div>
          <div>
            <dt>Efficiency</dt>
            <dd className={cx('num', `tone-${tone}`)} data-testid="hero-eff">{empty ? '—' : fmtEff(t.efficiency)}{!empty && par != null && t.efficiency != null && <small data-testid="hero-vs-par"> {toneArrow(tone)} {fmtSigned(ptsVs(t.efficiency, par))} vs par {fmtPct(par)}</small>}</dd>
          </div>
          {!champName && <div className="hide-mobile"><dt>Per slot</dt><dd className="num">{empty ? '—' : <>{fmtGold(t.valuePerSlot)}<span className="unit">g</span></>}</dd></div>}
          {cv && (
            <div className="hero__cmp" data-testid="hero-compare">
              <dt>vs pinned B</dt>
              <dd className="num">
                {fmtGold(cv.totals.totalGold)}<span className="unit">g</span> · {fmtEff(cv.totals.efficiency)}
                <small className={`tone-${dCmp > 0.5 ? 'over' : dCmp < -0.5 ? 'under' : 'par'}`}> {fmtSigned(dCmp)} g{t.efficiency != null && cv.totals.efficiency != null ? `, ${fmtSigned(ptsVs(t.efficiency, cv.totals.efficiency))} pts` : ''}</small>
              </dd>
            </div>
          )}
        </dl>
        {!empty && (
          <div className="sum" data-testid="hero-sum" aria-label="How the value is made up">
            <div className="sum__part sum__part--stat" data-testid="sum-stats"><span className="sum__label">Stats at wiki prices</span><span className="num sum__num">{fmtGold(wikiStats)}<span className="unit">g</span></span></div>
            <span className="sum__op" aria-hidden>+</span>
            <div className="sum__part sum__part--passive" data-testid="sum-passives"><span className="sum__label">Passives{champName ? ', typical buyer' : ''}</span><span className={cx('num sum__num', genericPassives < -0.5 && 'tone-under')}>{fmtGold(genericPassives)}<span className="unit">g</span></span></div>
            {champName && (
              <>
                <span className="sum__op" aria-hidden>=</span>
                <div className="sum__part sum__part--generic" data-testid="sum-generic"><span className="sum__label">For a typical buyer</span><span className="num sum__num">{fmtGold(generic)}<span className="unit">g</span> <small>{fmtEff(gEff)}</small></span></div>
                <span className="sum__op" aria-hidden>{champDelta < 0 ? '−' : '+'}</span>
                <div className={cx('sum__part', champDelta < 0 ? 'sum__part--loss' : 'sum__part--gain')} data-testid="sum-champ" title={`A fit of 1 is the typical buyer of each stat. ${champName} gets ${champDelta < 0 ? 'less' : 'more'} out of these stats and passives than their typical buyers do${roleLoss > 0 ? `; playstyle weighting alone takes ${fmtGold(roleLoss)} g off` : ''}. Compare ${champName}’s builds with each other, not with another champion’s.`}>
                  <span className="sum__label">{champName} gets {champDelta < 0 ? 'less' : 'more'} out of them</span>
                  <span className={cx('num sum__num', `tone-${dTone}`)}>{fmtGold(Math.abs(champDelta))}<span className="unit">g</span>{roleLoss > Math.max(100, t.totalGold * 0.03) && <small data-testid="hero-role-loss"> <span className="tag tag--play">playstyle</span> −{fmtGold(roleLoss)}</small>}</span>
                </div>
              </>
            )}
            <span className="sum__op" aria-hidden>=</span>
            <div className="sum__part sum__part--total"><span className="sum__label">{champName ? `For ${champName}` : 'Value'}</span><span className="num sum__num">{fmtGold(t.totalGold)}<span className="unit">g</span> <small>{fmtEff(t.efficiency)}</small></span></div>
          </div>
        )}
        <div className="hero__bar">
          {empty ? <p className="hero__prompt">Add an item to see what it is worth.</p> : (
            <>
              <ValueBar stat={wikiStats} passive={genericPassives} champDelta={champName ? champDelta : undefined} cost={t.cost} compareTotal={cv?.totals.totalGold} parGold={par != null ? parGold : null} parLabel="Par for these items: each at its class median" />
              <span className="hero__help"><Help title="What the bar shows" testid="hero-help"><p className="legend">
                <span className="legend__key legend__key--stat" /> stats
                <span className="legend__key legend__key--passive" /> passives
                {champName && champDelta > 0.5 && <><span className="legend__key legend__key--gain" /> {champName} beyond the typical buyer</>}
                {champName && champDelta < -0.5 && <><span className="legend__key legend__key--loss" /> lost on {champName}</>}
                {estGold !== 0 && <span className="legend__est"><Est /> estimates <span className="num">{fmtGold(estGold)}</span></span>}
                <span className="legend__key legend__key--cost" /> gold spent
                {par != null && <><span className="legend__key legend__key--par" /> par for these items (class medians)</>}
                {cv && <><span className="legend__key legend__key--cmp" /> pinned B</>}
              </p></Help></span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

// ───────────────────────── tab: per item ─────────────────────────

export function PerItem({ bv, table, champName, roleLoss, caps, onFill, onNext }: { bv: BuildValuation; table: TableData; champName?: string; roleLoss: number[]; caps: BuildCaps; onFill: () => void; onNext: () => void }) {
  const { view } = useApp();
  const ctx = useCtx();
  const { set } = useQuery();
  if (bv.items.length === 0) {
    return <EmptyState title="No items yet" action={<button type="button" className="btn btn--primary" onClick={onFill}>Add the first item</button>}>Fill a slot to see gold value against gold spent. “Best next item” already ranks first-item options.</EmptyState>;
  }
  const open = (id: number) => set({ item: id }, { push: true });
  const stat = bv.items.reduce((s, v) => s + v.totals.statGold, 0);
  const passive = bv.items.reduce((s, v) => s + v.totals.passiveGold, 0);
  const counted = GRADES[ctx.grade];
  const parGold = bv.items.reduce((s, v) => s + (v.notOwnable ? 0 : v.cost * (parOf(table, view.itemById.get(v.itemId)?.cls) ?? 1)), 0);
  const par = bv.totals.cost > 0 ? parGold / bv.totals.cost : null;
  const assumptions = bv.items.flatMap((v, slot) => {
    const model = view.modelById.get(v.itemId);
    const used = new Set(v.effects.flatMap((e) => e.tunablesUsed));
    return Object.entries(model?.tunables ?? {}).filter(([k]) => used.has(k)).map(([k, t]) => ({ slot, v, key: k, t, value: ctx.tunables[v.itemId]?.[k] ?? t.default }));
  });
  return (
    <>
      <table className="ledger btable">
        <thead><tr><th scope="col">Item</th><th scope="col" className="r col-cost">Cost</th><th scope="col" className="r col-stats">Stats</th><th scope="col" className="r col-passive">Passive</th><th scope="col" className="r col-value">Value{champName ? <span className="hide-mobile"> for {champName}</span> : ''}</th><th scope="col" className="col-eff" title="Value ÷ cost, and the distance to the class median in points; the tick is the class median"><span className="hide-mobile">Efficiency</span><span className="show-mobile">Eff.</span></th></tr></thead>
        <tbody>
          {bv.items.map((v, i) => <BuildRow key={`${v.itemId}-${i}`} v={v} overCap={caps.bySlot[i] ?? []} capGold={caps.fromEngine} roleLoss={roleLoss[i] ?? 0} par={parOf(table, view.itemById.get(v.itemId)?.cls)} est={v.effects.some((e) => e.grade === 'C' && counted.includes('C') && e.gold !== 0)} onOpen={open} />)}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td className="r col-cost"><Gold value={bv.totals.cost} className="cost" /></td>
            <td className="r col-stats"><Gold value={stat} /></td>
            <td className="r col-passive"><Gold value={passive} signed className={passive < -0.5 ? 'tone-under' : undefined} /></td>
            <td className="r"><Gold value={bv.totals.totalGold} /></td>
            <td className="col-eff"><span className="effcell"><span className={cx('num effcell__pct', `tone-${toneVs(bv.totals.efficiency, par)}`)}>{fmtEff(bv.totals.efficiency)}</span>{par != null && bv.totals.efficiency != null && <span className={cx('num effcell__delta', `tone-${toneVs(bv.totals.efficiency, par)}`)}>{fmtSigned(ptsVs(bv.totals.efficiency, par))}</span>}<BulletBar stat={stat} total={bv.totals.totalGold} cost={bv.totals.cost} par={par} parLabel={par != null ? `Tick: par for these items ${fmtPct(par)}` : undefined} /></span></td>
          </tr>
        </tfoot>
      </table>
      <div className="help-line"><Help title="About these values" label="About these values" testid="peritem-help" align="left"><p>Values are for each item <em>inside this build</em>: crit past 100%, repeated unique passives and stat amplifiers are applied to the whole build. <strong>±n</strong> is the distance to the median of the item’s class for its typical buyers (the tick). Click a row for the derivation.</p></Help></div>

      <p className="next-cta"><button type="button" className="btn btn--primary" onClick={onNext} data-testid="see-next">See best next item →</button></p>

      <div className="x-only">
      <RunesSection bv={bv} />

      <SectionLabel aside={assumptions.length ? `${assumptions.length}` : undefined}>Assumptions in play</SectionLabel>
      {assumptions.length === 0 ? <p className="muted">Nothing adjustable — these items are valued by arithmetic alone.</p> : (
        <ul className="assumptions">
          {assumptions.map((a) => {
            const changed = a.value !== a.t.default;
            return (
              <li key={`${a.slot}-${a.key}`}>
                <span className="assumptions__item">{a.v.name}</span>
                <span className="assumptions__what">{a.t.label}</span>
                <span className={cx('num assumptions__value', changed && 'is-changed')}>{fmtNum(a.value, 2)}{a.t.unit && a.t.unit.length <= 3 ? a.t.unit : ''}{changed && <small> (default {fmtNum(a.t.default, 2)})</small>}</span>
                <button type="button" className="link" onClick={() => open(a.v.itemId)}>edit</button>
              </li>
            );
          })}
        </ul>
      )}
      </div>
    </>
  );
}

function BuildRow({ v, par, est, roleLoss, overCap, capGold, onOpen }: { v: ItemValuation; par: number | null; est: boolean; roleLoss: number; overCap: SlotCap[]; capGold: boolean; onOpen: (id: number) => void }) {
  const { view } = useApp();
  const item = view.itemById.get(v.itemId);
  const eff = v.notOwnable ? null : v.totals.efficiency;
  const tone = toneVs(eff, par);
  // the engine's own reasons, each once: "Grievous Wounds does not stack: it is already provided by …"
  const suppressed = [...new Set(v.effects.filter((e) => e.suppressedBy).map((e) => e.suppressedBy!))];
  // Only cap-style notes belong on the row; the full stat notes live in the per-stat tab and the item drawer.
  const notes = [...v.stats.filter((s) => s.note && WARN_NOTE.test(s.note)).map((s) => s.note!), ...(item && !item.rankable ? ['free upgrade — the cost is the price of the item it came from'] : [])];
  // shown only where the playstyle weighting actually costs this item something
  const role = v.role && roleLoss > 0
    ? `−${fmtGold(roleLoss)} g: ${v.role.defenseWeight < 0.995 ? `survivability counted at ${fmtPct(v.role.defenseWeight)}` : ''}${v.role.defenseWeight < 0.995 && v.role.offenseWeight < 0.995 ? ', ' : ''}${v.role.offenseWeight < 0.995 ? `damage counted at ${fmtPct(v.role.offenseWeight)}` : ''}`
    : null;
  return (
    <tr className={cx('erow', v.notOwnable && 'erow--notowned')} onClick={() => onOpen(v.itemId)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(v.itemId); }} data-item={v.itemId} data-not-ownable={v.notOwnable ? true : undefined}>
      <th scope="row">
        <span className="itemcell">
          {item && <ItemIcon item={item} size={32} />}
          <span className="itemcell__text">
            <span className="itemcell__name">{v.name}</span>
            <span className="itemcell__meta show-mobile num"><span className="cost">{fmtGold(v.cost)}</span> g {v.notOwnable ? 'not counted' : 'spent'}</span>
            {v.notOwnable && <span className="itemcell__meta itemcell__meta--warn" data-testid="row-not-ownable"><span className="tag tag--warn">not ownable</span> {v.notOwnable} — no value, cost not counted</span>}
            {!v.notOwnable && (suppressed.length > 0 || notes.length > 0) && <span className="itemcell__meta itemcell__meta--warn">{[...suppressed, ...notes].join(' · ')}</span>}
            {!v.notOwnable && overCap.map((c) => <span key={c.stat} className="itemcell__meta itemcell__meta--warn" data-testid="row-overcap"><span className="tag tag--warn">over cap</span> {fmtNum(c.wasted, 0)}% {statMeta(c.stat).label.toLowerCase()} over the {c.cap}% cap{capGold ? ': 0 g' : ' — it does nothing'}</span>)}
            {!v.notOwnable && role && <span className="itemcell__meta itemcell__meta--play" data-testid="row-role"><span className="tag tag--play">playstyle</span> {role}</span>}
          </span>
        </span>
      </th>
      <td className="r col-cost"><Gold value={v.cost} className={v.notOwnable ? 'struck' : 'cost'} /></td>
      <td className="r col-stats"><Gold value={v.totals.statGold} /></td>
      <td className="r col-passive">{v.effects.some((e) => e.type !== 'ignored') ? <><Gold value={v.totals.passiveGold} signed className={v.totals.passiveGold < -0.5 ? 'tone-under' : undefined} />{est && <Est />}</> : <span className="dim">—</span>}</td>
      <td className="r" data-testid="row-value"><Gold value={v.totals.totalGold} /></td>
      <td className="col-eff">
        {v.notOwnable ? <span className="dim small">not counted</span> : (
          <span className="effcell">
            <span className={cx('num effcell__pct', `tone-${tone}`)}>{fmtEff(eff)}</span>
            {eff != null && par != null && <span className={cx('num effcell__delta', `tone-${tone}`)}>{fmtSigned(ptsVs(eff, par))}</span>}
            {v.cost > 0 && <BulletBar stat={v.totals.statGold} total={v.totals.totalGold} cost={v.cost} par={par} />}
          </span>
        )}
      </td>
    </tr>
  );
}

// ───────────────────────── tab: per stat ─────────────────────────

const SHEET_LABEL: Record<string, string> = {
  attackSpeed: 'Attacks per second', moveSpeed: 'Move speed', bonusAttackDamage: 'Bonus attack damage', critDamageMultiplier: 'Crit damage multiplier',
  healthRegenPerSecond: 'Health regen / s', manaRegenPerSecond: 'Mana regen / s', magicPenPercent: 'Magic penetration %', magicPenFlat: 'Magic penetration (flat)',
};
const SHEET_DIGITS: Record<string, 0 | 1 | 2> = { attackSpeed: 2, critDamageMultiplier: 2, healthRegenPerSecond: 1, manaRegenPerSecond: 1 };

export function statSummary(bv: BuildValuation): string {
  const over = bv.statBreakdown.filter((l) => l.genericGold > 0 && toneOf(l.fit) === 'over').length;
  const under = bv.statBreakdown.filter((l) => l.genericGold > 0 && toneOf(l.fit) === 'under').length;
  return bv.statBreakdown.length ? `${over} over, ${under} under par` : 'No stats yet';
}

function CapBar({ c }: { c: { total: number; cap: number; wasted: number } }) {
  return (
    <span className="capbar" role="img" aria-label={`${fmtNum(c.total, 0)}%, of which ${fmtNum(c.cap, 0)}% counts and ${fmtNum(c.wasted, 0)}% is over the cap`} data-testid="capbar">
      <span className="capbar__track"><span className="capbar__ok" style={{ width: `${(c.cap / c.total) * 100}%` }} /><span className="capbar__over" style={{ left: `${(c.cap / c.total) * 100}%`, width: `${(c.wasted / c.total) * 100}%` }} /></span>
      <span className="capbar__text num">{fmtNum(c.total, 0)}% → {fmtNum(c.cap, 0)}% effective, {fmtNum(c.wasted, 0)}% wasted</span>
    </span>
  );
}

export function PerStat({ bv, champName, level, caps }: { bv: BuildValuation; champName?: string; level: number; caps: BuildCaps }) {
  const lines = useMemo(() => [...bv.statBreakdown].sort((a, b) => Math.abs(b.gold - b.genericGold) - Math.abs(a.gold - a.genericGold) || b.genericGold - a.genericGold), [bv]);
  if (lines.length === 0) return <EmptyState title="No stats yet">Add items to see which stats this build buys and what they are worth.</EmptyState>;
  const wasted = lines.filter((l) => l.gold < l.genericGold - 0.5);
  const wastedGold = wasted.reduce((s, l) => s + (l.genericGold - l.gold), 0);
  const best = lines.reduce((b, l) => (l.gold - l.genericGold > b.gold - b.genericGold ? l : b), lines[0]);
  const sheet = Object.entries(bv.stats).filter(([k, v]) => typeof v === 'number' && v !== 0 && k !== 'level');
  return (
    <>
      {!champName && <p className="callout">Without a champion every stat is worth exactly its wiki price. <button type="button" className="link" onClick={openChampionPicker}>Pick a champion</button> to see which stats it over- or under-uses.</p>}
      <table className="ledger stable" data-testid="stat-table">
        <thead>
          <tr>
            <th scope="col">Stat</th><th scope="col" className="r">In build</th><th scope="col" className="r col-gpp">Gold / pt</th><th scope="col" className="r col-generic">Generic value</th>
            <th scope="col" className="r">Weight{champName && <span className="hide-mobile"> for {champName}</span>}</th><th scope="col" className="r"><span className="hide-mobile">Adjusted value</span><span className="show-mobile">Value</span></th><th scope="col" className="col-div"><span className="div-head" title="Left of the line: worth less for this champion. Right: worth more."><span>◂ less</span><span>more ▸</span></span></th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const priced = l.genericGold > 0;
            const tone = priced ? toneOf(l.fit) : 'par';
            return (
              <tr key={l.stat} className={cx(tone === 'par' && 'is-par')} data-stat={l.stat}>
                <th scope="row">
                  <StatTag stat={l.stat} /> {statMeta(l.stat).label}
                  {(() => { const c = caps.caps.find((x) => x.stat === l.stat); return c ? <CapBar c={c} /> : null; })()}
                  {l.note && <small className={cx('row-note', WARN_NOTE.test(l.note) && priced && 'row-note--warn')}>{PLAYSTYLE_NOTE.test(l.note) ? <span className="tag tag--play">playstyle</span> : ESTIMATE_NOTE.test(l.note) && <Est title="Rests on an assumption — the note says which" />} {l.note.replace(PLAYSTYLE_NOTE, '').replace(/^[:\s]+/, '')}</small>}
                </th>
                <td className="r num">{fmtStatAmount(l.stat, l.amount)}</td>
                <td className="r num dim col-gpp">{fmtNum(l.goldPerPoint, 2)}</td>
                <td className="r col-generic"><Gold value={l.genericGold} /></td>
                <td className={cx('r num', `tone-${tone}`)} data-testid="stat-weight">{priced ? <>{fmtFit(l.fit)} <span className="weight-word">{toneArrow(tone)} {toneWord(tone)}</span></> : <span className="dim">—</span>}</td>
                <td className="r">{priced ? <Gold value={l.gold} /> : <span className="dim">—</span>}</td>
                <td className="col-div">{priced ? <DivergingBar fit={l.fit} /> : null}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {champName && <div className="help-line"><Help title="About the weights" label="About the weights" testid="perstat-help" align="left"><p>Weights are the build’s average per stat. On a single item the same stat can weigh less (or more) than here, because each item carries its own playstyle weighting — the per-item tab and the item pages show that item’s own figure.</p></Help></div>}
      {champName && (
        <p className="stat-verdict">
          {wastedGold > 1
            ? <><strong className="tone-under">Wasted on {champName}: <span className="num">{fmtGold(wastedGold)} g</span></strong> ({wasted.slice(0, 3).map((l) => statMeta(l.stat).label.toLowerCase()).join(', ')})</>
            : <strong>{champName} uses every stat in this build at par or better.</strong>}
          {best.gold - best.genericGold > 25 && <> · <strong className="tone-over">Most valuable: {statMeta(best.stat).label.toLowerCase()} <span className="num">({fmtSigned(best.gold - best.genericGold)} g)</span></strong></>}
        </p>
      )}
      {sheet.length > 0 && (
        <>
          <SectionLabel aside={champName ? `${champName} at level ${level}, base stats + items` : 'items only'}>Stat sheet</SectionLabel>
          <dl className="sheetgrid">
            {sheet.map(([k, v]) => {
              const c = caps.caps.find((x) => x.stat === k);
              return <div key={k} data-sheet={k}><dt>{SHEET_LABEL[k] ?? statMeta(k).label}</dt><dd className="num">{c ? <span className="capnote" data-testid="sheet-capped">{fmtNum(c.total, 0)}% → {fmtNum(c.cap, 0)}% <small>{fmtNum(c.wasted, 0)}% wasted</small></span> : <>{fmtNum(v, SHEET_DIGITS[k] ?? 0)}{STAT[k as keyof typeof STAT]?.unit ?? ''}</>}</dd></div>;
            })}
          </dl>
        </>
      )}
    </>
  );
}

// ───────────────────────── tab: best next item / best swap ─────────────────────────

const POOLS = { finished: ['legendary', 'boots'], all: ['legendary', 'boots', 'epic', 'basic', 'starter'] };

/** One suggestion, taken apart: the candidate's own line in the new build + everything else the change does. */
function Parts({ r, rest }: { r: { goldGained: number; valuation: ItemValuation }; rest: string }) {
  const own = r.valuation.totals.totalGold;
  const other = r.goldGained - own;
  return (
    <span className={cx('parts__rest num', other < -0.5 ? 'tone-under' : other > 0.5 ? 'tone-over' : 'dim')} data-testid="row-rest" data-rest={Math.round(other)}>
      {Math.abs(other) < 0.5 ? '±0 g' : `${fmtSigned(other)} g`}<span className="parts__why">: {rest}</span>
    </span>
  );
}

const statTotals = (ids: number[], view: { itemById: Map<number, UiItem> }) => {
  const t: Partial<Record<StatKey, number>> = {};
  for (const id of ids) for (const [k, v] of view.itemById.get(id)?.stats ?? []) t[k] = (t[k] ?? 0) + v;
  return t;
};
const capText = (list: SlotCap[]) => list.map((c) => `${fmtNum(c.wasted, 0)}% ${statMeta(c.stat).label.toLowerCase()} over the cap`).join(', ');

export function NextItem({ ids, bv }: { ids: number[]; bv: BuildValuation }) {
  const { view, engine } = useApp();
  const ctx = useCtx();
  const build = useBuild();
  const { params, set } = useQuery();
  const [pool, setPool] = useState<'finished' | 'all'>('finished');
  const [limit, setLimit] = useState(10);
  // default: value per gold, which does not favour an item for merely being expensive
  const sortBy = params.get('by') === 'gold' ? 'goldGained' : 'goldPerGold';
  const key = ids.join(',');
  const ranked = useMemo(() => {
    try { return engine.rankNextItems(ids, ctx.evalCtx, { limit: 40, classes: POOLS[pool], sortBy }); } catch { return []; }
  }, [engine, key, ctx.evalCtx, pool, sortBy]); // eslint-disable-line react-hooks/exhaustive-deps

  if (ranked.length === 0) return <EmptyState title="Nothing left to suggest">Every item in this pool is already in the build.</EmptyState>;
  const who = ctx.kit ? ctx.kit.name : 'a typical buyer';
  const n = ids.length;
  const stage = ranked[0]?.stage;
  return (
    <>
      <div className="next-head">
        <div className="next-head__text">
          <p className="muted x-only" data-testid="next-note"><strong>Own value</strong> is what the item itself is worth to {who} inside the new build. <strong>On your other items</strong> is what buying it does to the {n === 1 ? 'item' : `${n} items`} you already own{n ? ' — attack speed, crit and attack damage multiply what is there, a repeated effect overlaps' : ''}. The two add up to <strong>gold added</strong>. The model’s arithmetic, not a recommendation: it knows nothing about matchups, power spikes or what the enemy builds.</p>
          <div className="simple-only help-line"><Help title="What these numbers mean" label="What these numbers mean" testid="next-note-help" align="left"><p><strong>Own value</strong> is what the item itself is worth to {who} inside the new build. <strong>On your other items</strong> is what buying it does to the {n === 1 ? 'item' : `${n} items`} you already own{n ? ' — attack speed, crit and attack damage multiply what is there, a repeated effect overlaps' : ''}. The two add up to <strong>gold added</strong>. The model’s arithmetic, not a recommendation: it knows nothing about matchups, power spikes or what the enemy builds.</p></Help></div>
          <p className="muted small x-only" data-testid="next-sorted">Sorted by <strong>{sortBy === 'goldPerGold' ? 'gold added per gold spent' : 'gold added'}</strong> (own value and the effect on your other items together){stage && stage.scenarioId !== bv.stage?.scenarioId ? <>; both sides are judged at <strong>{stage.label}</strong>, the stage nearest the build’s cost after the purchase</> : null}.</p>
        </div>
        <span className="next-head__controls">
          <Segmented size="sm" label="Sort by" value={sortBy} onChange={(v) => set({ by: v === 'goldGained' ? 'gold' : null })} options={[{ value: 'goldPerGold', label: 'Best value per gold', title: 'Gold added ÷ the item’s cost' }, { value: 'goldGained', label: 'Most value', title: 'Gold added, whatever the item costs' }]} />
          <Segmented size="sm" label="Item pool" value={pool} onChange={setPool} options={[{ value: 'finished', label: 'Finished items' }, { value: 'all', label: 'All items' }]} />
        </span>
      </div>
      <table className="ledger ntable" data-testid="next-table" data-sort={sortBy}>
        <thead><tr>
          <th scope="col" className="col-rank">#</th><th scope="col">Item</th><th scope="col" className="r col-cost">Cost</th>
          <th scope="col" className="r col-own" title="The item’s own line inside the new build, and that value ÷ its cost">Own value</th>
          <th scope="col" className={cx('r col-total', sortBy === 'goldGained' && 'is-sorted')} title="Own value + what it does to the items you already own">Gold added{sortBy === 'goldGained' && <span className="th-caret" aria-hidden> ▼</span>}</th>
          <th scope="col" className={cx('r col-pergold', sortBy === 'goldPerGold' && 'is-sorted')} title="Gold added ÷ the item’s cost">Per gold{sortBy === 'goldPerGold' && <span className="th-caret" aria-hidden> ▼</span>}</th>
          <th scope="col" className="col-add"><span className="sr-only">Add</span></th>
        </tr></thead>
        <tbody>
          {ranked.slice(0, limit).map((r, i) => {
            const item = view.itemById.get(r.itemId);
            if (!item) return null;
            const own = r.valuation.totals.totalGold;
            const ownEff = item.cost > 0 ? own / item.cost : null;
            const oc = candidateOverCap(r.valuation.stats, statTotals(ids, view));
            return (
              <tr key={r.itemId} className="erow" onClick={(e) => { if (!(e.target as HTMLElement).closest('button')) set({ item: r.itemId }, { push: true }); }} data-item={r.itemId} data-testid="next-row">
                <td className="col-rank num dim">{i + 1}</td>
                <th scope="row"><span className="itemcell"><ItemIcon item={item} size={32} /><span className="itemcell__text"><span className="itemcell__name">{item.name}</span><span className="itemcell__meta itemcell__meta--parts"><span className="show-mobile parts__line num"><span className="cost">{fmtGold(item.cost)}</span> g · own {fmtGold(own)} g ({fmtEff(ownEff)})</span>{oc.length > 0 && <span className="parts__line parts__cap capnote" data-testid="next-overcap">{capText(oc)}</span>}<Parts r={r} rest={!n ? 'nothing else owned yet' : r.goldGained - own < -0.5 ? `overlaps with your other ${n === 1 ? 'item' : `${n} items`}` : `makes your other ${n === 1 ? 'item' : `${n} items`} worth more`} /><span className="show-mobile parts__line num">= {fmtSigned(r.goldGained)} g added</span></span></span></span></th>
                <td className="r col-cost"><Gold value={item.cost} className="cost" /></td>
                <td className="r col-own"><span className="own" data-testid="row-own" data-own={Math.round(own)}><Gold value={own} /><small className={cx('num', `tone-${toneVs(ownEff, 1)}`)}>{fmtEff(ownEff)}</small></span></td>
                <td className="r col-total" data-testid="next-gold" data-total={Math.round(r.goldGained)}><Gold value={r.goldGained} signed /></td>
                <td className={cx('r num col-pergold', `tone-${toneVs(r.goldPerGold, 1)}`)} data-testid="next-per-gold">{fmtPct(r.goldPerGold)}</td>
                <td className="col-add"><button type="button" className="btn btn--sm" onClick={() => { build.add(r.itemId); showToast(`Added ${item.name}`, { label: 'Undo', run: () => { build.undo(); } }); }} aria-label={`Add ${item.name} to slot ${ids.length + 1}`} data-testid="next-add">+ Add</button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {ranked.length > limit && limit < 40 && <button type="button" className="btn btn--ghost x-only" onClick={() => setLimit((l) => l + 10)}>Show 10 more</button>}
    </>
  );
}

interface Swap { slot: number; out: UiItem; into: UiItem; r: { goldGained: number; goldPerGold: number; valuation: ItemValuation } }

/** For a full build: which single item to replace with what, ranked by the gold the swap adds (engine.rankSwaps). */
export function BestSwap({ ids, bv }: { ids: number[]; bv: BuildValuation }) {
  const { view, engine } = useApp();
  const ctx = useCtx();
  const build = useBuild();
  const [pool, setPool] = useState<'finished' | 'all'>('finished');
  const [mode, setMode] = useState<'slot' | 'overall'>('slot');
  const [limit, setLimit] = useState(8);
  const key = ids.join(',');
  // Time-sliced: one slot's candidates per task (each is a full re-valuation of every candidate), so the page never
  // blocks for the whole table; the previous table stays on screen until the new one is complete.
  type SwapSets = { slot: Swap[]; overall: Swap[] };
  const [swapState, setSwapState] = useState<SwapSets | null>(null);
  useEffect(() => {
    let cancelled = false;
    const out: Swap[] = [];
    let slot = 0;
    const step = () => {
      if (cancelled) return;
      try {
        const removed = view.itemById.get(ids[slot]);
        if (removed && !bv.items[slot]?.notOwnable) {
          for (const r of engine.rankSwaps(ids, slot, ctx.evalCtx, { limit: 999, classes: POOLS[pool] })) {
            const into = view.itemById.get(r.itemId);
            if (!into || into.id === removed.id || r.valuation.notOwnable) continue;
            out.push({ slot, out: removed, into, r });
          }
        }
      } catch { /* no suggestions for this slot rather than a broken tab */ }
      slot++;
      if (slot < ids.length) { setTimeout(step, 0); return; }
      out.sort((a, b) => b.r.goldGained - a.r.goldGained);
      // "Per item": the best replacement for each slot. "Overall": the best slot for each replacement item.
      const perSlot = new Map<number, Swap>(); const perItem = new Map<number, Swap>();
      for (const sw of out) { if (!perSlot.has(sw.slot)) perSlot.set(sw.slot, sw); if (!perItem.has(sw.into.id)) perItem.set(sw.into.id, sw); }
      setSwapState({ slot: [...perSlot.values()], overall: [...perItem.values()] });
    };
    const t = setTimeout(step, 0);
    return () => { cancelled = true; clearTimeout(t); };
  }, [engine, view, key, ctx.evalCtx, pool, bv]); // eslint-disable-line react-hooks/exhaustive-deps
  const swaps: SwapSets = swapState ?? { slot: [], overall: [] };

  const good = swaps[mode].filter((s) => s.r.goldGained > 0.5);
  const keep = mode === 'slot' ? swaps.slot.filter((s) => s.r.goldGained <= 0.5) : [];
  const who = ctx.kit ? ctx.kit.name : 'a typical buyer';
  return (
    <>
      <div className="next-head">
        <div className="next-head__text">
          <p className="muted x-only" data-testid="swap-note">The build is full. Each line replaces <em>one</em> item. <strong>Own value</strong> is what the new item itself is worth to {who} in the changed build; <strong>the rest</strong> is everything else the swap does — giving up the old item, and what the change does to the five you keep. The two add up to <strong>gold gained</strong>. The model’s arithmetic, not a recommendation.</p>
          <div className="simple-only help-line"><Help title="What these numbers mean" label="What these numbers mean" testid="swap-note-help" align="left"><p>The build is full. Each line replaces <em>one</em> item. <strong>Own value</strong> is what the new item itself is worth to {who} in the changed build; <strong>the rest</strong> is everything else the swap does — giving up the old item, and what the change does to the five you keep. The two add up to <strong>gold gained</strong>. The model’s arithmetic, not a recommendation.</p></Help></div>
          <p className="muted small">Sorted by <strong>gold gained</strong>; both builds are judged at the same stage. Free upgrades and transformations are never suggested.</p>
        </div>
        <span className="next-head__controls">
          <Segmented size="sm" label="Ranking" value={mode} onChange={setMode} options={[{ value: 'slot', label: 'Best per item', title: 'The best replacement for each of your six items' }, { value: 'overall', label: 'Top swaps', title: 'The swaps that add the most value, whichever item they replace' }]} />
          <Segmented size="sm" label="Item pool" value={pool} onChange={setPool} options={[{ value: 'finished', label: 'Finished items' }, { value: 'all', label: 'All items' }]} />
        </span>
      </div>
      {swapState === null ? (
        <div className="swap-loading" aria-busy="true" aria-label="Valuing every swap">{Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton-row"><Skeleton w={28} h={28} /><Skeleton w="30%" /><Skeleton w={80} /><Skeleton w={80} /></div>)}</div>
      ) : good.length === 0 ? (
        <EmptyState title="No single swap adds value">Every replacement in this pool would lower the build’s gold value{ctx.kit ? ` for ${ctx.kit.name}` : ''} in this scenario.</EmptyState>
      ) : (
        <table className="ledger ntable swaptable" data-testid="swap-table">
          <thead><tr>
            <th scope="col" className="col-rank">#</th><th scope="col" className="col-out">Replace</th><th scope="col">With</th>
            <th scope="col" className="r col-own" title="The new item’s own line inside the changed build, and that value ÷ its cost">Own value</th>
            <th scope="col" className="r col-total is-sorted" title="Own value + everything else the swap does">Gold gained<span className="th-caret" aria-hidden> ▼</span></th>
            <th scope="col" className="r col-cost">Cost change</th>
            <th scope="col" className="col-add"><span className="sr-only">Swap</span></th>
          </tr></thead>
          <tbody>
            {good.slice(0, limit).map((s, i) => {
              const own = s.r.valuation.totals.totalGold;
              const ownEff = s.into.cost > 0 ? own / s.into.cost : null;
              const oc = candidateOverCap(s.r.valuation.stats, statTotals(ids.filter((_, k) => k !== s.slot), view));
              const costDiff = s.into.cost - s.out.cost;
              return (
                <tr key={`${s.slot}-${s.into.id}`} data-testid="swap-row">
                  <td className="col-rank num dim">{i + 1}</td>
                  <th scope="row"><span className="itemcell"><ItemIcon item={s.out} size={32} /><span className="itemcell__text"><span className="itemcell__name itemcell__name--out">{s.out.name}</span><span className="itemcell__meta">slot {s.slot + 1}</span></span></span></th>
                  <td><span className="itemcell"><span className="swap-arrow" aria-hidden>→</span><ItemIcon item={s.into} size={32} /><span className="itemcell__text"><span className="itemcell__name">{s.into.name}</span><span className="itemcell__meta itemcell__meta--parts"><span className="show-mobile parts__line">replaces {s.out.name} · own {fmtGold(own)} g</span>{oc.length > 0 && <span className="parts__line parts__cap capnote" data-testid="swap-overcap">{capText(oc)}</span>}<Parts r={s.r} rest={`giving up ${s.out.name}, and what the change does to the five you keep`} /><span className="show-mobile parts__line num">= {fmtSigned(s.r.goldGained)} g gained</span></span></span></span></td>
                  <td className="r col-own"><span className="own" data-testid="row-own" data-own={Math.round(own)}><Gold value={own} /><small className={cx('num', `tone-${toneVs(ownEff, 1)}`)}>{fmtEff(ownEff)}</small></span></td>
                  <td className="r col-total" data-testid="swap-gold" data-total={Math.round(s.r.goldGained)}><Gold value={s.r.goldGained} signed className="tone-over" /></td>
                  <td className="r col-cost"><Gold value={costDiff} signed className={costDiff > 0 ? 'cost' : undefined} /></td>
                  <td className="col-add"><button type="button" className="btn btn--sm" onClick={() => { build.place(s.slot, s.into.id); showToast(`Swapped ${s.out.name} for ${s.into.name}`, { label: 'Undo', run: () => { build.undo(); } }); }} aria-label={`Replace ${s.out.name} with ${s.into.name}`} data-testid="swap-do">Swap</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {good.length > limit && limit < 40 && <button type="button" className="btn btn--ghost" onClick={() => setLimit((l) => l + 8)}>Show 8 more</button>}
      {keep.length > 0 && good.length > 0 && <p className="muted small" data-testid="swap-keep">Keep {keep.map((s) => s.out.name).join(', ')}: no replacement in this pool adds value.</p>}
    </>
  );
}
