/**
 * The played fight: one engine session per request (a new champion, level, items, runes or dummy resets it), a
 * clock that starts at the first input (idle time counts, as in the practice tool), requestAnimationFrame ticks that
 * call `advance(t)` while the fight runs, and the hits as short-lived floating numbers.
 *
 * "Watch the model play": the model fight's `actions` (simulateFight) are fed to the same session at their times, so
 * the replay deals exactly the model's damage; the clock stops at the model's fight length (any input then resumes
 * the fight from there, and any input during the replay takes over).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DamageCalcRequest } from '@/engine/damage';
import type { FightSimEvent } from '@/engine/fight';
import { useApp } from '@/state/app';
import { createFightSession, type ActionResult, type FightSessionState, type PlayerAction } from '@/engine/fightSession';

export interface Floater { id: number; value: number; type: FightSimEvent['damageType']; crit: boolean; x: number; y: number; born: number; what: string; procId?: string; kind?: FightSimEvent['kind']; e: FightSimEvent }
export interface ModelRun { actions: { t: number; action: PlayerAction }[]; end: number }

const FLOAT_MS = 800;

export function usePlaySession(req: DamageCalcRequest) {
  const { engine } = useApp();
  const key = useMemo(() => { const { combo: _c, ...rest } = req as DamageCalcRequest & { combo?: unknown }; void _c; return JSON.stringify(rest); }, [req]);
  const session = useMemo(() => {
    try { const r = JSON.parse(key); return createFightSession(engine, { ...r, resources: true }); } catch { return null; }
  }, [engine, key]);
  const [state, setState] = useState<FightSessionState | null>(() => session?.state() ?? null);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [log, setLog] = useState<FightSimEvent[]>([]);
  const [lastHit, setLastHit] = useState(0);
  const [started, setStarted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const t0 = useRef<number | null>(null);
  const pausedAt = useRef<number | null>(null);
  const queue = useRef<ModelRun['actions']>([]);
  const endAt = useRef<number | null>(null);
  const nextId = useRef(1);
  const raf = useRef(0);

  const now = () => (pausedAt.current !== null ? pausedAt.current : t0.current === null ? 0 : (performance.now() - t0.current) / 1000);
  const push = useCallback((events: FightSimEvent[]) => {
    const hits = events.filter((e) => e.damage > 0);
    if (!hits.length) return;
    const born = performance.now();
    // spread the numbers: alternate sides, and stack the hits that land together so they never print over each other
    setFloaters((f) => {
      const live = f.filter((x) => born - x.born < FLOAT_MS);
      const recent = live.filter((x) => born - x.born < 260).length;
      return [...live, ...hits.map((e, i) => {
        const n = recent + i;
        return { id: nextId.current++, value: e.damage, type: e.damageType, crit: !!e.crit, x: (n % 2 ? 1 : -1) * (36 + ((n * 23) % 40)), y: (n % 5) * 22, born, what: e.what, procId: e.procId, kind: e.kind, e };
      })];
    });
    setLog((l) => [...hits, ...l].slice(0, 8));
    setLastHit(born);
  }, []);

  const clear = useCallback(() => {
    t0.current = null; pausedAt.current = null; queue.current = []; endAt.current = null;
    setStarted(false); setPaused(false); setReplaying(false);
    setFloaters([]); setLog([]); setLastHit(0);
  }, []);

  // a new session (any loadout / dummy change): fresh state, clock stopped
  useEffect(() => {
    clear();
    setState(session?.state() ?? null);
  }, [session, clear]);

  // the clock: advance every frame while the fight runs
  const running = !!session && started && !paused && !!state && !state.dead;
  useEffect(() => {
    if (!running || !session) return;
    let last = 0;
    const tick = (ts: number) => {
      let t = now();
      if (endAt.current !== null && t >= endAt.current) t = endAt.current;
      while (queue.current.length && queue.current[0].t <= t) {
        const a = queue.current.shift()!;
        push(session.act(a.action, a.t).events);
      }
      push(session.advance(t));
      const st = session.state();
      if (st.dead || (endAt.current !== null && t >= endAt.current)) {
        if (!st.dead) { pausedAt.current = t; setPaused(true); }
        queue.current = []; endAt.current = null; setReplaying(false);
        setState(st);
        return;
      }
      if (ts - last > 33) { last = ts; setState(st); }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [running, session, push]); // eslint-disable-line react-hooks/exhaustive-deps

  // drop expired floaters
  useEffect(() => {
    if (!floaters.length) return;
    const t = setTimeout(() => setFloaters((f) => f.filter((x) => performance.now() - x.born < FLOAT_MS)), FLOAT_MS);
    return () => clearTimeout(t);
  }, [floaters]);

  const act = useCallback((a: PlayerAction): ActionResult | null => {
    if (!session) return null;
    if (queue.current.length || endAt.current !== null) { queue.current = []; endAt.current = null; setReplaying(false); } // the player takes over
    if (pausedAt.current !== null) { t0.current = performance.now() - pausedAt.current * 1000; pausedAt.current = null; setPaused(false); }
    if (t0.current === null) { t0.current = performance.now(); setStarted(true); }
    const r = session.act(a, now());
    push(r.events);
    setState(session.state());
    return r;
  }, [session, push]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = useCallback(() => {
    if (!session) return;
    session.reset();
    clear();
    setState(session.state());
  }, [session, clear]);

  const watch = useCallback((run: ModelRun) => {
    if (!session) return;
    session.reset();
    clear();
    queue.current = [...run.actions].sort((x, y) => x.t - y.t);
    endAt.current = run.end;
    t0.current = performance.now();
    setStarted(true); setReplaying(true);
    setState(session.state());
  }, [session, clear]);

  return { available: !!session, state, floaters, log, lastHit, act, reset, watch, started, paused, replaying, clock: now };
}
