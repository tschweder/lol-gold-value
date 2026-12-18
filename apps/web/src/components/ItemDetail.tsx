import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Effect, EffectValuation, ItemValuation, Tunable } from '@/engine';
import { useApp, useCtx } from '@/state/app';
import { carriedSearch, GRADES, useQuery, type Patch } from '@/state/url';
import { useBuild } from '@/state/build';
import { useTable } from '@/state/table';
import { showToast } from '@/state/toast';
import { Help } from './Popover';
import { ChampIcon, EmptyState, Est, Gold, GradeBadge, ItemIcon, SectionLabel, StatTag, useIsMobile } from './ui';
import { ValueBar } from './bars';
import { cx, fmtEff, fmtFit, fmtGold, fmtNum, fmtPct, fmtSigned, prettyPassive, ptsVs, toneArrow, toneOf, toneVs } from '@/lib/format';
import { classLabel, classNoun, fmtStatAmount, statMeta } from '@/lib/stats';

const WARN_NOTE = /over the|past 100|wasted|worth nothing|capped at/i;
const ESTIMATE_NOTE = /floor|assum|estimate|judg/i;
const PLAYSTYLE_NOTE = /^playstyle/i;

export function ItemDetail({ itemId, variant, onClose }: { itemId: number; variant: 'drawer' | 'page'; onClose?: () => void }) {
  const { view, engine } = useApp();
  const ctx = useCtx();
  const { params, set } = useQuery();
  const build = useBuild();
  const table = useTable();
  const item = view.itemById.get(itemId);
  const model = view.modelById.get(itemId);
  const mobile = useIsMobile();

  // Slider drags re-value this item immediately from local state; the URL (and with it
  // every other view) follows a beat later so dragging stays smooth.
  const [draft, setDraft] = useState<Record<string, number>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<Patch>({});
  useEffect(() => () => { clearTimeout(timer.current); if (Object.keys(pending.current).length) set(pending.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const urlTun = ctx.tunables[itemId];
  const tunValue = (key: string, t: Tunable) => draft[key] ?? urlTun?.[key] ?? t.default;
  const setTunable = (key: string, t: Tunable, value: number) => {
    setDraft((d) => ({ ...d, [key]: value }));
    pending.current[`t.${itemId}.${key}`] = value === t.default ? null : value;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { set(pending.current); pending.current = {}; }, 140);
  };
  const resetTunables = (keys: string[]) => {
    setDraft((d) => { const n = { ...d }; for (const k of keys) delete n[k]; return n; });
    const patch: Patch = {};
    for (const k of keys) { patch[`t.${itemId}.${k}`] = null; delete pending.current[`t.${itemId}.${k}`]; }
    set(patch);
  };

  const evalCtx = useMemo(() => {
    if (!Object.keys(draft).length) return ctx.evalCtx;
    return { ...ctx.evalCtx, tunables: { ...ctx.tunables, [itemId]: { ...urlTun, ...draft } } };
  }, [ctx.evalCtx, ctx.tunables, draft, itemId, urlTun]);

  const v = useMemo<ItemValuation | null>(() => {
    if (!item) return null;
    try { return engine.valueItem(itemId, evalCtx); } catch { return null; }
  }, [engine, item, itemId, evalCtx]);

  // What the playstyle weighting takes off this item for the champion: the same valuation with role weighting off.
  const roleLoss = useMemo(() => {
    if (!item || !v || !v.role || !ctx.kit || ctx.playstyle?.neutral) return null;
    try {
      const neutral = engine.valueItem(itemId, { ...evalCtx, offenseShare: 'neutral' }).totals.totalGold;
      const loss = neutral - v.totals.totalGold;
      return loss > Math.max(10, neutral * 0.01) ? { neutral, loss } : null;
    } catch { return null; }
  }, [engine, item, itemId, v, evalCtx, ctx.kit, ctx.playstyle?.neutral]);

  const inBuildIdx = build.ids.indexOf(itemId);
  // The build is valued the way the build page values it: at the stage the engine matches to its cost,
  // unless the user fixed a stage (an explicit phase in `scn`).
  const stageFixed = view.phases.some((p) => p.id === (params.get('scn') ?? '').split('-')[0]);
  const inBuildAll = useMemo(() => {
    if (inBuildIdx < 0 || !v) return null;
    try { return engine.valueBuild(build.ids, stageFixed ? evalCtx : { ...evalCtx, matchStageToBuild: true }); } catch { return null; }
  }, [engine, build.ids, inBuildIdx, evalCtx, v, stageFixed]);
  const inBuild = inBuildAll?.items[inBuildIdx] ?? null;
  const inBuildStage = inBuildAll?.stage && inBuildAll.stage.scenarioId !== ctx.scenario.id ? inBuildAll.stage.label : null;

  // The champion story: what this same item is worth to every champion in this scenario.
  // (173 valuations: deferred, so a slider drag re-values the item itself first and this list a frame later.)
  const listCtx = useDeferredValue(evalCtx);
  const byChampion = useMemo(() => {
    if (!item) return [];
    const { offenseShare: _own, ...shared } = listCtx; // each champion at its own default playstyle, unless weighting is off
    const base = listCtx.offenseShare === 'neutral' ? listCtx : shared;
    const out: { id: string; gold: number }[] = [];
    for (const k of view.kits) {
      try { out.push({ id: k.id, gold: engine.valueItem(itemId, { ...base, championId: k.id }).totals.totalGold }); } catch { /* a champion the engine cannot value is simply left out */ }
    }
    return out.sort((a, b) => b.gold - a.gold);
  }, [engine, view, item, itemId, listCtx]);

  if (!item || !v) {
    return (
      <div className={cx('detail', `detail--${variant}`)}>
        <EmptyState title="Item not found" action={<Link className="btn" to={{ pathname: '/items', search: carriedSearch(params) }}>Back to all items</Link>}>
          There is no Summoner’s Rift item with id {itemId} in patch {view.patch}.
        </EmptyState>
      </div>
    );
  }

  const champ = ctx.kit;
  const t = v.totals;
  const genericStat = v.stats.reduce((s, l) => s + l.genericGold, 0);
  const counted = GRADES[ctx.grade];
  const estGold = counted.includes('C') ? t.passiveGoldByGrade.C : 0;
  const eff = t.efficiency;
  const par = item.rankable ? table.par[item.cls]?.generic ?? null : null;
  const tone = toneVs(eff, par);
  const passives = groupByPassive(v.effects);
  const tunables = model?.tunables ?? {};
  const changedKeys = Object.keys(tunables).filter((k) => tunValue(k, tunables[k]) !== tunables[k].default);
  const search = carriedSearch(params);
  const modelEffect = (ref: string, id: string): Effect | undefined => model?.passives.find((p) => p.ref === ref)?.effects.find((e) => e.id === id);
  const rank = champ ? byChampion.findIndex((c) => c.id === champ.id) : -1;

  const addToBuild = () => {
    if (build.isFull) { showToast('The build already has six items — remove one first.'); return; }
    build.add(item.id);
    showToast(`Added ${item.name} to the build (${build.ids.length + 1}/6)`, { label: 'Undo', run: () => { build.undo(); } });
  };
  const copyLink = async () => {
    const url = `${location.origin}/items/${item.id}${search}`;
    try { await navigator.clipboard.writeText(url); showToast('Link copied — it reproduces this exact valuation'); }
    catch { showToast('Could not copy. The address bar always holds the shareable link.'); }
  };
  const champChip = (c: { id: string; gold: number }) => {
    const kit = view.kitById.get(c.id);
    if (!kit) return null;
    return (
      <button key={c.id} type="button" className={cx('champ-val', champ?.id === c.id && 'is-current')} onClick={() => set({ champ: c.id })} title={`Value ${item.name} for ${kit.name}`} data-champ={c.id}>
        <ChampIcon kit={kit} size={24} /><span className="champ-val__name">{kit.name}</span><span className="num">{fmtGold(c.gold)}</span>
      </button>
    );
  };

  return (
    <article className={cx('detail', `detail--${variant}`)} data-testid="item-detail">
      <header className="detail__head">
        <ItemIcon item={item} size={variant === 'page' ? 72 : 56} className="detail__icon" />
        <div className="detail__title">
          {variant === 'page' ? <h1>{item.name}</h1> : <h2 id="drawer-title">{item.name}</h2>}
          <p className="detail__meta">
            <span>{classLabel(item.cls)}</span>
            {!item.rankable && <span className="tag">not ranked</span>}
            {item.stats.map(([s]) => <StatTag key={s} stat={s} />)}
          </p>
          {item.plaintext && <p className="detail__plain">{item.plaintext}</p>}
        </div>
        {onClose && <button type="button" className="btn btn--ghost btn--icon detail__close" onClick={onClose} aria-label="Close item detail">×</button>}
      </header>

      {item.costNote && <p className="callout callout--warn" data-testid="costnote"><strong>Not ranked.</strong> {item.costNote}</p>}

      <div className="detail__figures" aria-live="polite">
        <div className="fig"><span className="label">Cost</span><Gold value={v.cost} className="fig__value fig__value--gold" /></div>
        <div className="fig">
          <span className="label">{champ ? `Value for ${champ.name}` : 'Value'}</span>
          <span className="fig__value" data-testid="detail-value"><Gold value={t.totalGold} />{estGold !== 0 && <Est />}</span>
        </div>
        <div className="fig">
          <span className="label">Efficiency</span>
          <span className={cx('fig__value num', item.rankable ? `tone-${tone}` : 'fig__value--dim')} data-testid="detail-efficiency">
            {fmtEff(eff)} {par != null && eff != null && <span className="fig__arrow" aria-hidden>{toneArrow(tone)}</span>}
            {par != null && eff != null && <small className="delta" data-testid="detail-vs-par">{fmtSigned(ptsVs(eff, par))} vs median {classLabel(item.cls).toLowerCase()} {fmtPct(par)}</small>}
            {eff == null && <small className="delta">costs nothing</small>}
          </span>
        </div>
        <div className="fig">
          <span className="label" title={champ ? 'The same item for its typical buyers, before champion weighting' : 'Raw stats only — the wiki’s gold efficiency'}>{champ ? 'Generic' : 'Stats only'}</span>
          <span className="fig__value fig__value--dim num">
            {fmtEff(champ ? t.genericEfficiency : t.statEfficiency)}
            {champ && t.efficiency != null && t.genericEfficiency != null && <small className={cx('delta', `tone-${toneOf(1 + (t.efficiency - t.genericEfficiency))}`)}>{fmtSigned(ptsVs(t.efficiency, t.genericEfficiency))} pts for {champ.name}</small>}
            {!champ && <small className="delta">the wiki’s number</small>}
          </span>
        </div>
      </div>
      <ValueBar stat={t.statGold} passive={t.passiveGold} cost={v.cost} parGold={par != null ? par * v.cost : null} parLabel={par != null ? `Median ${classNoun(item.cls)}: ${fmtPct(par)}` : undefined} />
      <p className="legend">
        <span className="legend__key legend__key--stat" /> stats <span className="num">{fmtGold(t.statGold)}</span>
        <span className="legend__key legend__key--passive" /> passives <span className={cx('num', t.passiveGold < -0.5 && 'tone-under')} data-testid="detail-passive-gold">{fmtGold(t.passiveGold)}</span>
        {estGold !== 0 && <span className="legend__est" title="Grade C: judgment calls. Open an effect to read the rationale, move its slider, or use the A+B grade filter to leave them out."><Est /> of which estimates <span className="num">{fmtGold(estGold)}</span></span>}
        <span className="legend__key legend__key--cost" /> cost
        {par != null && <><span className="legend__key legend__key--par" /> class median</>}
        {ctx.grade !== 'all' && <span className="legend__note">grades {ctx.grade === 'ab' ? 'A+B' : 'A'} only</span>}
      </p>

      <div className="detail__actions">
        <button type="button" className="btn btn--primary" onClick={addToBuild} disabled={!item.purchasable} title={item.purchasable ? undefined : 'This item cannot be bought'}>Add to build</button>
        {variant === 'drawer' && <Link className="btn" to={{ pathname: `/items/${item.id}`, search }}>Open full page</Link>}
        <button type="button" className="btn" onClick={copyLink}>Copy link</button>
        {changedKeys.length > 0 && <button type="button" className="btn btn--ghost" onClick={() => resetTunables(Object.keys(tunables))}>Reset assumptions ({changedKeys.length})</button>}
      </div>

      {v.role && roleLoss && champ && (
        <p className="callout callout--play" data-testid="role-note">
          <span className="tag tag--play">playstyle</span>{' '}
          <strong>Playstyle takes <span className="num">{fmtGold(roleLoss.loss)} g</span> off this item for {champ.name}</strong> (<span className="num">{fmtGold(roleLoss.neutral)} g</span> without role weighting):{' '}
          {v.role.defenseWeight < 0.995 && <>its survivability counts at {fmtPct(v.role.defenseWeight)}</>}
          {v.role.defenseWeight < 0.995 && v.role.offenseWeight < 0.995 && ', '}
          {v.role.offenseWeight < 0.995 && <>its damage counts at {fmtPct(v.role.offenseWeight)}</>}.{' '}
          {champ.name}’s job is counted as {fmtPct(v.role.offenseShare)} damage; this item’s typical buyers are {fmtPct(v.role.referenceOffenseShare)} damage, so the side {champ.name} is not built for is scaled down (never up).{' '}
          <button type="button" className="link" onClick={() => set({ play: 'neutral' })}>See it without role weighting</button>
        </p>
      )}
      {champ && ctx.playstyle?.neutral && <p className="callout callout--play" data-testid="role-note-off"><span className="tag tag--play">playstyle</span> Role weighting is off — these are role-agnostic numbers. <button type="button" className="link" onClick={() => set({ play: null })}>Use {champ.name}’s default playstyle</button></p>}

      {inBuild?.notOwnable && (
        <p className="callout callout--warn" data-testid="not-ownable"><strong>Not counted in your current build:</strong> {inBuild.notOwnable}. It adds no value there and its cost is left out of the gold spent.</p>
      )}
      {inBuild && !inBuild.notOwnable && Math.round(inBuild.totals.totalGold) !== Math.round(t.totalGold) && (
        <p className="callout">
          In your current build this item is worth <Gold value={inBuild.totals.totalGold} /> instead of <Gold value={t.totalGold} /> on its own
          {inBuild.effects.some((e) => e.suppressedBy) ? ' — part of it is already provided by another item.' : ' — the rest of the build changes what its stats and passives are worth.'}
          {inBuildStage ? ` The build is judged at ${inBuildStage}; this page at ${ctx.scenario.label}.` : ''}
        </p>
      )}

      <section className="whofor" aria-label="Value by champion" data-testid="by-champion">
        {!champ && v.referenceUsers && v.referenceUsers.championIds.length > 0 && (
          <div className="whofor__block" data-testid="reference-users">
            <span className="label">Valued on</span>
            <p className="whofor__text">
              With no champion selected, the passive is averaged over the item’s typical buyers: {v.referenceUsers.basis}.
            </p>
            <p className="whofor__chips">
              {v.referenceUsers.championIds.slice(0, 12).map((id) => { const k = view.kitById.get(id); return k ? <button key={id} type="button" className="champ-val" onClick={() => set({ champ: id })} title={`Value ${item.name} for ${k.name}`}><ChampIcon kit={k} size={24} /><span className="champ-val__name">{k.name}</span></button> : null; })}
              {v.referenceUsers.championIds.length > 12 && <span className="dim small">+{v.referenceUsers.championIds.length - 12} more</span>}
            </p>
          </div>
        )}
        {byChampion.length > 10 && (
          <div className="whofor__block">
            <span className="label">Worth most to</span>
            <p className="whofor__chips" data-testid="worth-most">{byChampion.slice(0, 5).map(champChip)}</p>
            <span className="label">Worth least to</span>
            <p className="whofor__chips" data-testid="worth-least">{byChampion.slice(-5).reverse().map(champChip)}</p>
            <p className="muted small">
              {champ && rank >= 0 ? <><strong>{champ.name}</strong> is #{rank + 1} of {byChampion.length} champions for this item. </> : null}
              The same item, valued for each of the {byChampion.length} champions in this scenario. Click one to switch.
            </p>
          </div>
        )}
      </section>

      <div className="detail__cols">
        <section className="detail__stats" aria-label="Stats">
          <SectionLabel aside={v.stats.length ? <>raw stat value <Gold value={genericStat} /></> : undefined}>Stats</SectionLabel>
          {v.stats.length === 0 ? <p className="muted">This item grants no stats — everything it is worth comes from its effects.</p> : (
            <table className={cx('ledger ledger--stats', champ && 'has-champ')}>
              <thead><tr><th scope="col">Stat</th><th scope="col" className="r">Amount</th><th scope="col" className="r col-gpp">Gold / pt</th><th scope="col" className="r col-generic">Value</th>{champ && <><th scope="col" className="r">Fit</th><th scope="col" className="r">For {champ.name}</th></>}</tr></thead>
              <tbody>
                {v.stats.map((l) => {
                  const ft = toneOf(l.fit);
                  return (
                    <tr key={l.stat} data-stat={l.stat}>
                      <th scope="row">
                        <StatTag stat={l.stat} /> {statMeta(l.stat).label}
                        {l.note && <small className={cx('row-note', WARN_NOTE.test(l.note) && 'row-note--warn')}>{PLAYSTYLE_NOTE.test(l.note) ? <span className="tag tag--play">playstyle</span> : ESTIMATE_NOTE.test(l.note) && <Est title="Rests on an assumption — the note says which" />} {l.note.replace(PLAYSTYLE_NOTE, '').replace(/^[:\s]+/, '')}</small>}
                      </th>
                      <td className="r num">{fmtStatAmount(l.stat, l.amount)}</td>
                      <td className="r num dim col-gpp">{fmtNum(l.goldPerPoint, 2)}</td>
                      <td className="r col-generic"><Gold value={l.genericGold} /></td>
                      {champ && <><td className={cx('r num', `tone-${ft}`)} title={`${toneArrow(ft)} ${ft === 'par' ? 'at par' : ft} for ${champ.name}`} data-testid="stat-fit">{fmtFit(l.fit)}</td><td className="r"><Gold value={l.gold} /></td></>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {champ && v.stats.length > 0 && <div className="help-line table-note"><Help title="About fit" label="About fit" testid="fit-help" align="left"><p>Fit 1.00 = worth as much per point as to the stat’s typical buyer. The fit shown here is for <em>this item</em>: it includes the item’s playstyle weighting, so the same stat can read lower here than in {champ.name}’s profile or in a build’s per-stat tab, which average over items. <Link to={{ pathname: `/champions/${champ.id}`, search }}>See {champ.name}’s fits</Link></p></Help></div>}

          {(item.buildsFrom.length > 0 || item.buildsInto.length > 0 || item.transformOf || item.freeUpgradeOf) && (
            <>
              <SectionLabel>Build path</SectionLabel>
              {item.buildsFrom.length > 0 && (
                <p className="path"><span className="label">From</span>
                  {item.buildsFrom.map((id, i) => { const c = view.itemById.get(id); return c ? <Link key={i} className="path__item" to={{ pathname: `/items/${id}`, search }} title={`${c.name} · ${fmtGold(c.cost)} g`}><ItemIcon item={c} size={28} /></Link> : null; })}
                  {item.combineCost > 0 && <span className="num dim">+ {fmtGold(item.combineCost)} g combine</span>}
                </p>
              )}
              {item.buildsInto.length > 0 && (
                <p className="path"><span className="label">Into</span>
                  {item.buildsInto.slice(0, 12).map((id) => { const c = view.itemById.get(id); return c ? <Link key={id} className="path__item" to={{ pathname: `/items/${id}`, search }} title={`${c.name} · ${fmtGold(c.cost)} g`}><ItemIcon item={c} size={28} /></Link> : null; })}
                </p>
              )}
              {item.transformOf && view.itemById.get(item.transformOf) && <p className="muted small">Transformed form of <Link to={{ pathname: `/items/${item.transformOf}`, search }}>{view.itemById.get(item.transformOf)!.name}</Link> — it cannot be bought directly.</p>}
              {item.freeUpgradeOf && item.freeUpgradeOf !== item.transformOf && view.itemById.get(item.freeUpgradeOf) && <p className="muted small">Free upgrade of <Link to={{ pathname: `/items/${item.freeUpgradeOf}`, search }}>{view.itemById.get(item.freeUpgradeOf)!.name}</Link>.</p>}
            </>
          )}

          {(v.warnings.length > 0 || model?.modelNotes) && (
            <>
              <SectionLabel>Notes</SectionLabel>
              <ul className="notes">
                {v.warnings.map((w, i) => <li key={i}>{w}</li>)}
                {model?.modelNotes && <li>{model.modelNotes}</li>}
              </ul>
            </>
          )}
        </section>

        <section className="detail__passives" aria-label="Passives and actives">
          <SectionLabel aside={passives.length ? <>{passives.length} {passives.length === 1 ? 'passive' : 'passives'}</> : undefined}>Passives &amp; actives</SectionLabel>
          {passives.length === 0 && <p className="muted">No passive or active — this item is exactly its stat block, valued as the wiki does.</p>}
          {passives.map(({ ref, name, effects }) => {
            const meta = item.passives.find((p) => p.ref === ref);
            const total = effects.filter((e) => counted.includes(e.grade)).reduce((s, e) => s + e.gold, 0);
            const keys = [...new Set(effects.flatMap((e) => e.tunablesUsed))].filter((k) => tunables[k]);
            const changed = keys.filter((k) => tunValue(k, tunables[k]) !== tunables[k].default);
            const est = effects.some((e) => e.grade === 'C' && e.type !== 'ignored' && e.gold !== 0);
            return (
              <div className="pcard" key={ref} data-testid="passive-card">
                <header className="pcard__head">
                  <h3>{name}</h3>
                  <span className="tag">{meta?.kind === 'active' ? 'Active' : 'Passive'}</span>
                  {meta?.unique && <span className="tag">Unique</span>}
                  {meta?.cooldown ? <span className="tag num">{meta.cooldown}s cd</span> : null}
                  <span className={cx('pcard__total', total < -0.5 && 'tone-under')}><Gold value={total} />{est && counted.includes('C') && <Est />}</span>
                </header>
                {meta?.text && <blockquote className="pcard__text">{prettyPassive(meta.text)}</blockquote>}
                <ul className="effects">
                  {effects.map((e) => <EffectRow key={e.effectId} e={e} model={modelEffect(ref, e.effectId)} champName={champ?.name} excluded={!counted.includes(e.grade)} open={variant === 'page' && !mobile} />)}
                </ul>
                {keys.length > 0 && (
                  <div className="assume">
                    <div className="assume__head">
                      <span className="label">Assumptions</span>
                      <button type="button" className="link" disabled={changed.length === 0} onClick={() => resetTunables(keys)}>Reset</button>
                    </div>
                    {keys.map((k) => <TunableRow key={k} id={`${itemId}-${k}`} t={tunables[k]} value={tunValue(k, tunables[k])} onChange={(val) => setTunable(k, tunables[k], val)} />)}
                  </div>
                )}
              </div>
            );
          })}
          <p className="muted small"><Link to={{ pathname: '/guide', search, hash: '#8-effect-values-effects-ts' }}>How passives are converted to gold →</Link></p>
        </section>
      </div>
    </article>
  );
}

function groupByPassive(effects: EffectValuation[]) {
  const out: { ref: string; name: string; effects: EffectValuation[] }[] = [];
  for (const e of effects) {
    let g = out.find((x) => x.ref === e.passiveRef);
    if (!g) { g = { ref: e.passiveRef, name: e.passiveName, effects: [] }; out.push(g); }
    g.effects.push(e);
  }
  return out;
}

function EffectRow({ e, model, champName, excluded, open }: { e: EffectValuation; model?: Effect; champName?: string; excluded: boolean; open: boolean }) {
  const ignored = e.type === 'ignored';
  const cost = e.isCost || e.gold < -0.5;
  const rationale = model?.type === 'utility' ? model.rationale : undefined;
  // A requirement the champion does not meet (uses mana, ranged, has an ally heal…): the engine says which in a "Requires" step.
  const requires = e.steps.find((s) => /^requires/i.test(s.label));
  const unusable = !!champName && !!requires && e.gold === 0 && !e.suppressedBy;
  return (
    <li className={cx('effect', (excluded || e.suppressedBy || ignored || unusable) && 'effect--off')} data-effect={e.effectId}>
      <div className="effect__line">
        <span className="effect__label">{e.label}</span>
        {!ignored && <GradeBadge grade={e.grade} />}
        {cost && <span className="tag tag--warn" title="This effect is a cost of the item: it takes value away">cost</span>}
        {excluded && !ignored && <span className="tag tag--warn" title="Left out of the totals by the grade filter (under “change”, in Expert)">excluded by grade filter</span>}
        {unusable && <span className="tag tag--warn" data-testid="not-usable">not usable by {champName ?? 'this champion'}</span>}
        {e.suppressedBy && <span className="tag tag--warn tag--wrap">not counted — {e.suppressedBy}</span>}
        <span className={cx('effect__gold', cost && 'tone-under')} data-testid="effect-gold">
          {ignored ? <span className="dim">not valued</span> : <Gold value={e.gold} />}
        </span>
      </div>
      {unusable && <p className="effect__why">{String(requires!.value)}{requires!.formula ? ` — ${requires!.formula}` : ''}.</p>}
      {!ignored && !unusable && champName && Math.abs(e.fit - 1) > 0.005 && (
        <p className="effect__fit num" data-testid="effect-fit">for typical buyers {fmtGold(e.genericGold)} g <span className={`tone-${toneOf(e.fit)}`}>{fmtFit(e.fit)} for {champName}</span></p>
      )}
      {rationale && <p className="effect__why"><Est title="A judgment call: the rationale follows" /> {rationale}</p>}
      {e.steps.length > 0 && (
        <details className="steps" open={open && !ignored}>
          <summary>{ignored ? 'Why it is not valued' : 'How we valued it'}</summary>
          <ol>
            {e.steps.map((s, i) => {
              const nested = /^[·•]\s*/.test(s.label);
              return (
                <li key={i} className={cx(i === e.steps.length - 1 && 'is-result', nested && 'is-nested')}>
                  <span className="steps__label">{s.label.replace(/^[·•]\s*/, '')}{s.formula && <small>{s.formula}</small>}</span>
                  <span className="steps__value num">{typeof s.value === 'number' ? fmtNum(s.value, Number.isInteger(s.value) || Math.abs(s.value) >= 1000 ? 0 : Math.abs(s.value) >= 100 ? 1 : 2) : s.value}{s.unit && <span className="unit">{s.unit}</span>}</span>
                </li>
              );
            })}
          </ol>
        </details>
      )}
      {e.notes && <p className="effect__note">{e.notes}</p>}
    </li>
  );
}

export function TunableRow({ id, t, value, onChange }: { id: string; t: Tunable; value: number; onChange: (v: number) => void }) {
  const changed = value !== t.default;
  const span = t.max - t.min || 1;
  const pos = ((t.default - t.min) / span) * 100;
  const fill = ((value - t.min) / span) * 100;
  const unit = t.unit && t.unit.length <= 3 ? t.unit : undefined; // long units ("share of fight") go on the help line
  return (
    <div className={cx('tun', changed && 'tun--changed')}>
      <label className="tun__label" htmlFor={`tun-${id}`}>
        {changed && <span className="tun__dot" title="Changed from the default" aria-hidden />}
        {t.label}
      </label>
      <output className="tun__value num" htmlFor={`tun-${id}`} data-testid="tunable-value">{fmtNum(value, 2)}{unit && <span className="unit">{unit}</span>}</output>
      <div className="tun__track">
        <input id={`tun-${id}`} type="range" min={t.min} max={t.max} step={t.step} value={value} data-testid="tunable-slider"
          style={{ ['--fill' as string]: `${fill}%` }}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-describedby={`tun-${id}-help`} />
        <span className="tun__tick" style={{ left: `${pos}%` }} title={`Default ${t.default}${unit ?? ''}`} aria-hidden />
      </div>
      <p className="tun__help" id={`tun-${id}-help`}>
        {t.help}{' '}
        <span className="num">default {fmtNum(t.default, 2)}{t.unit ? ` ${t.unit}` : ''}</span>
        {changed && <> · <button type="button" className="link" onClick={() => onChange(t.default)}>reset</button></>}
      </p>
    </div>
  );
}
