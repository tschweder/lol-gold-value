/** /match/:matchId?p=<participantId>&tab=items|timeline|totals — one game (docs/SPEC-match.md §3). */
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '@/state/app';
import { useQuery } from '@/state/url';
import { useMeta } from '@/lib/meta';
import { Kbd, Skeleton, useHotkey } from '@/components/ui';
import { cx } from '@/lib/format';
import { api, ApiError } from './api';
import { analyze, type AnalysisResult } from './analysis';
import { n, type MatchPayload, type RiotParticipant } from './contract';
import type { RunePage } from '@/engine';
import { encodePage } from '@/runes/model';
import {
  cs, durationSec, finalItems, fmtClock, isSummonersRift, kda, patchOf, platformLabel, queueName, remake, riotId, trinket, won,
} from './riot';
import { ApiErrorState, ChampById, ItemById, MeasuredHelp, champName, dsum, fmtN } from './parts';
import { ItemsTab, TimelineTab, TotalsTab } from './tabs';
import { Tabs, TabPanel } from '@/components/Tabs';
import './match.css';

const TABS = ['items', 'timeline', 'totals'] as const;
type Tab = (typeof TABS)[number];

export default function MatchPage() {
  const { matchId = '' } = useParams();
  const { params, set } = useQuery();
  const { view, engine } = useApp();
  const [payload, setPayload] = useState<MatchPayload | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    if (!api.cachedMatch(matchId)) setPayload(null);
    api.match(matchId).then((p) => { if (live) setPayload(p); }, (e) => { if (live) setError(e instanceof ApiError ? e : new ApiError('server', String(e))); });
    return () => { live = false; };
  }, [matchId, retry]);

  const m = payload?.match;
  const parts = m?.info.participants ?? [];
  const pRaw = Number(params.get('p'));
  const pid = parts.some((p) => p.participantId === pRaw) ? pRaw : parts[0]?.participantId ?? 1;
  const me = parts.find((p) => p.participantId === pid);
  const tabRaw = params.get('tab');
  const tab: Tab = (TABS as readonly string[]).includes(tabRaw ?? '') ? (tabRaw as Tab) : 'items';
  const setTab = (t: Tab) => set({ tab: t === 'items' ? null : t });
  useHotkey(['1', '2', '3'], (e) => setTab(TABS[Number(e.key) - 1]), !!payload);

  const [result, analysisError] = useMemo((): [AnalysisResult | null, string | null] => {
    if (!payload || !me || !isSummonersRift(payload.match)) return [null, null];
    try { return [analyze(engine, payload, pid), null]; } catch (e) { console.error(e); return [null, e instanceof Error ? e.message : String(e)]; }
  }, [payload, pid, engine, me]);

  const title = me && m ? `${champName(view, me.championName)} — ${queueName(m.info.queueId)}, ${new Date(m.info.gameCreation).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Match analysis';
  useMeta({ title: `${title} — match analysis`, description: 'What each item contributed in one game: Riot’s measured totals, split per item by our estimate.', noindex: true });

  const backId = params.get('id');
  const backPf = params.get('pf');
  const back = backId ? { to: `/match?id=${encodeURIComponent(backId)}${backPf ? `&pf=${backPf}` : ''}`, label: backId } : { to: '/match', label: 'Search' };
  const panelRef = useRef<HTMLElement>(null);
  const select = (id: number) => {
    set({ p: id });
    if (window.matchMedia('(max-width: 1023px)').matches) requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <div className="page mpage">
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/match">Match analysis</Link><span aria-hidden>/</span>
          {backId && <><Link to={back.to} data-testid="back-to-list">{back.label}</Link><span aria-hidden>/</span></>}
          <span aria-current="page">{m ? `${queueName(m.info.queueId)} · ${fmtClock(durationSec(m))}` : matchId}</span>
        </nav>

        {error && <ApiErrorState error={error} onRetry={() => setRetry((r) => r + 1)} what={{ kind: 'match' }} />}
        {!error && !payload && <MatchSkeleton />}
        {m && !isSummonersRift(m) && (
          <div className="empty" role="status" data-testid="state-not-sr"><p className="empty__title">Not a Summoner’s Rift game</p><p className="empty__body">Only Summoner’s Rift games are analysed — ARAM, Arena and custom games use different maps and rules.</p></div>
        )}
        {m && me && isSummonersRift(m) && (
          <>
            <header className="mhead mhead--match">
              <div className="eyebrow">Match analysis <span className="tag" data-testid="private-beta">private beta</span></div>
              <h1 className="mhead__title"><span className={cx('mres', `mres--${remake(m) ? 'remake' : won(m, me) ? 'win' : 'loss'}`)}>{remake(m) ? 'Remake' : won(m, me) ? 'Victory' : 'Defeat'}</span> {queueName(m.info.queueId)}</h1>
              <p className="mhead__facts muted" data-testid="match-facts">
                <span>{new Date(m.info.gameCreation).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                <span className="num">{fmtClock(durationSec(m))}</span>
                <span>patch <span className="num">{patchOf(m.info.gameVersion)}</span></span>
                {m.info.platformId && <span>{platformLabel(m.info.platformId)}</span>}
              </p>
              <div className="mhead__legend"><MeasuredHelp /></div>
            </header>

            {(result ? result.analysis.patchMismatch : patchOf(m.info.gameVersion) !== patchOf(view.patch)) && <OldPatchBanner game={result?.analysis.gamePatch ?? patchOf(m.info.gameVersion)} data={result?.analysis.dataPatch ?? view.patch} />}

            <Overview payload={payload!} pid={pid} onSelect={select} />

            <section ref={panelRef} className="mplayer" aria-label={`${champName(view, me.championName)} — what the items did`} data-testid="player-panel">
              <div className="mplayer__head">
                <ChampById name={me.championName} size={48} />
                <div className="mplayer__id">
                  <h2>{champName(view, me.championName)} <span className="muted mplayer__rid">{riotId(me)}</span></h2>
                  <p className="small muted"><span className="num">{kda(me)}</span> · <span className="num">{fmtN(n(me.totalDamageDealtToChampions))}</span> damage to champions <span className="faint">(measured)</span> · level <span className="num">{me.champLevel}</span></p>
                </div>
                <div className="mplayer__items" aria-label="Final items">{finalItems(me).map((id, i) => <ItemById key={i} id={id} size={32} />)}<ItemById id={trinket(me)} size={32} className="mitem--trinket" /></div>
                <OpenInWorkbench me={me} matchId={m.metadata.matchId} runePage={result?.analysis.runePage} />
              </div>

              {result && <AnalysisNotes result={result} />}
              <Tabs label="Item analysis" className="mtabs" idPrefix="mtab-" panelId="mtabpanel" value={tab} onChange={setTab}
                tabs={TABS.map((t, i) => ({ id: t, testid: `mtab-${t}`, hotkey: String(i + 1),
                  title: t === 'items' ? 'Items' : t === 'timeline' ? 'Timeline' : 'Totals',
                  sum: t === 'items' ? (result ? `items: ${pctOf(result)} of the damage (estimate)` : 'per item') : t === 'timeline' ? 'per minute, with purchases' : 'measured & reconciliation' }))} />
              <TabPanel id="mtabpanel" labelledBy={`mtab-${tab}`}>
                {analysisError && <div className="empty empty--error" role="alert"><p className="empty__title">This game could not be analysed</p><p className="empty__body">{analysisError}</p></div>}
                {result && (
                  <Suspense fallback={null}>
                    {tab === 'items' && <ItemsTab result={result} />}
                    {tab === 'timeline' && <TimelineTab result={result} payload={payload!} />}
                    {tab === 'totals' && <TotalsTab result={result} />}
                  </Suspense>
                )}
              </TabPanel>
            </section>
          </>
        )}
      </div>
    </div>
  );
}

const pctOf = (r: AnalysisResult): string => {
  const tot = r.analysis.measured.damageToChampions.total;
  const it = r.analysis.items.reduce((s, i) => s + dsum(i.damage), 0);
  return tot > 0 ? `${Math.round((it / tot) * 100)}%` : '—';
};

/** The engine's warnings (patch, scaled-down healing, items not modelled, ignored events, missing upgrades …). */
function AnalysisNotes({ result }: { result: AnalysisResult }) {
  const { view } = useApp();
  const a = result.analysis;
  const name = (id: number) => view.itemById.get(id)?.name ?? `item ${id}`;
  const inv = a.inventoryCheck;
  const notes = [...a.warnings];
  const already = notes.some((w) => /replayed inventory differs/i.test(w));
  if (!already && inv.missingFromReplay.length) notes.push(`Final items not found in the purchase events: ${inv.missingFromReplay.map(name).join(', ')}.`);
  if (!already && inv.extraInReplay.length) notes.push(`Owned at the end by the purchase events but not in the final inventory: ${inv.extraInReplay.map(name).join(', ')}.`);
  if (!notes.length) return null;
  return (
    <details className="mwarn" data-testid="analysis-notes">
      <summary><span className="num">{notes.length}</span> note{notes.length === 1 ? '' : 's'} on this analysis</summary>
      <ul>{notes.map((w, i) => <li key={i} data-testid="analysis-note"><span className="warns__mark" aria-hidden>!</span><span>{w}</span></li>)}</ul>
    </details>
  );
}

/** The player's champion, level, final items and rune page as a workbench loadout, with a way back to this game. */
function OpenInWorkbench({ me, matchId, runePage }: { me: RiotParticipant; matchId: string; runePage?: RunePage }) {
  const { view } = useApp();
  const kit = view.kitById.get(me.championName) ?? view.kits.find((k) => k.name.toLowerCase() === me.championName.toLowerCase());
  if (!kit) return null;
  const q = new URLSearchParams();
  q.set('champ', kit.id);
  q.set('lvl', String(Math.min(18, Math.max(1, me.champLevel ?? 18))));
  q.set('items', finalItems(me).filter((id) => id && view.itemById.get(id)?.purchasable !== false && view.itemById.has(id)).slice(0, 6).join(','));
  const rp = runePage && view.runes ? encodePage(view.runes, runePage) : null;
  if (rp) q.set('rp', rp);
  q.set('from', `match:${matchId}:${me.participantId}`);
  return <Link className="btn btn--sm mplayer__open" to={{ pathname: '/', search: `?${q}` }} data-testid="open-in-workbench">Open in workbench</Link>;
}

function OldPatchBanner({ game, data }: { game: string; data: string }) {
  const [gM, gm] = game.split('.').map(Number);
  const [dM, dm] = data.split('.').map(Number);
  const behind = gM === dM ? dm - gm : null;
  return (
    <div className="mbanner" role="note" data-testid="old-patch">
      <strong>Played on patch {game}</strong>
      <span>{behind !== null && behind > 0 ? `${behind} patch${behind === 1 ? '' : 'es'} before` : 'Older than'} the item data used here ({data}). Items are valued with today’s numbers; items removed or changed since then are marked “not modelled for this patch”. Riot’s measured numbers are unaffected.</span>
    </div>
  );
}

function MatchSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the game" className="mskel">
      <Skeleton w={140} h={12} /><Skeleton w="40%" h={30} /><Skeleton w="60%" />
      {Array.from({ length: 10 }, (_, i) => <div key={i} className="mskel__row"><Skeleton w={32} h={32} /><Skeleton w="20%" /><Skeleton w="12%" /><Skeleton w="18%" /><Skeleton w="22%" /></div>)}
    </div>
  );
}

function Overview({ payload, pid, onSelect }: { payload: MatchPayload; pid: number; onSelect: (pid: number) => void }) {
  const m = payload.match;
  const teams = [100, 200].map((teamId) => m.info.participants.filter((p) => p.teamId === teamId));
  const maxDealt = Math.max(1, ...m.info.participants.map((p) => n(p.totalDamageDealtToChampions)));
  const maxTaken = Math.max(1, ...m.info.participants.map((p) => n(p.totalDamageTaken)));
  return (
    <section className="moverview" aria-label="All ten players" data-testid="overview">
      <div className="section-label"><h2>Players</h2><span className="section-label__aside"><span className="tag tag--measured">measured</span> select a player to see their items</span></div>
      {teams.map((team, ti) => {
        if (!team.length) return null;
        const win = won(m, team[0]);
        const kills = team.reduce((s, p) => s + n(p.kills), 0);
        const gold = team.reduce((s, p) => s + n(p.goldEarned), 0);
        return (
          <table key={ti} className={cx('mtable', win ? 'is-win' : 'is-loss')} data-testid={`team-${ti === 0 ? 'blue' : 'red'}`}>
            <caption><span className={cx('mres', win ? 'mres--win' : 'mres--loss')}>{remake(m) ? 'Remake' : win ? 'Victory' : 'Defeat'}</span> {ti === 0 ? 'Blue' : 'Red'} team <span className="muted small">· <span className="num">{kills}</span> kills · <span className="num">{(gold / 1000).toFixed(1)}k</span> gold</span></caption>
            <thead><tr><th scope="col">Player</th><th scope="col">KDA</th><th scope="col">Damage to champions</th><th scope="col" className="col-taken">Damage taken</th><th scope="col" className="r col-gold">Gold</th><th scope="col" className="r col-cs">CS</th><th scope="col" className="col-items">Items</th></tr></thead>
            <tbody>
              {team.map((p) => <PlayerRow key={p.participantId} p={p} selected={p.participantId === pid} maxDealt={maxDealt} maxTaken={maxTaken} duration={durationSec(m)} onSelect={onSelect} />)}
            </tbody>
          </table>
        );
      })}
    </section>
  );
}

function PlayerRow({ p, selected, maxDealt, maxTaken, duration, onSelect }: { p: RiotParticipant; selected: boolean; maxDealt: number; maxTaken: number; duration: number; onSelect: (pid: number) => void }) {
  const { view } = useApp();
  const dealt = n(p.totalDamageDealtToChampions), taken = n(p.totalDamageTaken);
  return (
    <tr className={cx('mrow', selected && 'is-selected')} onClick={() => onSelect(p.participantId)} data-testid="player-row" data-pid={p.participantId}>
      <th scope="row" className="mrow__who">
        <button type="button" className="mrow__btn" aria-current={selected ? 'true' : undefined} onClick={(e) => { e.stopPropagation(); onSelect(p.participantId); }} data-testid={`select-${p.participantId}`}>
          <span className="mrow__champ"><ChampById name={p.championName} size={32} /><span className="mrow__lvl num">{p.champLevel}</span></span>
          <span className="mrow__name"><strong>{champName(view, p.championName)}</strong><span className="small muted">{riotId(p)}</span></span>
        </button>
      </th>
      <td className="mrow__kda"><span className="num">{kda(p)}</span></td>
      <td className="mrow__dmg"><span className="num">{fmtN(dealt)}</span><span className="mbar mbar--thin"><span className="mbar__seg mbar__seg--dealt" style={{ width: `${(dealt / maxDealt) * 100}%` }} /></span></td>
      <td className="mrow__dmg col-taken"><span className="num">{fmtN(taken)}</span><span className="mbar mbar--thin"><span className="mbar__seg mbar__seg--taken" style={{ width: `${(taken / maxTaken) * 100}%` }} /></span></td>
      <td className="r num col-gold">{fmtN(n(p.goldEarned))}</td>
      <td className="r col-cs"><span className="num">{cs(p)}</span> <span className="faint small num">{(cs(p) / Math.max(1, duration / 60)).toFixed(1)}</span></td>
      <td className="mrow__items col-items">{finalItems(p).map((id, i) => <ItemById key={i} id={id} size={24} />)}<ItemById id={trinket(p)} size={24} className="mitem--trinket" /></td>
    </tr>
  );
}
