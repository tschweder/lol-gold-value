import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { loadEngine, type AppData, type ChampionKit, type Engine, type EvalContext, type RunePage, type Scenario } from '@/engine';
import { decodePage } from '@/runes/model';
import { buildView, scenarioAt, type AppView } from '@/engine/view';
import { GRADES, parseGrade, parseIds, useQuery, useTunables, type GradeMode } from './url';
import { clamp } from '@/lib/format';

export interface AppState { view: AppView; engine: Engine; data: AppData }
const AppCtx = createContext<AppState | null>(null);

type Boot = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; app: AppState };

export function AppProvider({ children, fallback }: { children: ReactNode; fallback: (state: { error?: string; retry: () => void }) => ReactNode }) {
  const [boot, setBoot] = useState<Boot>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setBoot({ status: 'loading' });
    loadEngine().then(
      (b) => { if (alive) setBoot({ status: 'ready', app: { view: buildView(b.data), engine: b.engine, data: b.data } }); },
      (err: unknown) => { if (alive) setBoot({ status: 'error', message: err instanceof Error ? err.message : String(err) }); },
    );
    return () => { alive = false; };
  }, [attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  if (boot.status !== 'ready') return <>{fallback({ error: boot.status === 'error' ? boot.message : undefined, retry })}</>;
  return <AppCtx.Provider value={boot.app}>{children}</AppCtx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(AppCtx);
  if (!v) throw new Error('useApp outside <AppProvider>');
  return v;
}

export interface Ctx {
  championId?: string; kit?: ChampionKit;
  scenarioId: string; phase: string; target: string; scenario: Scenario;
  /**
   * On the build page the stage follows the build's cost unless the user picked one. The ENGINE picks it
   * (`matchStageToBuild`; `scenario` is then the stage the engine reports for the build), never the UI.
   */
  phaseAuto: boolean; autoPhaseAvailable: boolean; buildCost: number;
  level: number; levelOverridden: boolean;
  grade: GradeMode;
  /**
   * Playstyle (only with a champion): how much of the champion's job is damage rather than staying alive.
   * `share` is what is in effect (the default unless overridden), `neutral` = no role weighting at all.
   */
  playstyle: { share: number; defaultShare: number; basis: string; isDefault: boolean; neutral: boolean } | null;
  /** tunable overrides from the URL, with stale keys dropped and values clamped to the model's range */
  tunables: Record<number, Record<string, number>>;
  /** rune tunable overrides (by rune id), stale keys dropped, clamped */
  runeTunables: Record<number, Record<string, number>>;
  /**
   * The rune page (champion mode only; generic mode is rune-less). `source`: 'default' = the champion's recommended
   * page (URL has no rp), 'request' = a page from the URL, 'none' = no runes. `page` is what is counted (null = none).
   */
  runes: RuneState | null;
  /** ready to hand to the engine */
  evalCtx: EvalContext;
}

/** The rune page for a champion from the URL's `rp` (absent = the champion's default page). Null without rune data. */
export function runeStateFor(view: AppView, engine: Engine, championId: string, rpRaw: string | null): RuneState | null {
  if (!view.runes) return null;
  const defaultPage = engine.defaultRunePage?.(championId) ?? null;
  const explicit = rpRaw && rpRaw !== 'none' ? decodePage(view.runes, rpRaw) : null;
  const page = rpRaw === 'none' ? null : explicit ?? defaultPage;
  return { page, source: rpRaw === 'none' ? 'none' : explicit ? 'request' : 'default', defaultPage, problems: page ? engine.runePageProblems?.(page) ?? [] : [] };
}
export const runeSpecOf = (r: RuneState) => (r.source === 'none' ? 'none' as const : r.source === 'request' && r.page ? r.page : 'default' as const);

export interface RuneState { page: RunePage | null; source: 'default' | 'request' | 'none'; defaultPage: RunePage | null; problems: string[] }

/** The shared evaluation context, derived from the query string (and, for the auto phase, the build). */
export function useCtx(): Ctx {
  const { view, engine } = useApp();
  const { params } = useQuery();
  const { pathname } = useLocation();
  const champ = params.get('champ') ?? undefined;
  const scn = params.get('scn');
  const lvlRaw = params.get('lvl');
  const g = params.get('g');
  const itemsRaw = params.get('items');
  const playRaw = params.get('play');
  const rawTunables = useTunables(params);
  const rawRuneTunables = useTunables(params, 'rt');
  const rpRaw = params.get('rp');
  // The stage follows the build's cost where a build is the subject (the workbench).
  const onBuild = pathname === '/';

  // Stale URL state (renamed or removed tunables, out-of-range values) is ignored, never an error.
  const tunables = useMemo(() => {
    const out: Record<number, Record<string, number>> = {};
    for (const [id, vals] of Object.entries(rawTunables)) {
      const defs = view.modelById.get(Number(id))?.tunables;
      if (!defs) continue;
      for (const [k, v] of Object.entries(vals)) {
        const t = defs[k];
        if (!t) continue;
        const c = clamp(v, t.min, t.max);
        if (c !== t.default) (out[Number(id)] ??= {})[k] = c;
      }
    }
    return out;
  }, [view, rawTunables]);

  const runeTunables = useMemo(() => {
    const out: Record<number, Record<string, number>> = {};
    for (const [id, vals] of Object.entries(rawRuneTunables)) {
      const defs = view.runeModelById.get(Number(id))?.tunables;
      if (!defs) continue;
      for (const [k, v] of Object.entries(vals)) {
        const t = defs[k];
        if (!t) continue;
        const c = clamp(v, t.min, t.max);
        if (c !== t.default) (out[Number(id)] ??= {})[k] = c;
      }
    }
    return out;
  }, [view, rawRuneTunables]);

  const buildIds = useMemo(() => parseIds(itemsRaw).filter((id) => view.itemById.has(id)).slice(0, 6), [view, itemsRaw]);
  const buildCost = useMemo(() => buildIds.reduce((s, id) => s + (view.itemById.get(id)?.cost ?? 0), 0), [view, buildIds]);

  return useMemo(() => {
    const kit = champ ? view.kitById.get(champ) : undefined;
    const [defPhase, defTarget] = view.defaultScenarioId.split('-');
    const [phaseRaw, targetRaw] = (scn ?? '').split('-');
    const target = view.targets.some((t) => t.id === targetRaw) ? targetRaw : defTarget;
    const manual = view.phases.some((p) => p.id === phaseRaw);
    const phaseAuto = !manual && onBuild;
    let phase = manual ? phaseRaw : defPhase;
    if (phaseAuto) {
      // Ask the engine which stage it judges this build at, so the label, the level, the class medians and the
      // valuation itself all use the same one.
      try {
        const base = view.scenarioById.get(`${defPhase}-${target}`) ?? view.scenarioById.get(view.defaultScenarioId)!;
        const matched = engine.valueBuild(buildIds, { scenario: base, matchStageToBuild: true }).stage?.scenarioId ?? engine.stageForCost(buildCost, base).id;
        const p = matched.split('-')[0];
        if (view.phases.some((x) => x.id === p)) phase = p;
      } catch { /* keep the default stage */ }
    }
    const scenarioId = view.scenarioById.has(`${phase}-${target}`) ? `${phase}-${target}` : view.defaultScenarioId;
    const preset = view.scenarioById.get(scenarioId)!;
    const lvlN = lvlRaw ? clamp(Math.round(Number(lvlRaw)) || preset.level, 1, 18) : preset.level;
    const scenario = scenarioAt(view, scenarioId, lvlN);
    const grade = parseGrade(g);
    let playstyle: Ctx['playstyle'] = null;
    if (kit) {
      let defaultShare = 0.5; let basis = '';
      try { const p = engine.championProfile(kit.id, scenario); defaultShare = p.offenseShareDefault; basis = p.offenseShareBasis; } catch { /* keep the neutral midpoint */ }
      const neutral = playRaw === 'neutral';
      const n = playRaw !== null && !neutral && playRaw !== '' && Number.isFinite(Number(playRaw)) ? clamp(Number(playRaw), 0, 100) / 100 : null;
      const isDefault = !neutral && (n === null || Math.abs(n - defaultShare) < 0.005);
      playstyle = { share: isDefault || n === null ? defaultShare : n, defaultShare, basis, isDefault, neutral };
    }
    const runes = kit ? runeStateFor(view, engine, kit.id, rpRaw) : null;
    const evalCtx: EvalContext = {
      scenario, tunables, ...(grade !== 'all' ? { gradeFilter: GRADES[grade] } : {}), ...(kit ? { championId: kit.id } : {}),
      ...(playstyle?.neutral ? { offenseShare: 'neutral' as const } : playstyle && !playstyle.isDefault ? { offenseShare: playstyle.share } : {}),
      ...(phaseAuto ? { matchStageToBuild: true } : {}),
      ...(runes ? { runes: runeSpecOf(runes) } : {}),
      ...(runes && Object.keys(runeTunables).length ? { runeTunables } : {}),
    };
    return {
      championId: kit?.id, kit, scenarioId, phase, target, scenario,
      phaseAuto, autoPhaseAvailable: onBuild, buildCost,
      level: lvlN, levelOverridden: lvlN !== preset.level, grade, playstyle, tunables, runeTunables, runes, evalCtx,
    };
  }, [view, engine, champ, scn, lvlRaw, g, playRaw, tunables, runeTunables, rpRaw, onBuild, buildCost, buildIds]);
}
