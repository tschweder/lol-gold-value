import { useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp, useCtx } from './app';
import { useQuery } from './url';

/**
 * Writes the scenario choice to the URL. The phase may be 'auto': on the build
 * page it then follows the build's cost; elsewhere it is the default phase.
 * Picking a phase snaps the level back to that phase's own level.
 */
export function useSetScenario() {
  const { view } = useApp();
  const ctx = useCtx();
  const { params, set } = useQuery();
  const { pathname } = useLocation();
  const onBuild = pathname === '/';
  const rawPhase = (params.get('scn') ?? '').split('-')[0];
  /** what the user chose, as opposed to what it resolves to (`ctx.phase`) */
  const phaseChoice: string = view.phases.some((p) => p.id === rawPhase) ? rawPhase : 'auto';

  const setScenario = useCallback((phase: string, target: string) => {
    const [defPhase, defTarget] = view.defaultScenarioId.split('-');
    let scn: string | null;
    if (phase === 'auto') scn = target === defTarget ? null : `auto-${target}`;
    else if (!onBuild && phase === defPhase && target === defTarget) scn = null;
    else scn = `${phase}-${target}`;
    set({ scn, ...(phase !== phaseChoice ? { lvl: null } : {}) });
  }, [view, onBuild, phaseChoice, set]);

  return { phaseChoice, setPhase: (phase: string) => setScenario(phase, ctx.target), setTarget: (target: string) => setScenario(phaseChoice, target), onBuild };
}
