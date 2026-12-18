/**
 * The played training dummy (docs/SPEC-dummy-play.md §2): the stage (our own pixel sprite, a pixel health bar with a
 * delayed "recent damage" segment, floating numbers, the destroyed state with the time to kill), the HUD (Q W E R and
 * the basic attack, LoL-style cooldown sweeps) and the pixel dummy panel. Q/W/E/R cast; a click or tap on the dummy is
 * a basic attack (holding keeps attacking at the attack rate). Reduced motion: no flash, lean or floating numbers —
 * the hits appear in a static list.
 */
import { useEffect, useRef, useState, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import type { ChampionKit } from '@/engine';
import type { DamageCalcRequest, DamageReport } from '@/engine/damage';
import type { FightSessionState, PlayerAction } from '@/engine/fightSession';
import { Link } from 'react-router-dom';
import { useCtx, useApp } from '@/state/app';
import { useMediaQuery } from '@/components/ui';
import { clamp, cx, fmtNum, fmtPct } from '@/lib/format';
import { FIELDS, type FieldDef, type useDamageState } from '../state';
import { usePlaySession, type Floater, type ModelRun } from './usePlaySession';
import { FloatMarker, ItemBar, ProcFx, RuneStrip, SourceList } from './parts';
import { eventIcon } from './fx';
import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/silkscreen/latin-700.css';
import './pixel.css';

const IMG = `${import.meta.env.BASE_URL}img/dummy/`;
const SLOTS = ['Q', 'W', 'E', 'R'] as const;
const n0 = (v: number) => fmtNum(Math.round(v), 0).replace('−', '-');
const sec = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)}s`;

export interface PlayResult { state: FightSessionState | null; started: boolean; replaying?: boolean }

export function PixelFight({ kit, req, st, report, model, watchable = false, onState }: { kit: ChampionKit; req: DamageCalcRequest; st: ReturnType<typeof useDamageState>; report: DamageReport; model?: ModelRun; watchable?: boolean; onState?: (r: PlayResult) => void }) {
  const play = usePlaySession(req);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [shake, setShake] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const s = play.state;
  useEffect(() => { onState?.({ state: s, started: play.started, replaying: play.replaying }); }, [s, play.started, play.replaying]); // eslint-disable-line react-hooks/exhaustive-deps

  const [used, setUsed] = useState<Record<number, number>>({});
  const tryAct = (a: PlayerAction) => {
    const r = play.act(a);
    if (r && !r.accepted) { setShake(a); setTimeout(() => setShake((x) => (x === a ? null : x)), 320); }
    // a non-damaging item active: its cooldown starts and the slot shows a short "used" effect
    if (r && r.accepted && a.startsWith('I')) { const slot = Number(a.slice(1)); setUsed((u) => ({ ...u, [slot]: performance.now() })); setTimeout(() => setUsed((u) => ({ ...u })), 700); }
    return r;
  };
  // keys 1–6 fire item actives only while focus is on the dummy stage / HUD (scoped: the workbench's 1–4 tab
  // hotkeys ignore a handled key, and nothing fires when focus is elsewhere)
  const onStageKey = (e: RKeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (/^[1-6]$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); tryAct(`I${e.key}` as PlayerAction); }
  };
  const mainRef = useRef<HTMLDivElement>(null);

  // Q W E R while this view is shown (never while typing, never with a modifier; 1–4 / C / X stay the site's)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (document.querySelector('[role=dialog][aria-modal=true]')) return;
      const k = e.key.toUpperCase();
      if ((SLOTS as readonly string[]).includes(k)) { e.preventDefault(); tryAct(k as PlayerAction); }
      else if (k === 'A' && !e.shiftKey) { e.preventDefault(); tryAct('A'); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }); // re-bound each render: always the current session

  // hold to keep attacking at the attack rate
  const holding = useRef(false);
  useEffect(() => {
    let id = 0;
    const loop = () => {
      if (holding.current && play.state && !play.state.dead && play.state.attack.readyIn <= 0.001) play.act('A');
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [play]);
  const onDown = (e: RPointerEvent) => { e.preventDefault(); if (!mainRef.current?.contains(document.activeElement)) mainRef.current?.focus({ preventScroll: true }); holding.current = true; tryAct('A'); };
  useEffect(() => { const up = () => { holding.current = false; }; window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); return () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }; }, []);

  // screen readers: totals every 3 s while fighting, and the kill — not every hit
  const lastSay = useRef(0);
  useEffect(() => {
    if (!s || !play.started) return;
    const t = performance.now();
    if (s.dead) { setAnnounce(`Dummy destroyed in ${sec(s.deathTime ?? s.t)}. ${n0(s.totalDamage)} damage, ${n0(s.dps)} damage per second.`); return; }
    if (t - lastSay.current > 3000) { lastSay.current = t; setAnnounce(`${n0(s.totalDamage)} damage, ${n0(s.dps)} per second, dummy at ${fmtPct(s.dummyHealth / Math.max(1, s.dummyMaxHealth))}.`); }
  }, [s, play.started]);

  // the tap that kills must not also press "Reset dummy", which appears under the finger (touch sends the click there)
  const deadAt = useRef(0);
  useEffect(() => { deadAt.current = s?.dead ? performance.now() : 0; }, [s?.dead]);
  const resetAfterKill = () => { if (performance.now() - deadAt.current > 450) play.reset(); };

  if (!play.available || !s) {
    return (
      <div className="px">
        <div className="px__stage px__stage--off" data-testid="px-unavailable"><p>The interactive dummy needs a newer engine. The model DPS above is unaffected.</p></div>
        <PixelPanel st={st} report={report} />
      </div>
    );
  }
  const hp = s.dummyHealth / Math.max(1, s.dummyMaxHealth);
  const since = performance.now() - play.lastHit;
  const frame = s.dead ? 'destroyed' : !reduced && play.lastHit && since < 70 ? 'hit-flash' : !reduced && play.lastHit && since < 220 ? 'hit-lean' : hp < 0.5 ? 'worn' : 'idle';
  return (
    <div className={cx('px', reduced && 'px--still')} data-testid="pixel-fight">
      <div className="px__main" ref={mainRef} tabIndex={-1} onKeyDown={onStageKey} data-testid="px-main">
        <section className="px__stage" aria-label="Training dummy — click or tap it to attack; Q W E R cast" data-testid="px-stage">
          <header className="px__bar">
            <span className="px__title">Target dummy</span>
            <span className="px__hp" data-testid="px-hp"><span className="px__num">{n0(s.dummyHealth)}</span> / <span className="px__num">{n0(s.dummyMaxHealth)}</span></span>
          </header>
          <HealthBar hp={hp} />
          <div className="px__row">
            <div className="px__timer" data-testid="px-timer">{play.started ? <>{play.replaying ? <span className="px__tag" data-testid="px-replaying">Model playing</span> : play.paused ? <span className="px__tag">Model done</span> : null}<span className="px__num">{sec(s.deathTime ?? s.t)}</span></> : 'ready — attack or cast'}</div>
            <div className="px__corner">
              {watchable && !play.replaying && <button type="button" className="px__reset x-only" disabled={!model} onClick={() => model && play.watch(model)} data-testid="px-watch" title="Replays the model’s rotation on this dummy — press any key or attack to take over">Watch the model play</button>}
              {!s.dead && play.started && <button type="button" className="px__reset" onClick={play.reset} data-testid="px-reset-live">Reset</button>}
            </div>
          </div>
          <RuneStrip s={s} reduced={reduced} />
          <div className="px__arena">
          <button type="button" className={cx('px__dummy', `is-${frame}`)} onPointerDown={onDown} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tryAct('A'); } }}
            aria-label={s.dead ? 'Destroyed' : 'Attack the dummy'} data-testid="px-dummy" data-frame={frame} disabled={s.dead}>
            <img src={`${IMG}dummy-${frame}.png`} width={64} height={52} alt="" draggable={false} />
          </button>
          {!s.dead && <ProcFx floaters={play.floaters} s={s} reduced={reduced} />}
          {!reduced && <div className="px__floats" aria-hidden>{play.floaters.map((f) => <FloatNum key={f.id} f={f} s={s} kit={kit} />)}</div>}
          </div>
          {s.dead && (
            <div className="px__dead" data-testid="px-destroyed">
              <img src={`${IMG}icon-heart-broken.png`} width={11} height={10} alt="" />
              <p>Destroyed in <strong className="px__num" data-testid="px-ttk">{sec(s.deathTime ?? s.t)}</strong></p>
              <button type="button" className="px__btn px__btn--gold" onClick={resetAfterKill} data-testid="px-reset">Reset dummy</button>
            </div>
          )}
        </section>
        <Hud s={s} kit={kit} shake={shake} onAct={tryAct} used={used} reduced={reduced} />
        {reduced && (
          <ol className="px__list" data-testid="px-hit-list" aria-label="Last hits">
            {play.log.map((e, i) => { const m = eventIcon(e, s, kit); return <li key={i} className={`px-${e.damageType}`} data-proc={e.procId ?? ''}>{m.icon && <img src={m.icon} width={14} height={14} alt="" />}{m.label}: <span className="px__num">{n0(e.damage)}</span>{e.crit ? '!' : ''}</li>; })}
          </ol>
        )}
      </div>
      <div className="px__side">
        <PixelPanel st={st} report={report} />
        <SourceList s={s} kit={kit} started={play.started} />
        <Link className="px__link" to="/smite" data-testid="px-smite-link">Smite trainer →</Link>
      </div>
      <p className="sr-only" aria-live="polite" data-testid="px-live">{announce}</p>
    </div>
  );
}

function HealthBar({ hp }: { hp: number }) {
  const [lag, setLag] = useState(hp);
  // the "recent damage" segment catches up 450 ms after a drop (continuous hits still let it catch up every 450 ms)
  const cur = useRef(hp); cur.current = hp;
  const timer = useRef(0);
  useEffect(() => {
    if (hp >= lag) { window.clearTimeout(timer.current); timer.current = 0; setLag(hp); return; }
    if (!timer.current) timer.current = window.setTimeout(() => { timer.current = 0; setLag(cur.current); }, 450);
  }, [hp]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <div className="px__health" role="meter" aria-label="Dummy health" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hp * 100)} data-testid="px-health">
      <span className="px__health-lag" style={{ width: `${clamp(lag, 0, 1) * 100}%` }} />
      <span className="px__health-now" style={{ width: `${clamp(hp, 0, 1) * 100}%` }} data-testid="px-health-now" />
    </div>
  );
}

function FloatNum({ f, s, kit }: { f: Floater; s: FightSessionState; kit: ChampionKit }) {
  return (
    <span className={cx('px__float', `px-${f.type}`, f.crit && 'is-crit', f.kind === 'proc' && 'is-proc', f.kind === 'dot' && 'is-dot')} style={{ left: `calc(50% + ${f.x}px)`, top: `calc(30% - ${f.y}px)` }} data-testid="px-float" data-proc={f.procId ?? ''} data-kind={f.kind ?? ''}>
      <FloatMarker f={f} s={s} kit={kit} />-{n0(f.value)}{f.crit ? '!' : ''}
    </span>
  );
}

function Hud({ s, kit, shake, onAct, used, reduced }: { s: FightSessionState; kit: ChampionKit; shake: string | null; onAct: (a: PlayerAction) => void; used: Record<number, number>; reduced: boolean }) {
  const atkReady = s.attack.readyIn <= 0.001;
  return (
    <div className="px__hud" role="toolbar" aria-label="Abilities" data-testid="px-hud">
      {SLOTS.map((k) => {
        const a = s.abilities[k];
        const kab = kit.abilities[k];
        const icon = a?.icon ?? kab?.icon;
        const cd = a && a.cooldown > 0 ? clamp(a.readyIn / a.cooldown, 0, 1) : 0;
        const broke = !!(a?.cost && s.resource && a.cost.resource === s.resource.kind && s.resource.current < a.cost.amount);
        const off = !a?.learned;
        return (
          <button key={k} type="button" className={cx('px__key', shake === k && 'is-shake', off && 'is-off', broke && 'is-broke', a?.toggle?.on && 'is-on', a && a.readyIn > 0 && 'is-cd')}
            onClick={() => onAct(k)} aria-label={`${k}: ${a?.name ?? kab?.name ?? k}${off ? ', not learned' : a && a.readyIn > 0 ? `, ready in ${a.readyIn.toFixed(1)} seconds` : ', ready'}`} data-testid={`px-key-${k}`} data-ready={a && a.readyIn <= 0 && !off ? 'true' : 'false'}>
            {icon ? <img src={`${import.meta.env.BASE_URL}img/spell/${icon.split('/').pop()}`} width={48} height={48} alt="" draggable={false} /> : <span className="px__key-name">{k}</span>}
            {a && a.readyIn > 0 && <span className="px__sweep" style={{ background: `conic-gradient(rgba(4, 14, 16, 0.78) ${cd * 360}deg, transparent 0)` }} data-testid={`px-sweep-${k}`} />}
            {a && a.readyIn > 0 && <span className="px__cdnum" data-testid={`px-cd-${k}`}>{a.readyIn < 1 ? a.readyIn.toFixed(1) : Math.ceil(a.readyIn)}</span>}
            <span className="px__letter">{k}</span>
            {a?.charges && <span className="px__charges">{a.charges.current}</span>}
            <span className="px__pips" aria-hidden>{Array.from({ length: kab?.maxRank ?? 5 }, (_, i) => <i key={i} className={cx(i < (a?.rank ?? 0) && 'is-on')} />)}</span>
          </button>
        );
      })}
      <button type="button" className={cx('px__key px__key--atk', shake === 'A' && 'is-shake', !atkReady && 'is-cd', !!s.attack.empoweredNext && 'is-on')} onClick={() => onAct('A')} aria-label={`Basic attack${s.attack.empoweredNext ? ', empowered' : ''}${atkReady ? ', ready' : `, ready in ${s.attack.readyIn.toFixed(2)} seconds`}`} data-testid="px-key-A" data-ready={atkReady ? 'true' : 'false'}>
        <span className="px__atk-glyph" aria-hidden>⚔</span>
        {!atkReady && <span className="px__sweep" style={{ background: `conic-gradient(rgba(4, 14, 16, 0.78) ${clamp(s.attack.readyIn / Math.max(0.01, s.attack.interval), 0, 1) * 360}deg, transparent 0)` }} />}
        <span className="px__letter">A</span>
        {!!s.attack.empoweredNext && <span className="px__charges" data-testid="px-empowered" title="Empowered attacks pending">{s.attack.empoweredNext}</span>}
        <span className="px__pips px__aspd" aria-hidden>{(1 / Math.max(0.01, s.attack.interval)).toFixed(2)}/s</span>
      </button>
      <ItemBar s={s} onAct={onAct} used={used} shake={shake} reduced={reduced} />
      {s.health && (
        <div className="px__res px__res--hp" data-testid="px-self-health" title={`Your health: ${n0(s.health.current)} / ${n0(s.health.max)}`}>
          <span className="px__res-fill" style={{ width: `${clamp(s.health.current / Math.max(1, s.health.max), 0, 1) * 100}%` }} />
          <span className="px__res-text">HP {n0(s.health.current)} / {n0(s.health.max)}</span>
        </div>
      )}
      {s.resource && (
        <div className="px__res" data-testid="px-resource" title={`${s.resource.kind}: ${n0(s.resource.current)} / ${n0(s.resource.max)}`}>
          <span className="px__res-fill" style={{ width: `${clamp(s.resource.current / Math.max(1, s.resource.max), 0, 1) * 100}%` }} />
          <span className="px__res-text">{n0(s.resource.current)} / {n0(s.resource.max)}</span>
        </div>
      )}
    </div>
  );
}

const ICON: Record<string, string> = { maxHealth: 'icon-heart.png', currentHealthPercent: 'icon-heart-broken.png', armor: 'icon-shield.png', magicResist: 'icon-orb.png', damageReductionPercent: 'icon-dr.png' };
const LABEL: Record<string, string> = { maxHealth: 'Max HP', currentHealthPercent: 'Current HP', armor: 'Armor', magicResist: 'Magic res', damageReductionPercent: 'Dmg reduction' };

/** The dummy settings in the same pixel style: icons, pixel steppers, presets as plaques, the mitigation line. */
export function PixelPanel({ st, report }: { st: ReturnType<typeof useDamageState>; report: DamageReport }) {
  const { view } = useApp();
  const ctx = useCtx();
  const fields = FIELDS.filter((f) => f.key !== 'bonusHealth');
  const plaques = [{ id: 'practice', label: 'Practice' }, ...view.targets.map((t) => ({ id: `${ctx.phase}-${t.id}`, label: t.label }))].filter((p) => st.presets.some((x) => x.id === p.id));
  const m = report.mitigation;
  const dr = st.target.damageReductionPercent ?? 0;
  return (
    <section className="px__panel" aria-label="Dummy settings" data-testid="px-panel">
      <h3 className="px__ptitle">Dummy settings</h3>
      {fields.map((f: FieldDef) => {
        const v = (st.target[f.key] as number | undefined) ?? 0;
        const max = f.max;
        return (
          <div className="px__field" key={f.param} data-testid={`px-field-${f.param}`}>
            <img src={`${IMG}${ICON[f.key]}`} width={11} height={12} alt="" className="px__icon" />
            <span className="px__label" id={`pxl-${f.param}`}>{LABEL[f.key] ?? f.label}</span>
            <span className="px__step" role="group" aria-labelledby={`pxl-${f.param}`}>
              <button type="button" className="px__btn" onClick={() => st.setField(f, clamp(v - f.step, f.min, max))} disabled={v <= f.min} aria-label={`${LABEL[f.key]} down`} data-testid={`px-dec-${f.param}`}><img src={`${IMG}icon-minus.png`} width={7} height={7} alt="" /></button>
              <span className="px__val px__num" data-testid={`px-val-${f.param}`}>{n0(v)}{f.unit ?? ''}</span>
              <button type="button" className="px__btn" onClick={() => st.setField(f, clamp(v + f.step, f.min, max))} disabled={v >= max} aria-label={`${LABEL[f.key]} up`} data-testid={`px-inc-${f.param}`}><img src={`${IMG}icon-plus.png`} width={7} height={7} alt="" /></button>
            </span>
          </div>
        );
      })}
      <div className="px__plaques" role="radiogroup" aria-label="Dummy preset">
        {plaques.map((p) => <button key={p.id} type="button" role="radio" aria-checked={st.preset.id === p.id && !st.isCustom} className={cx('px__plaque', st.preset.id === p.id && !st.isCustom && 'is-on')} onClick={() => st.setPreset(p.id)} data-testid={`px-preset-${p.id}`}>{p.label}</button>)}
      </div>
      <p className="px__mit" data-testid="px-mitigation">Takes <span className="px__num px-physical">{fmtPct(m.physical)}</span> physical, <span className="px__num px-magic">{fmtPct(m.magic)}</span> magic{dr > 0 ? <>, <span className="px__num">{fmtPct(1 - dr / 100)}</span> true</> : null}</p>
    </section>
  );
}
