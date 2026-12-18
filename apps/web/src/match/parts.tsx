/** Shared pieces of the match pages: states, labels, the measured-vs-estimated legend, the method popover. */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChampIcon, ItemIcon } from '@/components/ui';
import { Help } from '@/components/Popover';
import { useApp } from '@/state/app';
import { useQuery } from '@/state/url';
import { cx, fmtGold } from '@/lib/format';
import { api, type ApiError } from './api';
import type { DamageByType } from './contract';

export const Measured = ({ title = 'Measured — Riot’s own number for this game' }: { title?: string }) =>
  <span className="tag tag--measured" title={title} data-testid="tag-measured">measured</span>;
export const Estimate = ({ title = 'Estimate — our split of Riot’s measured total; the method is one click away' }: { title?: string }) =>
  <abbr className="est" title={title} aria-label="estimate" data-testid="tag-estimate">est.</abbr>;

export const dsum = (d: DamageByType): number => d.physical + d.magic + d.true;
export const fmtN = (v: number): string => fmtGold(v);

/** Item icon by id, also for items that are not in the current data (old patches). */
/** Item icon by id, also for items that are not in the current data (old patches). Items in the data open the drawer. */
export function ItemById({ id, size = 28, className, drawer = true }: { id: number; size?: number; className?: string; drawer?: boolean }) {
  const { view } = useApp();
  const { set } = useQuery();
  if (!id) return <span className={cx('mslot', className)} style={{ width: size, height: size }} aria-hidden />;
  const it = view.itemById.get(id);
  const icon = <ItemIcon item={it ?? { iconUrl: `${import.meta.env.BASE_URL}img/item/${id}.png`, name: `#${id}` }} size={size} />;
  if (!it || !drawer) return <span className={cx('mitem', className)} title={it?.name ?? `Item ${id} (not in the current item data)`}>{icon}</span>;
  return <button type="button" className={cx('mitem mitem--btn', className)} title={`${it.name} — open the item`} aria-label={`${it.name}: open the item`} onClick={(e) => { e.stopPropagation(); set({ item: id }, { push: true }); }} data-testid="match-item">{icon}</button>;
}

export function ChampById({ name, size = 32, className }: { name: string; size?: number; className?: string }) {
  const { view } = useApp();
  const kit = view.kitById.get(name) ?? view.kits.find((k) => k.name.toLowerCase() === name.toLowerCase());
  return <ChampIcon kit={kit ?? ({ id: name, name } as never)} size={size} className={className} />;
}
export function champName(view: ReturnType<typeof useApp>['view'], name: string): string {
  return (view.kitById.get(name) ?? view.kits.find((k) => k.name.toLowerCase() === name.toLowerCase()))?.name ?? name;
}

/** SPEC-match §0 behind a labelled (?) on every match page: “Measured vs estimate”. */
export function MeasuredHelp() {
  return (
    <span className="mlegend-help" data-testid="measured-help">
      <span className="mlegend-line" data-testid="measured-line"><Measured /> = Riot’s numbers · <Estimate /> = our split</span>
      <Help title="Measured vs estimate" label="Measured vs estimate" testid="measured" align="left"><MeasuredLegend /></Help>
    </span>
  );
}

/** SPEC-match §0. */
export function MeasuredLegend({ compact }: { compact?: boolean }) {
  return (
    <section className={cx('mlegend', compact && 'mlegend--compact')} aria-label="What is measured and what is estimated" data-testid="measured-legend">
      <div className="mlegend__col">
        <p className="mlegend__head"><Measured /> Riot’s numbers</p>
        <p>Every total (damage to champions and taken by type, healing, shielding, damage mitigated), the per-minute curves, when each item was bought and sold, and item-active damage named in death recaps (a lower bound — recaps only cover the moments before a death).</p>
      </div>
      <div className="mlegend__col">
        <p className="mlegend__head"><Estimate /> our split</p>
        <p>Riot never says how much of that came from each item. We split the <em>measured</em> totals between your items and your base stats and kit with the same model as the rest of Gold Value — the split never adds damage you did not deal.</p>
      </div>
    </section>
  );
}

/** The method popover: the shared Help (?) with words after the mark. */
export function MethodPopover({ label = 'How is this estimated?', title, children, testid = 'method' }: { label?: ReactNode; title: string; children: ReactNode; testid?: string }) {
  return <Help title={title} label={label} testid={testid}>{children}</Help>;
}

/** The error states of the match API (SPEC-match §3). `what` names the thing that was looked up. */
export function ApiErrorState({ error, onRetry, what }: { error: ApiError; onRetry: () => void; what: { kind: 'account'; riotId: string; platform: string } | { kind: 'match' } | { kind: 'list' } }) {
  const [left, setLeft] = useState(error.kind === 'busy' ? error.retryAfter ?? 5 : 0);
  useEffect(() => {
    if (error.kind !== 'busy') return;
    setLeft(error.retryAfter ?? 5);
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [error]);
  useEffect(() => { if (error.kind === 'busy' && left <= 0) onRetry(); }, [left, error.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  // Private beta: after signing in at /api/login (another tab), coming back to this tab retries by itself.
  useEffect(() => {
    if (error.kind !== 'private') return;
    let last = 0;
    const back = () => { if (document.visibilityState === 'visible' && Date.now() - last > 1500) { last = Date.now(); onRetry(); } };
    window.addEventListener('focus', back);
    document.addEventListener('visibilitychange', back);
    return () => { window.removeEventListener('focus', back); document.removeEventListener('visibilitychange', back); };
  }, [error]); // eslint-disable-line react-hooks/exhaustive-deps

  const box = (title: string, body: ReactNode, actions: ReactNode, tone: 'info' | 'error' = 'error') => (
    <div className={cx('empty mstate', tone === 'error' && 'empty--error')} role={tone === 'error' ? 'alert' : 'status'} data-testid={`state-${error.kind}`}>
      <p className="empty__title">{title}</p>
      <div className="empty__body">{body}</div>
      <p className="mstate__actions">{actions}</p>
    </div>
  );
  const retry = <button type="button" className="btn btn--primary" onClick={onRetry}>Try again</button>;
  switch (error.kind) {
    case 'private':
      return box('Match analysis is in private testing', (
        <>
          <p>Riot allows a public site to use its match data only with a production API key. Ours is pending approval, so for now the match pages are open to testers only.</p>
          <p>The owner can sign in: the link opens the sign-in in a new tab, where the browser asks for the login (that prompt is the browser’s own). Come back to this tab afterwards — it tries again by itself.</p>
          <p>Everything else on Gold Value — item values, the workbench, champion damage — is open to everyone.</p>
        </>
      ), <>
        <a className="btn btn--primary" href={api.loginUrl} target="_blank" rel="noopener" data-testid="signin">Sign in (owner only)</a>
        <button type="button" className="btn" onClick={onRetry} data-testid="private-retry">Try again</button>
        <Link className="btn btn--ghost" to="/items">Browse item values</Link>
      </>, 'info');
    case 'key':
      return box('Riot data is unavailable right now', (
        <p>{error.code === 'api_unavailable'
          ? 'The match service is not running at the moment.'
          : error.code === 'key_missing' ? 'The server has no Riot API key configured.'
          : 'The server’s Riot API key was rejected — development keys expire every 24 hours and are renewed by hand.'} Games that were already looked up may still open. Please try again later.</p>
      ), retry);
    case 'unsupported':
      return box('Not a Summoner’s Rift game', <p>Only Ranked, Draft, Blind, Swiftplay and Quickplay games on Summoner’s Rift are analysed.</p>, <Link className="btn" to="/match">Search a Riot ID</Link>, 'info');
    case 'busy':
      return box('Riot is busy', (
        <p>Riot limits how many requests we may make per second. {left > 0 ? <>Trying again in <span className="num" data-testid="retry-countdown">{left}</span> s…</> : 'Trying again…'}</p>
      ), <button type="button" className="btn btn--primary" onClick={onRetry}>Try now</button>, 'info');
    case 'notFound':
      if (what.kind === 'account') return box(`No player called ${what.riotId} on ${what.platform}`, (
        <p>Check the spelling and the tag after #. Riot IDs are global, but games are stored per region — if the player plays elsewhere, pick that region.</p>
      ), null, 'info');
      if (what.kind === 'match') return box('This game was not found', <p>Riot has no game with this id in that region, or it is too old to be listed.</p>, <Link className="btn" to="/match">Search a Riot ID</Link>, 'info');
      return box('Not found', <p>{error.message}</p>, retry);
    case 'badRequest':
      return box('That did not work', <p>{error.message}</p>, null, 'info');
    default:
      return box(error.kind === 'network' ? 'No connection to the match server' : 'The match server had a problem', <p>{error.message}</p>, retry);
  }
}

/** Horizontal stacked bar by damage type. `scale` = the value that fills 100%. */
export function TypeBar({ d, scale, className, label }: { d: DamageByType; scale: number; className?: string; label?: string }) {
  const pct = (v: number) => (scale > 0 ? Math.max(0, (v / scale) * 100) : 0);
  return (
    <span className={cx('mbar', className)} role="img" aria-label={label ?? `${fmtN(d.physical)} physical, ${fmtN(d.magic)} magic, ${fmtN(d.true)} true`}>
      {(['physical', 'magic', 'true'] as const).map((t) => d[t] > 0 && <span key={t} className={`mbar__seg dt-bg-${t}`} style={{ width: `${pct(d[t])}%` }} />)}
    </span>
  );
}

export function TypeSplit({ d }: { d: DamageByType }) {
  const parts = (['physical', 'magic', 'true'] as const).filter((t) => d[t] > 0);
  if (!parts.length) return <span className="faint">—</span>;
  return <span className="mtypes">{parts.map((t) => <span key={t} className={`dt-${t}`}><span className="num">{fmtN(d[t])}</span> {t === 'physical' ? 'phys' : t}</span>)}</span>;
}
