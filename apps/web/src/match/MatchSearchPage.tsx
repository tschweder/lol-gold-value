/** /match — Riot ID search and the player's recent Summoner's Rift games (docs/SPEC-match.md §3). */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@/state/url';
import { useMeta } from '@/lib/meta';
import { Skeleton } from '@/components/ui';
import { cx } from '@/lib/format';
import { api, ApiError, isAbort, limiter } from './api';
import type { AccountDto, HealthDto, MatchSummary } from './contract';
import {
  DEFAULT_PLATFORM, PLATFORMS, QUEUES, cs, finalItems, fmtClock, fmtWhen, isPlatform, kda, kdaRatio,
  parseRiotId, platformLabel, queueName, trinket, type PlatformId,
} from './riot';
import { ApiErrorState, ChampById, ItemById, MeasuredHelp, champName } from './parts';
import { useApp } from '@/state/app';
import './match.css';

const PAGE = 10;
const STORE = 'gv.match.platform';
const loadPlatform = (): PlatformId => { try { const v = localStorage.getItem(STORE); return isPlatform(v) ? v : DEFAULT_PLATFORM; } catch { return DEFAULT_PLATFORM; } };
const savePlatform = (v: PlatformId) => { try { localStorage.setItem(STORE, v); } catch { /* private mode */ } };

type Row = { id: string; state: 'loading' } | { id: string; state: 'error'; error: ApiError } | { id: string; state: 'ok'; data: MatchSummary };

export default function MatchSearchPage() {
  const { params, set } = useQuery();
  const navigate = useNavigate();
  const q = params.get('id') ?? '';
  const pfParam = params.get('pf');
  const platform: PlatformId = isPlatform(pfParam) ? pfParam : loadPlatform();
  const [text, setText] = useState(q);
  const [pf, setPf] = useState<PlatformId>(platform);
  const [formError, setFormError] = useState<string | null>(null);
  useEffect(() => { setText(q); }, [q]);
  useEffect(() => { setPf(platform); }, [platform]);

  useMeta({ title: q ? `${q} — match analysis` : 'Match analysis — what each item did in your game', description: 'Look up a Riot ID, pick a recent Summoner’s Rift game and see what each item contributed: Riot’s measured damage, mitigation and healing, split per item by our estimate.', noindex: !!q });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = parseRiotId(text);
    if ('error' in r) { setFormError(r.error); return; }
    setFormError(null);
    savePlatform(pf);
    const id = `${r.gameName}#${r.tagLine}`;
    if (id === q && pf === platform) { setRetryKey((k) => k + 1); return; }
    set({ id, pf }, { push: true });
  };

  // ── account + id list ──
  const [retryKey, setRetryKey] = useState(0);
  const [account, setAccount] = useState<AccountDto | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState<'idle' | 'loading' | 'end'>('idle');
  const [moreError, setMoreError] = useState<ApiError | null>(null);
  const parsed = useMemo(() => (q ? parseRiotId(q) : null), [q]);

  useEffect(() => {
    setAccount(null); setIds([]); setError(null); setMore('idle'); setMoreError(null);
    if (!parsed || 'error' in parsed) return;
    const ac = new AbortController();
    setLoading(true);
    (async () => {
      try {
        const acc = await api.account(platform, parsed.gameName, parsed.tagLine, ac.signal);
        const list = await api.matchIds(platform, acc.puuid, 0, PAGE, ac.signal);
        setAccount(acc); setIds(list.ids); setMore(list.ids.length < PAGE ? 'end' : 'idle');
      } catch (e) {
        if (!isAbort(e)) setError(e instanceof ApiError ? e : new ApiError('server', String(e)));
      } finally { if (!ac.signal.aborted) setLoading(false); }
    })();
    return () => ac.abort();
  }, [parsed, platform, retryKey]);

  const loadMore = useCallback(async () => {
    if (!account) return;
    setMore('loading'); setMoreError(null);
    try {
      const list = await api.matchIds(platform, account.puuid, ids.length, PAGE);
      const fresh = list.ids.filter((id) => !ids.includes(id));
      setIds((prev) => [...prev, ...fresh]);
      setMore(list.ids.length < PAGE || !fresh.length ? 'end' : 'idle');
    } catch (e) { setMoreError(e instanceof ApiError ? e : new ApiError('server', String(e))); setMore('idle'); }
  }, [account, ids, platform]);

  // ── one match download per row, three at a time ──
  const [rows, setRows] = useState<Record<string, Row>>({});
  const run = useRef(limiter(3));
  const started = useRef(new Set<string>());
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    for (const id of ids) {
      if (started.current.has(id)) continue;
      started.current.add(id);
      setRows((r) => ({ ...r, [id]: { id, state: 'loading' } }));
      run.current(() => api.summary(id)).then(
        (data) => { if (mounted.current) setRows((r) => ({ ...r, [id]: { id, state: 'ok', data } })); },
        (e) => { if (mounted.current) setRows((r) => ({ ...r, [id]: { id, state: 'error', error: e instanceof ApiError ? e : new ApiError('server', String(e)) } })); },
      );
    }
  }, [ids, rows]);
  const retryRow = (id: string) => { started.current.delete(id); setRows((r) => { const next = { ...r }; delete next[id]; return next; }); };

  // Public health check: say up front when the Riot key is missing or rejected (before anyone searches).
  const [health, setHealth] = useState<HealthDto | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    api.health(ac.signal).then(setHealth, () => { /* no notice when the health check itself fails */ });
    return () => ac.abort();
  }, []);
  const keyDown = health?.keyStatus === 'rejected' || health?.keyStatus === 'missing' || health?.keyConfigured === false;

  const riotIdText = parsed && !('error' in parsed) ? `${parsed.gameName}#${parsed.tagLine}` : q;
  const showList = !!account && !error;

  return (
    <div className="page mpage">
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">Workbench</Link><span aria-hidden>/</span><span aria-current="page">Match analysis</span></nav>
        <header className="mhead">
          <div className="eyebrow">Match analysis <span className="tag" data-testid="private-beta">private beta</span></div>
          <h1 className="mhead__title">What did each item do in your game?</h1>
          <p className="mhead__lede muted">Look up a Riot ID and pick a recent Summoner’s Rift game. You get Riot’s measured damage, mitigation and healing for the game — and our estimate of how much of each came from the items you bought.</p>
          <div className="mhead__legend"><MeasuredHelp /></div>
        </header>

        <form className="msearch" role="search" aria-label="Find a player" onSubmit={submit} noValidate>
          <label className="msearch__pf">
            <span className="sr-only">Region</span>
            <select className="dselect" value={pf} onChange={(e) => { const v = e.target.value as PlatformId; setPf(v); savePlatform(v); }} data-testid="platform">
              {PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.label} — {p.name}</option>)}
            </select>
          </label>
          <label className="msearch__id">
            <span className="sr-only">Riot ID</span>
            <input className="input" type="search" value={text} onChange={(e) => { setText(e.target.value); setFormError(null); }} placeholder="Name#TAG" autoComplete="off" spellCheck={false} enterKeyHint="search"
              aria-invalid={!!formError} aria-describedby="riotid-help" data-testid="riot-id" autoFocus={!q} />
          </label>
          <button type="submit" className="btn btn--primary msearch__go" data-testid="search-go">Find games</button>
          <p id="riotid-help" className={cx('msearch__help small', formError ? 'is-error' : 'muted')} role={formError ? 'alert' : undefined} data-testid="riot-id-help">
            {formError ?? 'Your Riot ID is your name plus the tag after # (shown under your name in the client). Region is remembered on this device.'}
          </p>
        </form>

        {keyDown && !error && (
          <p className="mkeynote" role="status" data-testid="key-notice">
            <strong>Match data unavailable: {health?.keyStatus === 'rejected' ? 'Riot key expired' : 'no Riot key configured'}.</strong> Riot’s development keys expire every 24 hours and are renewed by hand — searches will fail until then. Games already looked up may still open.
          </p>
        )}

        {loading && <GameListSkeleton />}
        {error && <ApiErrorState error={error} onRetry={() => setRetryKey((k) => k + 1)} what={{ kind: 'account', riotId: riotIdText, platform: platformLabel(platform) }} />}

        {showList && (
          <section className="mgames" aria-label={`Recent games of ${account.gameName}#${account.tagLine}`}>
            <div className="section-label"><h2>Recent games · <span className="mgames__who">{account.gameName}<span className="faint">#{account.tagLine}</span></span></h2><span className="section-label__aside">{platformLabel(platform)} · Summoner’s Rift only</span></div>
            {ids.length === 0 ? (
              <div className="empty" role="status" data-testid="state-no-games">
                <p className="empty__title">No Summoner’s Rift games found</p>
                <p className="empty__body">We list Ranked, Draft, Blind, Swiftplay and Quickplay games on Summoner’s Rift. ARAM, Arena and custom games are not analysed — and Riot only lists games from the region you picked ({platformLabel(platform)}).</p>
              </div>
            ) : (
              <ol className="mgames__list" data-testid="game-list">
                {ids.map((id) => <GameRow key={id} row={rows[id] ?? { id, state: 'loading' }} puuid={account.puuid} onRetry={() => retryRow(id)} back={`id=${encodeURIComponent(riotIdText)}&pf=${platform}`} onOpen={(href) => navigate(href)} />)}
              </ol>
            )}
            {ids.length > 0 && (
              <div className="mgames__more">
                {moreError && <span className="small is-error" role="alert">{moreError.kind === 'busy' ? 'Riot is busy — try again in a few seconds.' : moreError.message}</span>}
                {more === 'end'
                  ? <span className="muted small" data-testid="list-end">That is every game Riot lists for this player here.</span>
                  : <button type="button" className="btn" onClick={loadMore} disabled={more === 'loading'} data-testid="load-more">{more === 'loading' ? 'Loading…' : 'Load more games'}</button>}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function GameListSkeleton() {
  return (
    <div className="mgames__list" aria-busy="true" aria-label="Loading games">
      {Array.from({ length: 5 }, (_, i) => <div key={i} className="mgame mgame--skel"><Skeleton w={44} h={44} /><Skeleton w="30%" /><Skeleton w="18%" /><Skeleton w="24%" /></div>)}
    </div>
  );
}

function GameRow({ row, puuid, onRetry, back, onOpen }: { row: Row; puuid: string; onRetry: () => void; back: string; onOpen: (href: string) => void }) {
  const { view } = useApp();
  if (row.state === 'loading') return <li className="mgame mgame--skel" aria-busy="true" data-testid="game-row-loading"><Skeleton w={44} h={44} /><Skeleton w="30%" /><Skeleton w="18%" /><Skeleton w="24%" /></li>;
  if (row.state === 'error') return (
    <li className="mgame mgame--error" data-testid="game-row-error">
      <span className="small">Game {row.id} could not be loaded{row.error.kind === 'busy' ? ' — Riot is busy' : ''}.</span>
      <button type="button" className="btn btn--sm" onClick={onRetry}>Retry</button>
    </li>
  );
  const m = row.data;
  const p = m.participants.find((x) => x.puuid === puuid);
  if (!p || !(m.queueId in QUEUES)) return null;
  const sec = m.gameDuration > 100_000 ? Math.round(m.gameDuration / 1000) : m.gameDuration;
  const result = sec < 300 ? 'remake' : p.win ? 'win' : 'loss';
  const href = `/match/${encodeURIComponent(m.matchId || row.id)}?p=${p.participantId}&${back}`;
  return (
    <li className={cx('mgame', `is-${result}`)} data-testid="game-row" data-result={result}>
      <span className="mgame__result" aria-hidden />
      <span className="mgame__champ"><ChampById name={p.championName} size={44} /></span>
      <span className="mgame__meta">
        <Link className="mgame__link" to={href} onClick={(e) => { e.preventDefault(); onOpen(href); }} data-testid="game-open">
          <strong>{champName(view, p.championName)}</strong> <span className={`mgame__res mgame__res--${result}`}>{result === 'win' ? 'Victory' : result === 'loss' ? 'Defeat' : 'Remake'}</span>
        </Link>
        <span className="small muted">{queueName(m.queueId)} · {fmtWhen(m.gameCreation)} · <span className="num">{fmtClock(sec)}</span></span>
      </span>
      <span className="mgame__kda"><span className="num">{kda(p)}</span><span className="small muted"><span className="num">{kdaRatio(p)}</span>{kdaRatio(p) !== 'Perfect' && ' KDA'} · <span className="num">{cs(p)}</span> CS</span></span>
      <span className="mgame__items" aria-label="Final items">{finalItems(p).map((id, i) => <ItemById key={i} id={id} size={26} drawer={false} />)}<ItemById id={trinket(p)} size={26} className="mitem--trinket" drawer={false} /></span>
    </li>
  );
}
