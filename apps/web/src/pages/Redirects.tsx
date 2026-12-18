/**
 * Old addresses → the workbench and the Items page (client-side, `replace`): every parameter is kept, so a shared
 * link opens the same loadout and the same numbers.
 *   /build?…                → /?…                         (tab=items becomes the default Value tab)
 *   /dummy?…                → /?tab=damage&…              (sec=abilities → dv=cast, sec=combo → dv=combo)
 *   /champions/:id/damage?… → /?champ=:id&tab=damage&dv=cast&…
 *   /?q|sort|dir|cls|stat|nr → /items?…                   (old item-table links)
 *   /workbench?…            → /?…                         (the preview address)
 *   /methodology#x          → /guide#x                    (the guide maps old anchors; nginx also 301s it)
 * The dummy and the champion damage page judged the fight at the stage you chose (default: mid game), never at the
 * build's auto stage: their redirects pin `scn` to that stage, so the old links show the same numbers.
 */
import { lazy } from 'react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import { useApp } from '@/state/app';
import type { AppView } from '@/engine/view';

const WorkbenchPage = lazy(() => import('@/workbench/WorkbenchPage'));
const TABLE_PARAMS = ['q', 'sort', 'dir', 'cls', 'stat', 'nr'];

const to = (pathname: string, q: URLSearchParams, hash = '') => ({ pathname, search: q.toString() ? `?${q}` : '', hash });

/** The stage the old non-build pages used: the phase in `scn` if one was chosen, else the default phase. */
function pinStage(view: AppView, q: URLSearchParams): void {
  const [defPhase, defTarget] = view.defaultScenarioId.split('-');
  const [phase, target] = (q.get('scn') ?? '').split('-');
  const t = view.targets.some((x) => x.id === target) ? target : defTarget;
  const p = view.phases.some((x) => x.id === phase) ? phase : defPhase;
  q.set('scn', `${p}-${t}`);
}

export function RootRoute() {
  const loc = useLocation();
  const q = new URLSearchParams(loc.search);
  if (TABLE_PARAMS.some((k) => q.has(k))) return <Navigate replace to={to('/items', q, loc.hash)} />;
  return <WorkbenchPage />;
}

export function WorkbenchRedirect() {
  const loc = useLocation();
  return <Navigate replace to={to('/', new URLSearchParams(loc.search), loc.hash)} />;
}

export function BuildRedirect() {
  const loc = useLocation();
  const q = new URLSearchParams(loc.search);
  if (q.get('tab') === 'items') q.delete('tab');
  return <Navigate replace to={to('/', q, loc.hash)} />;
}

export function DummyRedirect() {
  const { view } = useApp();
  const loc = useLocation();
  const q = new URLSearchParams(loc.search);
  const sec = q.get('sec');
  q.delete('sec');
  q.set('tab', 'damage');
  if (sec === 'abilities') q.set('dv', 'cast');
  else if (sec === 'combo') q.set('dv', 'combo');
  // the old page showed an example champion (Jinx) without a champion in the link
  if (!q.get('champ')) q.set('champ', 'Jinx');
  if (!q.has('items')) q.set('items', ''); // the old page counted no items unless the link had them
  pinStage(view, q);
  return <Navigate replace to={to('/', q, loc.hash)} />;
}

export function ChampionDamageRedirect() {
  const { view } = useApp();
  const { id = '' } = useParams();
  const loc = useLocation();
  const q = new URLSearchParams(loc.search);
  const kit = view.kitById.get(id) ?? view.kits.find((k) => k.id.toLowerCase() === id.toLowerCase());
  if (!kit) return <Navigate replace to={to(`/champions/${id}`, q)} />;
  q.set('champ', kit.id);
  q.set('tab', 'damage');
  if (!q.get('dv')) q.set('dv', 'cast');
  if (!q.has('items')) q.set('items', '');
  pinStage(view, q);
  return <Navigate replace to={to('/', q, loc.hash)} />;
}

export function MethodologyRedirect() {
  const loc = useLocation();
  return <Navigate replace to={to('/guide', new URLSearchParams(loc.search), loc.hash)} />;
}
