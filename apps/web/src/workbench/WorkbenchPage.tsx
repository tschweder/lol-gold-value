/**
 * /workbench — one workbench (docs: the approved redesign plan): the loadout on the left (a strip + sheet on phones),
 * results in tabs on the right — Value · Damage · Stats · Next item (1–4). Simple by default; Expert adds the details.
 * Preview next to the old pages (phase 3a): nothing is redirected yet.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { UiItem } from '@/engine/view';
import { useApp, useCtx } from '@/state/app';
import { useQuery } from '@/state/url';
import { defaultBuildFor, MAX_SLOTS, useBuild } from '@/state/build';
import { useSetScenario } from '@/state/scenario';
import { openChampionPicker, pushRecentChampion } from '@/state/ui';
import { showToast } from '@/state/toast';
import { useExpert } from '@/state/expert';
import { useMeta } from '@/lib/meta';
import { EmptyState, Skeleton, useHotkey, useIsMobile, useMediaQuery } from '@/components/ui';
import { Tabs, TabPanel } from '@/components/Tabs';
import { ItemPicker } from '@/components/ItemSlots';
import { BestSwap, Hero, NextItem, PerItem, PerStat, useBuildResults } from '@/build/results';
import { ChampionSheet } from '@/champion/ChampionSheet';
import { LoadoutPanel, LoadoutStrip, type LoadoutProps } from './LoadoutPanel';
import { FirstVisit } from './FirstVisit';
import { hasLoadoutParams, readLoadout, saveLoadout } from './loadout';
import './workbench.css';

const DamageTab = lazy(() => import('./DamageTab'));
type Tab = 'value' | 'damage' | 'stats' | 'next';
const TABS: Tab[] = ['value', 'damage', 'stats', 'next'];

export default function WorkbenchPage() {
  const { params, set } = useQuery();
  // Restore the last loadout only when the link carries none (a shared link always wins). Decided once, on arrival.
  const [stored] = useState(() => (hasLoadoutParams(params) ? null : readLoadout()));
  useLayoutEffect(() => { if (stored) set(stored); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const has = hasLoadoutParams(params);
  // A link with a champion but no items (e.g. "Open in workbench" on a champion page, old /build?champ= links) gets
  // that champion's example build, as the build tester did.
  const { view } = useApp();
  const champParam = params.get('champ');
  const needsExample = !!champParam && !params.has('items') && !stored && view.kitById.has(champParam);
  useLayoutEffect(() => {
    if (!needsExample) return;
    const ex = defaultBuildFor(view, champParam!).join(',');
    try { sessionStorage.setItem('gv.example', ex); } catch { /* private mode */ }
    set({ items: ex });
  }, [needsExample]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (has) saveLoadout(params); }, [params, has]);
  useMeta({ title: 'Workbench — gold value, damage and the next item', description: 'One workbench for a champion and a build: gold value against gold spent, damage over a fight and per cast, stat use, and the best next item or swap.' });
  if (needsExample) return <div className="page wb" aria-busy="true" />;
  if (!has) return stored ? <div className="page wb" aria-busy="true" /> : <FirstVisitPage />;
  return <Workbench />;
}

function FirstVisitPage() {
  const { view } = useApp();
  const { set } = useQuery();
  return (
    <div className="page wb wb--first">
      <div className="wrap">
        <FirstVisit
          onPick={(id) => { pushRecentChampion(id); sessionStorage.setItem('gv.example', defaultBuildFor(view, id).join(',')); set({ champ: id, items: defaultBuildFor(view, id).join(','), rp: null }); }}
          onSkip={() => set({ items: '' })} />
      </div>
    </div>
  );
}

function Workbench() {
  const ctx = useCtx();
  const { params, set } = useQuery();
  const build = useBuild();
  const expert = useExpert();
  const mobile = useIsMobile();
  // Up to 1023 px the loadout is a strip + sheet: the results need the full width there.
  const narrow = useMediaQuery('(max-width: 1023px)');
  const stageInfo = useSetScenario();
  const ids = build.ids;
  const r = useBuildResults(ids);
  const tabRaw = params.get('tab') as Tab | null;
  const tab: Tab = tabRaw && TABS.includes(tabRaw) ? tabRaw : 'value';
  const setTab = (t: Tab) => set({ tab: t === 'value' ? null : t });
  const [pickSlot, setPickSlot] = useState<number | null>(null);
  const [sheet, setSheet] = useState(false);
  useHotkey(['1', '2', '3', '4'], (e) => { if (pickSlot === null) setTab(TABS[Number(e.key) - 1]); });
  useHotkey('mod+z', (e) => { if (build.canUndo) { e.preventDefault(); build.undo(); showToast('Undid the last build change'); } });

  // "Example build — replace any slot": while the build is the example the first-visit pick filled in.
  const example = useMemo(() => { try { return sessionStorage.getItem('gv.example'); } catch { return null; } }, []);
  const exampleHint = !!example && example === ids.join(',') && ids.length > 0;

  const openPicker = (slot: number) => setPickSlot(Math.min(slot, ids.length));
  const pick = (item: UiItem) => {
    if (pickSlot === null) return;
    const replacing = pickSlot < ids.length;
    build.place(pickSlot, item.id);
    const after = replacing ? ids.length : ids.length + 1;
    setPickSlot(after < MAX_SLOTS ? after : null);
  };
  const heroRef = useRef<HTMLElement>(null!);
  const full = ids.length >= MAX_SLOTS;
  const overstated = stageInfo.phaseChoice !== 'auto' ? r.bv.warnings.find((w) => /pick a later preset/i.test(w)) : undefined;
  const stageTitle = (r.bv.stage?.label ?? ctx.scenario.label).split(/\s*[(,]|\s+vs\s/)[0];

  const lp: LoadoutProps = { bv: r.bv, pickSlot, onOpenSlot: openPicker, suppressedBySlot: r.suppressedBySlot, overCapBySlot: r.overCapBySlot, notices: r.notices, cmpIds: r.cmpIds, exampleHint };
  const picker = pickSlot !== null && <ItemPicker key="picker" slot={pickSlot} ids={ids} onPick={pick} onClose={() => setPickSlot(null)} mobile={mobile} />;
  const champ = ctx.kit;
  // `from=match:<matchId>:<participantId>` — opened from a match player (Matches → "Open in workbench")
  const fromRaw = params.get('from');
  const fm = fromRaw ? /^match:([A-Za-z0-9_]+):(\d{1,2})$/.exec(fromRaw) : null;
  const from = fm ? { matchId: fm[1], pid: fm[2] } : null;

  return (
    <div className={`page wb${expert ? ' wb--expert' : ''}`} data-testid="workbench">
      {from && (
        <div className="wrap"><p className="wb__from" data-testid="from-match">
          <span>Loadout from a match: {champ?.name ?? 'the player'}’s level, final items and runes.</span>
          <Link to={`/match/${encodeURIComponent(from.matchId)}?p=${from.pid}`} data-testid="back-to-match">← Back to the game</Link>
          <button type="button" className="btn btn--ghost btn--sm btn--icon" aria-label="Dismiss" onClick={() => set({ from: null })}>×</button>
        </p></div>
      )}
      <div className="wrap wb__grid">
        {narrow ? <LoadoutStrip {...lp} open={sheet} setOpen={setSheet} /> : <aside className="wb__loadout" aria-label="Loadout"><LoadoutPanel {...lp} /></aside>}
        <section className="wb__results" aria-label="Results">
          {picker && !mobile ? picker : (
            <>
              {overstated && (
                <div className="callout callout--warn overstated" role="alert" data-testid="overstated">
                  <strong>These numbers are overstated.</strong> {overstated}{' '}
                  <button type="button" className="btn btn--sm btn--primary" onClick={() => stageInfo.setPhase('auto')}>Use the automatic stage</button>
                </div>
              )}
              <Tabs label="Results" className="wb__tabs" idPrefix="wbtab-" panelId="wbpanel" value={tab} onChange={setTab}
                tabs={TABS.map((t, i) => ({ id: t, testid: `wbtab-${t}`, hotkey: String(i + 1), title: t === 'value' ? 'Value' : t === 'damage' ? 'Damage' : t === 'stats' ? 'Stats' : <><span className="hide-mobile">Next item</span><span className="show-mobile">Next</span></> }))} />
              <TabPanel id="wbpanel" labelledBy={`wbtab-${tab}`}>
                {tab === 'value' && (
                  <div className="wb__value" data-testid="wb-value">
                    <Hero ref_={heroRef} bv={r.bv} cv={r.cv} champName={champ?.name} grade={ctx.grade} parGold={r.parGold} stage={`${stageTitle.toLowerCase()}${ctx.phaseAuto ? ' · auto' : ''}`} roleLoss={r.roleLossTotal} overstated={!!overstated} />
                    <PerItem bv={r.bv} table={r.table} champName={champ?.name} roleLoss={r.roleLoss} caps={r.caps} onFill={() => openPicker(ids.length)} onNext={() => setTab('next')} />
                  </div>
                )}
                {tab === 'damage' && (champ
                  ? <Suspense fallback={<div className="dmg-loading" aria-busy="true"><Skeleton w="100%" h={160} /></div>}><DamageTab key={champ.id} kit={champ} /></Suspense>
                  : <EmptyState title="Pick a champion" action={<button type="button" className="btn btn--primary" onClick={openChampionPicker}>Pick a champion</button>}>Damage needs a champion: the loadout’s items and runes are applied to its abilities and auto attacks.</EmptyState>)}
                {tab === 'stats' && (
                  <div data-testid="wb-stats">
                    <PerStat bv={r.bv} champName={champ?.name} level={ctx.level} caps={r.caps} />
                    {expert && champ && <section className="wb__sheet" aria-label={`${champ.name}: champion sheet`}><h2 className="wb__h2">{champ.name} — champion fit</h2><ChampionSheet kit={champ} /></section>}
                  </div>
                )}
                {tab === 'next' && <div data-testid="wb-next">{full ? <BestSwap ids={ids} bv={r.bv} /> : <NextItem ids={ids} bv={r.bv} />}</div>}
              </TabPanel>
            </>
          )}
        </section>
      </div>
      {picker && mobile ? picker : null}
    </div>
  );
}
