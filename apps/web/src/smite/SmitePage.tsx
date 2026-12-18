/**
 * /smite — the Smite trainer (docs/SPEC-dummy-runes-items-smite.md §4). Pick a monster, the game time (→ level →
 * health) and your Smite tier; the team drains the monster with bursts, the enemy jungler (normal and up) contests
 * with a human-like reaction time; press your Smite key (D by default, rebindable, remembered) or tap SMITE.
 * Outcomes: secured / stolen / wasted (too early: the charge is spent) / late (your team finished it). Scores stay in
 * this browser. `?clock=manual` (tests) drives the clock through `window.__gvSmite`; `?seed=` fixes the rounds.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as RMouseEvent, type PointerEvent as RPointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@/state/url';
import { useMeta } from '@/lib/meta';
import { Help } from '@/components/Popover';
import { useMediaQuery } from '@/components/ui';
import { clamp, cx, fmtNum } from '@/lib/format';
import { Sprite } from '@/damage/pixel/sprites';
import { DIFFICULTIES, SmiteRound, bindable, loadMonsters, minMinute, monsterHealth, monsterLevel, readKey, readScores, recordResult, spriteFor, writeKey, type MonsterData, type RoundResult, type Scores } from './model';
import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/silkscreen/latin-700.css';
import './smite.css';

const B = import.meta.env.BASE_URL;
const n0 = (v: number) => fmtNum(Math.round(v), 0).replace('−', '-');
const mmss = (m: number) => `${m}:00`;

declare global { interface Window { __gvSmite?: { advance: (ms: number) => void; state: () => unknown } } }

export default function SmitePage() {
  useMeta({ title: 'Smite trainer — secure Baron and the drakes', description: 'Practise smiting Baron Nashor, the elemental drakes and the Elder Dragon: real 16.23 health by game time, Smite tiers, team bursts and an enemy jungler who contests.' });
  const [data, setData] = useState<MonsterData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { loadMonsters().then(setData, (e: unknown) => setError(e instanceof Error ? e.message : String(e))); }, []);
  if (error) return <div className="page"><div className="wrap"><h1>Smite trainer</h1><p className="muted" role="alert">The monster data could not be loaded ({error}).</p></div></div>;
  if (!data) return <div className="page"><div className="wrap"><h1>Smite trainer</h1><p className="muted" role="status">Loading the monsters…</p></div></div>;
  return <Trainer data={data} />;
}

function Trainer({ data }: { data: MonsterData }) {
  const { params, set } = useQuery();
  const monsters = data.monsters.filter((m) => m.minigame);
  const monster = monsters.find((m) => m.id === params.get('m')) ?? monsters.find((m) => m.kind === 'baron') ?? monsters[0];
  const minRaw = Number(params.get('min'));
  const minute = clamp(Number.isFinite(minRaw) && minRaw > 0 ? Math.round(minRaw) : Math.max(minMinute(monster), monster.kind === 'baron' ? 25 : 15), minMinute(monster), 40);
  const tier = data.smite.tiers.find((t) => t.id === params.get('tier')) ?? data.smite.tiers.find((t) => t.id === 'unleashed') ?? data.smite.tiers[0];
  const diff = DIFFICULTIES.find((d) => d.id === params.get('diff')) ?? DIFFICULTIES[1];
  const level = monsterLevel(data, monster, minute);
  const maxHp = monsterHealth(monster, level);
  const manual = params.get('clock') === 'manual';
  const seedParam = params.get('seed');

  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const mobile = useMediaQuery('(max-width: 767px)');
  const [key, setKey] = useState(readKey);
  const [binding, setBinding] = useState(false);
  const [bindMsg, setBindMsg] = useState('');
  const [scores, setScores] = useState<Scores>(readScores);
  const [announce, setAnnounce] = useState('');
  const [, setFrame] = useState(0);
  const [shake, setShake] = useState(false);
  const [note, setNote] = useState('');
  const round = useRef<SmiteRound | null>(null);
  const roundNo = useRef(0);
  const t0 = useRef(0);
  const manualT = useRef(0);
  const strike = useRef<{ id: number; at: number; by: 'you' | 'enemy'; dmg: number } | null>(null);
  const recorded = useRef(false);
  const againRef = useRef<HTMLButtonElement>(null);
  const smiteRef = useRef<HTMLButtonElement>(null);

  const now = useCallback(() => (manual ? manualT.current : (performance.now() - t0.current) / 1000), [manual]);
  const rerender = () => setFrame((f) => f + 1);

  // any setting change ends the round
  const settingsKey = `${monster.id}|${minute}|${tier.id}|${diff.id}`;
  useEffect(() => { round.current = null; strike.current = null; setNote(''); rerender(); }, [settingsKey]);

  const finishIfOver = useCallback(() => {
    const r = round.current;
    if (!r?.over || recorded.current) return;
    recorded.current = true;
    if (r.over.outcome === 'stolen') strike.current = { id: Date.now(), at: performance.now(), by: 'enemy', dmg: r.enemyThreshold };
    setScores((s) => recordResult(s, diff.id, r.over!));
    setAnnounce(outcomeText(r.over, r, monster.name).replace(/\s+/g, ' '));
    window.setTimeout(() => againRef.current?.focus({ preventScroll: true }), 30);
  }, [diff.id, monster.name]);

  const start = useCallback(() => {
    const seed = seedParam !== null ? Number(seedParam) + roundNo.current : Math.floor(Math.random() * 2 ** 31);
    roundNo.current++;
    round.current = new SmiteRound({ maxHealth: maxHp, smite: tier.monsterDamage, diff, seed, charges: data.smite.charges, recast: data.smite.cooldown });
    recorded.current = false;
    strike.current = null;
    t0.current = performance.now();
    manualT.current = 0;
    setNote('');
    setAnnounce(`${monster.name} is being taken. Smite when its health is at or below ${n0(tier.monsterDamage)}.`);
    rerender();
    window.setTimeout(() => smiteRef.current?.focus({ preventScroll: true }), 0);
  }, [seedParam, maxHp, tier.monsterDamage, diff, data.smite, monster.name]);

  const smite = useCallback(() => {
    const r = round.current;
    if (!r) { start(); return; }
    if (r.over) return;
    const res = r.smite(now());
    if (!res.cast) {
      setShake(true); window.setTimeout(() => setShake(false), 300);
      setNote(r.charges <= 0 ? 'No Smite charge left.' : `Smite is between casts: ${res.readyIn?.toFixed(1)} s.`);
    } else {
      strike.current = { id: Date.now(), at: performance.now(), by: 'you', dmg: r.threshold };
      setNote(res.kill ? '' : `Too early: ${n0(r.casts[r.casts.length - 1].hpBefore - r.threshold)} health above your Smite — the charge is spent.`);
    }
    finishIfOver();
    rerender();
  }, [now, start, finishIfOver]);

  // the clock
  const running = !!round.current && !round.current.over;
  useEffect(() => {
    if (!running || manual) return;
    let id = 0;
    const tick = () => {
      const r = round.current;
      if (!r || r.over) return;
      r.advance(now());
      finishIfOver();
      rerender();
      if (!r.over) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [running, manual, now, finishIfOver]);

  // the test clock
  useEffect(() => {
    if (!manual) return;
    window.__gvSmite = {
      advance: (ms: number) => { manualT.current += ms / 1000; round.current?.advance(manualT.current); finishIfOver(); rerender(); },
      state: () => { const r = round.current; return r ? { t: r.t, hp: r.hp, max: r.max, threshold: r.threshold, crossedAt: r.crossedAt, enemyAt: r.enemyAt, charges: r.charges, result: r.over } : null; },
    };
    return () => { delete window.__gvSmite; };
  }, [manual, finishIfOver]);

  // the Smite key (and rebinding)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (binding) {
        if (e.key === 'Escape') { setBinding(false); setBindMsg(''); return; }
        e.preventDefault();
        if (bindable(e.key)) { setKey(e.key.toLowerCase()); writeKey(e.key); setBinding(false); setBindMsg(`Smite is now ${e.key.toUpperCase()}.`); }
        else setBindMsg(/^[cx]$/i.test(e.key) ? 'C and X are site shortcuts — pick another key.' : 'Use a letter or a digit.');
        return;
      }
      if (e.repeat || e.key.toLowerCase() !== key) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'TEXTAREA' || el.isContentEditable || (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'range'))) return;
      if (document.querySelector('[role=dialog][aria-modal=true]')) return;
      if (round.current?.over) return;   // never restart by accident
      e.preventDefault();
      smite();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [binding, key, smite]);

  const r = round.current;
  const hp = r ? r.hp : maxHp;
  const max = r ? r.max : maxHp;
  const thr = tier.monsterDamage;
  const inRange = !!r && !r.over && hp <= thr;
  const outcome = r?.over ?? null;
  const tNow = r ? r.t : 0;
  const killed = !!outcome;
  const sinceHit = r && r.lastHitAt >= 0 ? (tNow - r.lastHitAt) * 1000 : Infinity;
  const anim = killed ? 'slain' : !reduced && sinceHit < 110 ? 'hit' : 'idle';
  const scale = mobile ? 3 : 4;
  const st = strike.current;
  const strikeOn = !!st && performance.now() - st.at < 340;
  useEffect(() => { if (!strikeOn) return; const t = window.setTimeout(rerender, 360); return () => window.clearTimeout(t); }, [strikeOn, st?.id]);
  const best = scores.best[diff.id] ?? { bestStreak: 0, bestMs: null };
  const cdLeft = r ? Math.max(0, r.nextCastAt - tNow) : 0;

  const onPointer = (e: RPointerEvent) => { e.preventDefault(); smite(); };
  const onKeyClick = (e: RMouseEvent) => { if (e.detail === 0) smite(); };   // Enter / Space on the button

  return (
    <div className="page smite">
      <div className="wrap">
        <header className="smite__head">
          <div>
            <p className="label"><Link to="/?tab=damage">← Damage tab</Link></p>
            <h1 className="smite__title">Smite trainer</h1>
            <p className="muted smite__lede">Secure the objective: smite when its health is at or below your Smite’s damage — before the enemy jungler does.</p>
          </div>
          <Help title="How to play" label="How to play" testid="smite-help" align="right">
            <p>Press <strong>Start</strong>. Your team brings the monster down with steady damage and bursts. When its health is at or below your Smite (the gold line on the bar), press <strong>{key.toUpperCase()}</strong> or tap <strong>SMITE</strong>.</p>
            <p><strong>Too early</strong> deals the damage but wastes the charge: the next cast is 15 s away (2 charges, as in the game). From Normal up the enemy jungler smites once the monster is in range of their Smite, after a human-like reaction time.</p>
            <p>Health comes from the {data.meta.patch} game data: the game time gives an average champion level, which sets the monster’s level. Smite does not scale with your level; its tier does (600 / 1,000 / 1,400 true damage).</p>
          </Help>
        </header>

        <div className="smite__grid">
          <section className="smite__arena" aria-label={`${monster.name} — smite it when its health is at or below ${n0(thr)}`} data-testid="smite-arena" data-phase={!r ? 'idle' : outcome ? 'over' : 'running'}>
            <div className="smite__bar">
              <span className="smite__name"><img src={`${B}img/monster/${monster.icon}`} width={20} height={20} alt="" />{monster.name} <span className="smite__lvl">Lv {level}</span></span>
              <span className="smite__hpnum" data-testid="smite-hp"><span className="smite__num">{n0(hp)}</span> / <span className="smite__num">{n0(max)}</span></span>
            </div>
            <div className={cx('smite__health', inRange && 'is-range')} role="meter" aria-label={`${monster.name} health`} aria-valuemin={0} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(hp)} data-testid="smite-health">
              <span className="smite__fill" style={{ width: `${clamp(hp / max, 0, 1) * 100}%` }} />
              <span className="smite__line" style={{ left: `${clamp(thr / max, 0, 1) * 100}%` }} data-testid="smite-threshold" data-hp={thr} />
              <span className="smite__linelabel" style={{ left: `${clamp(thr / max, 0, 1) * 100}%` }}>Smite {n0(thr)}</span>
            </div>
            <div className="smite__stage">
              <div className="smite__monster" data-anim={anim}>
                <Sprite id={spriteFor(monster)} anims={anim} scale={scale} still={reduced && anim === 'idle'} />
                {strikeOn && !reduced && <span className={cx('smite__strike', st!.by === 'enemy' && 'is-enemy')} data-testid="smite-strike" data-by={st!.by}><Sprite key={st!.id} id="smite" anims="strike" scale={scale} /></span>}
                {strikeOn && !reduced && <span className={cx('smite__float', st!.by === 'enemy' && 'is-enemy')} key={`f${st!.id}`}>-{n0(st!.dmg)}</span>}
              </div>
              {!r && <button type="button" className="smite__start" onClick={start} data-testid="smite-start">Start <span className="smite__kbd">{key.toUpperCase()}</span></button>}
              {inRange && reduced && <p className="smite__cue" data-testid="smite-cue">In range — smite now</p>}
              {outcome && <Result r={r!} res={outcome} name={monster.name} scores={scores} best={best} againRef={againRef} onAgain={start} />}
            </div>
            <div className="smite__hud">
              <div className="smite__charges" aria-label={`Smite charges: ${r ? r.charges : data.smite.charges} of ${data.smite.charges}`} data-testid="smite-charges" data-left={r ? r.charges : data.smite.charges}>
                {Array.from({ length: data.smite.charges }, (_, i) => {
                  const used = r ? i >= r.charges : false;
                  return (
                    <span key={i} className={cx('smite__charge', used && 'is-used')}>
                      <img src={`${B}img/summoner/${tier.icon}`} width={36} height={36} alt="" />
                      {!used && cdLeft > 0 && <span className="smite__sweep" style={{ background: `conic-gradient(rgba(4, 14, 16, 0.78) ${(cdLeft / data.smite.cooldown) * 360}deg, transparent 0)` }} />}
                    </span>
                  );
                })}
                {cdLeft > 0 && !outcome && <span className="smite__cd smite__num" data-testid="smite-cd">{Math.ceil(cdLeft)}s</span>}
              </div>
              <button type="button" ref={smiteRef} className={cx('smite__btn', inRange && 'is-range', shake && 'is-shake')} onPointerDown={onPointer} onClick={onKeyClick} disabled={!!outcome} data-testid="smite-btn" aria-label={`Smite (${key.toUpperCase()})`}>
                SMITE <span className="smite__kbd">{key.toUpperCase()}</span>
              </button>
              <span className="smite__time smite__num" data-testid="smite-time">{r ? `${tNow.toFixed(1)}s` : '—'}</span>
            </div>
            <p className="smite__note" role="status" data-testid="smite-note">{note}</p>
          </section>

          <aside className="smite__side">
            <section className="smite__panel" aria-label="Round setup">
              <h2 className="smite__ptitle">Monster</h2>
              <div className="smite__plaques" role="radiogroup" aria-label="Monster">
                {monsters.map((m) => (
                  <button key={m.id} type="button" role="radio" aria-checked={m.id === monster.id} className={cx('smite__plaque smite__plaque--mon', m.id === monster.id && 'is-on')} onClick={() => set({ m: m.id, min: null })} data-testid={`smite-m-${m.id}`} title={m.name}>
                    <img src={`${B}img/monster/${m.icon}`} width={24} height={24} alt="" /><span>{m.kind === 'drake' ? m.name.replace(' Drake', '') : m.kind === 'baron' ? 'Baron' : 'Elder'}</span>
                  </button>
                ))}
              </div>
              <h2 className="smite__ptitle"><label htmlFor="smite-min">Game time</label></h2>
              <div className="smite__time-row">
                <input id="smite-min" type="range" min={minMinute(monster)} max={40} step={1} value={minute} onChange={(e) => set({ min: Number(e.target.value) })} data-testid="smite-minute" aria-valuetext={`${minute} minutes, level ${level}`} />
                <output htmlFor="smite-min" className="smite__val smite__num" data-testid="smite-minute-value">{mmss(minute)}</output>
              </div>
              <p className="smite__facts" data-testid="smite-facts">Level <span className="smite__num">{level}</span> · <span className="smite__num">{n0(maxHp)}</span> health{monster.spawn.firstSpawn ? ` · spawns ${Math.floor(monster.spawn.firstSpawn / 60)}:00` : ''}</p>
              <h2 className="smite__ptitle">Smite tier</h2>
              <div className="smite__plaques" role="radiogroup" aria-label="Smite tier">
                {data.smite.tiers.map((t) => (
                  <button key={t.id} type="button" role="radio" aria-checked={t.id === tier.id} className={cx('smite__plaque', t.id === tier.id && 'is-on')} onClick={() => set({ tier: t.id })} data-testid={`smite-tier-${t.id}`}>
                    <img src={`${B}img/summoner/${t.icon}`} width={20} height={20} alt="" /><span>{t.name.replace(' Smite', '')} <span className="smite__num">{n0(t.monsterDamage)}</span></span>
                  </button>
                ))}
              </div>
              <h2 className="smite__ptitle">Difficulty</h2>
              <div className="smite__plaques" role="radiogroup" aria-label="Difficulty">
                {DIFFICULTIES.map((d) => <button key={d.id} type="button" role="radio" aria-checked={d.id === diff.id} className={cx('smite__plaque', d.id === diff.id && 'is-on')} onClick={() => set({ diff: d.id })} data-testid={`smite-diff-${d.id}`}>{d.label}</button>)}
              </div>
              <p className="smite__facts">{diff.blurb}</p>
              <h2 className="smite__ptitle">Smite key</h2>
              <div className="smite__keys">
                <span className="smite__kbd smite__kbd--big" data-testid="smite-key">{key.toUpperCase()}</span>
                <button type="button" className="smite__plaque" onClick={() => { setKey('d'); writeKey('d'); }} aria-pressed={key === 'd'} data-testid="smite-key-d">D</button>
                <button type="button" className="smite__plaque" onClick={() => { setKey('f'); writeKey('f'); }} aria-pressed={key === 'f'} data-testid="smite-key-f">F</button>
                <button type="button" className={cx('smite__plaque', binding && 'is-on')} onClick={() => { setBinding((b) => !b); setBindMsg(''); }} aria-pressed={binding} data-testid="smite-rebind">{binding ? 'Press a key…' : 'Other key'}</button>
              </div>
              {bindMsg && <p className="smite__facts" role="status" data-testid="smite-bind-msg">{bindMsg}</p>}
            </section>
            <section className="smite__panel" aria-label="Your scores" data-testid="smite-scores">
              <h2 className="smite__ptitle">Scores <span className="smite__muted">— {diff.label}, this browser only</span></h2>
              <dl className="smite__stats">
                <div><dt>Streak</dt><dd className="smite__num" data-testid="smite-streak">{scores.streak}</dd></div>
                <div><dt>Best streak</dt><dd className="smite__num" data-testid="smite-best-streak">{best.bestStreak}</dd></div>
                <div><dt>Best reaction</dt><dd className="smite__num" data-testid="smite-best-ms">{best.bestMs === null ? '—' : `${best.bestMs} ms`}</dd></div>
                <div><dt>Secured</dt><dd className="smite__num">{scores.secured} / {scores.played}</dd></div>
              </dl>
            </section>
          </aside>
        </div>
        <p className="sr-only" aria-live="assertive" data-testid="smite-live">{announce}</p>
      </div>
    </div>
  );
}

function outcomeText(res: RoundResult, r: SmiteRound, name: string): string {
  switch (res.outcome) {
    case 'secured': return `Secured ${name}: ${res.marginMs} ms after it came in range, ${n0(res.hpAtSmite ?? 0)} health left when you smote.${r.enemyReactionMs ? ` The enemy would have smitten after ${r.enemyReactionMs} ms.` : ''}`;
    case 'stolen': return `Stolen: the enemy jungler smote ${r.enemyReactionMs} ms after ${name} came in range.`;
    case 'wasted': return `Wasted: you smote ${n0(res.earlyByHp ?? 0)} health too early and lost ${name}${r.casts.some((c) => c.by === 'enemy') ? ' to the enemy jungler' : ''}.`;
    default: return `Late: your team finished ${name} ${res.lateByMs ?? 0} ms after it came in range — no Smite.`;
  }
}

const TITLE: Record<RoundResult['outcome'], string> = { secured: 'Secured!', stolen: 'Stolen', wasted: 'Wasted', late: 'Too late' };

function Result({ r, res, name, scores, best, againRef, onAgain }: { r: SmiteRound; res: RoundResult; name: string; scores: Scores; best: { bestStreak: number; bestMs: number | null }; againRef: React.RefObject<HTMLButtonElement>; onAgain: () => void }) {
  const lines = useMemo(() => {
    const l: { k: string; v: string; id: string }[] = [];
    if (res.outcome === 'secured') {
      l.push({ k: 'Reaction', v: `${res.marginMs} ms`, id: 'margin' });
      l.push({ k: 'Health at Smite', v: n0(res.hpAtSmite ?? 0), id: 'hp' });
      if (r.enemyReactionMs) l.push({ k: 'Enemy would have', v: `${r.enemyReactionMs} ms`, id: 'enemy' });
    } else if (res.outcome === 'stolen') {
      l.push({ k: 'Enemy smote after', v: `${r.enemyReactionMs} ms`, id: 'enemy' });
      l.push({ k: 'You', v: 'had not smitten', id: 'margin' });
    } else if (res.outcome === 'wasted') {
      l.push({ k: 'Too early by', v: `${n0(res.earlyByHp ?? 0)} health`, id: 'hp' });
      l.push({ k: 'Next cast', v: '15 s later', id: 'margin' });
    } else {
      l.push({ k: 'In range for', v: `${res.lateByMs ?? 0} ms`, id: 'margin' });
    }
    return l;
  }, [res, r]);
  return (
    <div className={cx('smite__result', `is-${res.outcome}`)} data-testid="smite-result" data-outcome={res.outcome}>
      <p className="smite__rtitle">{TITLE[res.outcome]}</p>
      <p className="smite__rsub">{outcomeText(res, r, name)}</p>
      <dl className="smite__rlines">{lines.map((x) => <div key={x.id}><dt>{x.k}</dt><dd className="smite__num" data-testid={`smite-r-${x.id}`}>{x.v}</dd></div>)}</dl>
      <p className="smite__rstreak">Streak <span className="smite__num">{scores.streak}</span> · best <span className="smite__num">{best.bestStreak}</span>{best.bestMs !== null ? <> · fastest <span className="smite__num">{best.bestMs} ms</span></> : null}</p>
      <button type="button" ref={againRef} className="smite__again" onClick={onAgain} data-testid="smite-again">Again</button>
    </div>
  );
}
