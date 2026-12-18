import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, NavLink, Link, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from '@/state/app';
import { carriedSearch, useQuery } from '@/state/url';
import { showToast } from '@/state/toast';
import { ChampionPicker } from '@/components/ChampionPicker';
import { ItemDrawer } from '@/components/ItemDrawer';
import { ToastHost } from '@/components/Toast';
import { Skeleton, useHotkey } from '@/components/ui';
import { openChampionPicker } from '@/state/ui';
import { cx } from '@/lib/format';
import { useExpert } from '@/state/expert';
import { BuildRedirect, ChampionDamageRedirect, DummyRedirect, MethodologyRedirect, RootRoute, WorkbenchRedirect } from '@/pages/Redirects';
import { CustomAssumptionsChip, ExpertSwitch } from '@/components/ExpertSwitch';

const TablePage = lazy(() => import('@/pages/TablePage'));
const ItemPage = lazy(() => import('@/pages/ItemPage'));
const ChampionPage = lazy(() => import('@/pages/ChampionPage'));
const GuidePage = lazy(() => import('@/guide/GuidePage'));
const SmitePage = lazy(() => import('@/smite/SmitePage'));
const NotFound = lazy(() => import('@/pages/NotFound'));
const MatchSearchPage = lazy(() => import('@/match/MatchSearchPage'));
const MatchPage = lazy(() => import('@/match/MatchPage'));

const RIOT = 'Gold Value isn’t endorsed by Riot Games and doesn’t reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.';

export function App() {
  return (
    <BrowserRouter>
      <ErrorBoundary>
        <AppProvider fallback={({ error, retry }) => <BootScreen error={error} retry={retry} />}>
          <Shell />
        </AppProvider>
      </ErrorBoundary>
    </BrowserRouter>
  );
}

const NAV = [
  { to: '/', label: 'Workbench', short: 'Workbench', end: true },
  { to: '/items', label: 'Items', short: 'Items', end: false },
  { to: '/match', label: 'Matches', short: 'Matches', end: false },
  { to: '/guide', label: 'Guide', short: 'Guide', end: false },
];

function Wordmark() {
  return <span className="wordmark"><span className="wordmark__coin" aria-hidden /><span>Gold</span><span className="wordmark__b">Value</span></span>;
}

function Shell() {
  const { view } = useApp();
  const { params } = useQuery();
  const loc = useLocation();
  const search = carriedSearch(params);

  // New page → top of the page (query-only changes never scroll).
  useEffect(() => { if (!loc.hash) window.scrollTo(0, 0); }, [loc.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const copy = async () => {
    try { await navigator.clipboard.writeText(location.href); showToast('Link copied — it opens this exact view'); }
    catch { showToast('Could not copy. The address bar always holds the shareable link.'); }
  };

  const expert = useExpert();
  // C picks a champion everywhere (the picker writes `champ`).
  useHotkey('c', (e) => { e.preventDefault(); openChampionPicker(); });
  return (
    <div className={cx('app', !expert && 'app--simple')}>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <div className="wrap topbar__inner">
          <Link className="topbar__brand" to={{ pathname: '/', search }} aria-label="Gold Value — workbench"><Wordmark /></Link>
          <nav className="topnav" aria-label="Main">
            {NAV.map((n) => <NavLink key={n.to} to={{ pathname: n.to, search }} end={n.end} className={({ isActive }) => cx('topnav__link', isActive && 'is-active')}><span className="topnav__full">{n.label}</span><span className="topnav__short">{n.short}</span></NavLink>)}
          </nav>
          <div className="topbar__right">
            
            <ExpertSwitch />
            <span className="topbar__patch num">Patch {view.patch}</span>
            <button type="button" className="btn btn--sm" onClick={copy}>Copy link</button>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <CustomAssumptionsChip />
        <ErrorBoundary key={loc.pathname}>
          <Suspense fallback={<PageSkeleton />}>
            <Routes>
              <Route path="/" element={<RootRoute />} />
              <Route path="/items" element={<TablePage />} />
              <Route path="/workbench" element={<WorkbenchRedirect />} />
              <Route path="/build" element={<BuildRedirect />} />
              <Route path="/dummy" element={<DummyRedirect />} />
              <Route path="/items/:id" element={<ItemPage />} />
              <Route path="/champions/:id" element={<ChampionPage />} />
              <Route path="/champions/:id/damage" element={<ChampionDamageRedirect />} />
              <Route path="/match" element={<MatchSearchPage />} />
              <Route path="/match/:matchId" element={<MatchPage />} />
              <Route path="/guide" element={<GuidePage />} />
              <Route path="/smite" element={<SmitePage />} />
              <Route path="/methodology" element={<MethodologyRedirect />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      <footer className="footer">
        <div className="wrap">
          <p className="footer__row"><Wordmark /><span className="num">Patch {view.patch}</span><span>{view.items.length} items · {view.kits.length} champions</span><Link to={{ pathname: '/guide', search }}>Guide</Link><Link to={{ pathname: '/guide', search, hash: '#known-limitations' }} className="footer__beta" data-testid="beta">Beta: a model, not match data — known limitations</Link></p>
          <p className="footer__legal">{RIOT}</p>
        </div>
      </footer>
      <nav className="bottomnav" aria-label="Main">
        {NAV.map((n) => <NavLink key={n.to} to={{ pathname: n.to, search }} end={n.end} className={({ isActive }) => cx('bottomnav__link', isActive && 'is-active')}>{n.short}</NavLink>)}
      </nav>
      <ItemDrawer />
      <ChampionPicker />
      <ToastHost />
    </div>
  );
}

function PageSkeleton() {
  return (
    <div className="page" aria-busy="true" aria-label="Loading">
      <div className="wrap skeleton-page">
        <Skeleton w={160} h={12} /><Skeleton w="46%" h={28} />
        {Array.from({ length: 12 }, (_, i) => <div className="skeleton-row" key={i}><Skeleton w={32} h={32} /><Skeleton w={`${30 + ((i * 37) % 30)}%`} /><Skeleton w={60} /><Skeleton w={60} /><Skeleton w={120} /></div>)}
      </div>
    </div>
  );
}

/** Shown while the app data and engine load, and when that fails. Same chrome, fixed sizes — no layout jump. */
function BootScreen({ error, retry }: { error?: string; retry: () => void }) {
  return (
    <div className="app">
      <header className="topbar"><div className="wrap topbar__inner"><span className="topbar__brand"><Wordmark /></span></div></header>
      <main id="main">
        {error ? (
          <div className="page"><div className="wrap">
            <div className="empty empty--error" role="alert">
              <p className="empty__title">The item data could not be loaded</p>
              <p className="empty__body">{error}</p>
              <button type="button" className="btn btn--primary" onClick={retry}>Try again</button>
            </div>
          </div></div>
        ) : <PageSkeleton />}
      </main>
      <footer className="footer"><div className="wrap"><p className="footer__legal">{RIOT}</p></div></footer>
    </div>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="page"><div className="wrap">
        <div className="empty empty--error" role="alert">
          <p className="empty__title">Something went wrong on this page</p>
          <p className="empty__body">{this.state.error.message}</p>
          <p><button type="button" className="btn btn--primary" onClick={() => this.setState({ error: null })}>Try again</button> <a className="btn" href="/items">Go to all items</a></p>
        </div>
      </div></div>
    );
  }
}
