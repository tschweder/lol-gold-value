/**
 * DPS simulation (docs/SPEC-dps.md §2): duration, rotation mode (auto / autos only / custom priority), stop at kill;
 * headline DPS / total / time to kill, damage by source and by type, cumulative damage over time against the dummy's
 * health, and the event log. URL: dur=<1..60> (default 10), fm=auto|autos|custom, prio=<QWERA order>, kill=0.
 */
import { useDeferredValue, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { ChampionKit, DamageCalcRequest } from '@/engine';
import { simulateFight, type FightMode, type FightSimRequest, type FightSimResult, type PriorityToken } from '@/engine/fight';
import { useApp } from '@/state/app';
import { useQuery } from '@/state/url';
import { Segmented } from '@/components/ui';
import type { DamageReport } from '@/engine/damage';
import type { useDamageState } from './state';
import { PixelFight, type PlayResult } from './pixel/PixelFight';
import { Help } from '@/components/Popover';
import { clamp, cx, fmtNum, fmtPct } from '@/lib/format';

const ALL: PriorityToken[] = ['R', 'Q', 'E', 'W', 'A'];
const MODE_PARAM: Record<FightMode, string | null> = { auto: null, 'autos-only': 'autos', custom: 'custom' };
const dmg = (n: number) => fmtNum(n, 0);
const sec = (n: number) => `${fmtNum(n, n < 10 ? 2 : 1)} s`;

export function useFightState() {
  const { params, set } = useQuery();
  const durRaw = Number(params.get('dur'));
  const duration = Number.isFinite(durRaw) && durRaw > 0 ? clamp(Math.round(durRaw), 1, 60) : 10;
  const fm = params.get('fm');
  const mode: FightMode = fm === 'autos' ? 'autos-only' : fm === 'custom' ? 'custom' : 'auto';
  const prioRaw = (params.get('prio') ?? '').toUpperCase().split('').filter((c): c is PriorityToken => (ALL as string[]).includes(c));
  const prioKey = [...new Set([...prioRaw, ...ALL])].join('');
  // stable identity: the played dummy re-renders this panel every frame, and a new array would re-run the simulation
  const priority = useMemo(() => prioKey.split('') as PriorityToken[], [prioKey]);
  const stopAtKill = params.get('kill') !== '0';
  return {
    duration, mode, priority, stopAtKill,
    setDuration: (v: number) => set({ dur: v === 10 ? null : clamp(Math.round(v), 1, 60) }),
    setMode: (m: FightMode) => set({ fm: MODE_PARAM[m] }),
    setPriority: (p: PriorityToken[]) => set({ prio: p.join('') === ALL.join('') ? null : p.join('') }),
    setStopAtKill: (v: boolean) => set({ kill: v ? null : 0 }),
  };
}

export function DpsPanel({ kit, req, maxHp, curHp, st, report }: { kit: ChampionKit; req: DamageCalcRequest; maxHp: number; curHp: number; st: ReturnType<typeof useDamageState>; report: DamageReport }) {
  const [play, setPlay] = useState<PlayResult>({ state: null, started: false });
  void maxHp;
  const { engine } = useApp();
  const fs = useFightState();
  const simReq = useMemo((): FightSimRequest => {
    const { combo: _c, ...rest } = req as DamageCalcRequest & { combo?: unknown };
    void _c;
    return { ...rest, duration: fs.duration, mode: fs.mode, ...(fs.mode === 'custom' ? { priority: fs.priority } : {}), stopAtKill: fs.stopAtKill };
  }, [req, fs.duration, fs.mode, fs.priority, fs.stopAtKill]);
  // The slider stays responsive while a long simulation recomputes.
  const deferred = useDeferredValue(simReq);
  const out = useMemo((): FightSimResult | { error: string } | null => {
    try { return simulateFight(engine, deferred); } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
  }, [engine, deferred]);
  const stale = deferred !== simReq;

  const ps = play.state;
  const model = out && !('error' in out) ? out : null;
  const modelRun = useMemo(() => (model?.actions && !stale ? { actions: model.actions, end: model.timeToKill ?? model.duration } : undefined), [model, stale]);
  return (
    <section className="dps" aria-label="Damage over a fight" data-testid="dps-panel">
      <dl className="dps__head dps__head--4" data-testid="dps-headline">
        <div><dt>Model DPS</dt><dd className="num dps__big" data-testid="dps-value">{model ? dmg(model.dps) : '—'}</dd><dd className="small muted">{model ? `the model’s rotation, ${sec(model.timeToKill ?? model.duration)}` : 'no simulation'}</dd></div>
        <div><dt>Your DPS</dt><dd className="num dps__big dps__big--you" data-testid="px-dps">{ps && play.started && (ps.dead || ps.t >= 1) ? dmg(ps.dps) : '—'}</dd><dd className="small muted">{play.started && !ps?.dead && (ps?.t ?? 0) < 1 ? 'shown after 1 s' : play.replaying ? 'the model playing the dummy' : play.started ? 'your inputs on the dummy' : 'play the dummy below'}</dd></div>
        <div><dt>Your damage</dt><dd className="num" data-testid="px-total">{ps && play.started ? dmg(ps.totalDamage) : '—'}</dd><dd className="small muted">{ps ? `${fmtPct(Math.min(1, ps.totalDamage / Math.max(1, ps.dummyMaxHealth)))} of its health` : ''}</dd></div>
        <div><dt>Time to kill</dt>{ps?.dead
          ? <dd className="num dps__ttk" data-testid="px-ttk-card">{sec(ps.deathTime ?? ps.t)}</dd>
          : <dd className="dps__nokill" data-testid="px-left">{ps ? <>{dmg(ps.dummyHealth)}<span className="small muted"> health left</span></> : '—'}</dd>}</div>
      </dl>

      <PixelFight kit={kit} req={req} st={st} report={report} model={modelRun} watchable={!!model?.actions?.length} onState={setPlay} />

      <section className="dps__model" aria-label="The model’s rotation" data-testid="dps-model">
        <h4 className="dps__h">The model’s rotation <span className="faint small">— what “Model DPS” plays</span></h4>
        <div className="dps__controls">
          <div className="dps__dur">
            <label htmlFor="dps-dur" className="dfield__label">Fight length</label>
            <input id="dps-dur" type="range" min={1} max={60} step={1} value={fs.duration} onChange={(e) => fs.setDuration(Number(e.target.value))} data-testid="dps-duration" style={{ ['--fill' as string]: `${((fs.duration - 1) / 59) * 100}%` }} />
            <output htmlFor="dps-dur" className="num dps__durval" data-testid="dps-duration-value">{fs.duration} s</output>
          </div>
          <Segmented<FightMode> size="sm" label="Rotation" value={fs.mode} onChange={fs.setMode}
            options={[{ value: 'auto', label: 'Auto rotation', title: 'Every damaging ability when ready, attacks in between' }, { value: 'autos-only', label: 'Autos only' }, { value: 'custom', label: 'Custom priority' }]} />
          <label className="dps__kill"><input type="checkbox" checked={fs.stopAtKill} onChange={(e) => fs.setStopAtKill(e.target.checked)} data-testid="dps-stop" /> Stop when the dummy dies</label>
        </div>
        {fs.mode === 'custom' && <PriorityEditor kit={kit} value={fs.priority} onChange={fs.setPriority} />}

      {out === null ? (
        <div className="empty" role="status" data-testid="dps-unavailable"><p className="empty__title">The DPS simulation is not available yet</p><p className="empty__body">This build of the engine has no fight simulation. The per-cast numbers (Abilities) and the manual combo work as before.</p></div>
      ) : 'error' in out ? (
        <div className="empty empty--error" role="alert"><p className="empty__title">The simulation could not run this setup</p><p className="empty__body">{out.error}</p></div>
      ) : (
        <div className={cx('dps__out', stale && 'is-stale')} aria-busy={stale}>
          <p className="dps__modelline small" data-testid="dps-model-line">
            Model: <strong className="num" data-testid="dps-total">{dmg(out.totalDamage)}</strong> damage in {sec(out.timeToKill ?? out.duration)} ({fmtPct(Math.min(1, out.totalDamage / Math.max(1, curHp)))} of the dummy’s health) ·{' '}
            {out.timeToKill !== undefined
              ? <>kills it in <strong className="num dps__ttk" data-testid="dps-ttk">{sec(out.timeToKill)}</strong></>
              : <span data-testid="dps-no-kill">survives {fs.duration} s — {dmg(Math.max(0, curHp - out.totalDamage))} health left</span>}
          </p>
          {out.priority && fs.mode === 'auto' && <p className="small muted dps__prio" data-testid="dps-auto-priority">Auto rotation: {out.priority.filter((t) => t !== 'A').join(' → ') || 'no damaging ability'} when ready, attacks in between.</p>}
          <div className="dps__split">
            <section aria-label="Damage by source">
              <h4 className="dps__h">By source</h4>
              <ul className="dps__src" data-testid="dps-sources">
                {out.bySource.filter((s) => s.damage > 0).map((s) => (
                  <li key={s.source} data-testid="dps-source" data-source={s.source}>
                    <span className="dps__srcname">{s.label}<span className="small faint">{[s.casts ? `${s.casts} cast${s.casts === 1 ? '' : 's'}` : '', s.hits ? `${s.hits} hit${s.hits === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ')}</span></span>
                    <span className="dps__bar"><span style={{ width: `${clamp(s.share * 100, 0, 100)}%` }} /></span>
                    <span className="num">{dmg(s.damage)}</span><span className="num faint dps__pct">{fmtPct(s.share)}</span>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label="Damage by type">
              <h4 className="dps__h">By type</h4>
              <TypeStack t={out.byType} />
            </section>
          </div>
          {(out.assumptions.length > 0 || out.warnings.length > 0) && (
            <details className="dps__notes" data-testid="dps-notes">
              <summary>How this fight is simulated ({out.assumptions.length + out.warnings.length})</summary>
              <ul>{[...out.assumptions, ...out.warnings].map((a, i) => <li key={i}>{a}</li>)}</ul>
            </details>
          )}
          <details className="dps__log" data-testid="dps-log">
            <summary>Event log <span className="faint small">({out.events.length}{out.events.length >= 400 ? '+' : ''} events)</span></summary>
            <div className="dps__logscroll">
              <table className="ledger">
                <thead><tr><th scope="col" className="r">Time</th><th scope="col">What</th><th scope="col" className="r">Damage</th><th scope="col" className="r">Dummy health</th></tr></thead>
                <tbody>{out.events.map((e, i) => <tr key={i}><td className="r num">{e.t.toFixed(2)}</td><td>{e.what}{e.crit ? <span className="tag">crit</span> : null}</td><td className={cx('r num', `dt-${e.damageType}`)}>{dmg(e.damage)}</td><td className="r num">{dmg(e.remainingHealth)}</td></tr>)}</tbody>
              </table>
            </div>
          </details>
        </div>
      )}
      </section>
    </section>
  );
}

function TypeStack({ t }: { t: FightSimResult['byType'] }) {
  const sum = Math.max(1, t.physical + t.magic + t.true);
  return (
    <div className="dps__types" data-testid="dps-types">
      <span className="dps__typebar" role="img" aria-label={`${dmg(t.physical)} physical, ${dmg(t.magic)} magic, ${dmg(t.true)} true`}>
        {(['physical', 'magic', 'true'] as const).map((k) => t[k] > 0 && <span key={k} className={`dt-bg-${k}`} style={{ width: `${(t[k] / sum) * 100}%` }} />)}
      </span>
      <ul>{(['physical', 'magic', 'true'] as const).map((k) => <li key={k}><span className={`dt-${k}`}>{k}</span> <span className="num">{dmg(t[k])}</span> <span className="faint num">{fmtPct(t[k] / sum)}</span></li>)}</ul>
    </div>
  );
}

/** Custom priority: drag, or focus a token and move it with Shift+←/→ (or the buttons). */
function PriorityEditor({ kit, value, onChange }: { kit: ChampionKit; value: PriorityToken[]; onChange: (p: PriorityToken[]) => void }) {
  const listRef = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value]; [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
    requestAnimationFrame(() => listRef.current?.querySelectorAll<HTMLElement>('[data-prio]')[j]?.focus());
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowUp')) { e.preventDefault(); move(i, -1); }
    else if (e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowDown')) { e.preventDefault(); move(i, 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); listRef.current?.querySelectorAll<HTMLElement>('[data-prio]')[Math.max(0, i - 1)]?.focus(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); listRef.current?.querySelectorAll<HTMLElement>('[data-prio]')[Math.min(value.length - 1, i + 1)]?.focus(); }
  };
  const name = (t: PriorityToken) => (t === 'A' ? 'Auto attack' : kit.abilities[t]?.name ?? t);
  const onDrop = (e: DragEvent, i: number) => {
    e.preventDefault();
    if (drag === null || drag === i) return;
    const next = [...value]; const [x] = next.splice(drag, 1); next.splice(i, 0, x);
    setDrag(null); onChange(next);
  };
  return (
    <div className="dprio" data-testid="dps-priority">
      <span className="dfield__label" id="prio-label">Priority <Help title="Custom priority" testid="prio-help" align="left"><p>The simulation casts the first ready ability in this order; when none is ready it attacks. Drag a token, or focus it and use <kbd className="kbd">Shift</kbd> <kbd className="kbd">←</kbd> <kbd className="kbd">→</kbd>.</p></Help></span>
      <ol className="dprio__list" ref={listRef} aria-labelledby="prio-label">
        {value.map((t, i) => (
          <li key={t} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => onDrop(e, i)} className={cx(drag === i && 'is-drag')}>
            <button type="button" className="dprio__tok" data-prio={t} onKeyDown={(e) => onKey(e, i)} aria-label={`${i + 1}. ${name(t)} — Shift and arrow keys move it`} title={name(t)}>
              <span className="num faint">{i + 1}</span> <strong>{t}</strong> <span className="dprio__name">{name(t)}</span>
            </button>
            <span className="dprio__btns">
              <button type="button" className="btn btn--icon btn--sm btn--ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${name(t)} earlier`}>◂</button>
              <button type="button" className="btn btn--icon btn--sm btn--ghost" onClick={() => move(i, 1)} disabled={i === value.length - 1} aria-label={`Move ${name(t)} later`}>▸</button>
            </span>
          </li>
        ))}
      </ol>
      
    </div>
  );
}
