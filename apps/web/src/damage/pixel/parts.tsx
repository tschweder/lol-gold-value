/**
 * The rune strip, the proc effects on the dummy, the inventory bar and "Your damage by source"
 * (docs/SPEC-dummy-runes-items-smite.md §4). Live state comes from `FightSessionState.runes` / `.items`; one-shot
 * effects from the events' `procId`. Reduced motion: still frames and text badges instead of animations.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { ChampionKit } from '@/engine';
import type { FightSessionState, PlayerAction } from '@/engine/fightSession';
import { clamp, cx, fmtNum, fmtPct } from '@/lib/format';
import { Sprite, animMs, useSprites } from './sprites';
import { RUNE, eventIcon, fxForEvent, isShard, itemIcon, runeIcon, sourceInfo } from './fx';
import type { Floater } from './usePlaySession';

type Rune = FightSessionState['runes'][number];
type Item = FightSessionState['items'][number];
const n0 = (v: number) => fmtNum(Math.round(v), 0).replace('−', '-');
const sweep = (frac: number, color = 'rgba(4, 14, 16, 0.78)'): CSSProperties => ({ background: `conic-gradient(${color} ${clamp(frac, 0, 1) * 360}deg, transparent 0)` });
const secs = (v: number) => (v < 1 ? v.toFixed(1) : String(Math.ceil(v)));

// ------------------------------------------------------------------ rune strip

export function RuneStrip({ s, reduced }: { s: FightSessionState; reduced: boolean }) {
  if (!s.runes.length) return null;
  return (
    <div className="px__runes" role="list" aria-label="Rune page" data-testid="px-runes">
      {s.runes.map((r, i) => <RuneChip key={`${i}-${r.id}`} r={r} reduced={reduced} />)}
    </div>
  );
}

function runeTitle(r: Rune): string {
  const bits = [r.name];
  if (r.stacks) bits.push(`${r.stacks.current}/${r.stacks.max} stacks`);
  if (r.cooldown && r.cooldown.remaining > 0) bits.push(`cooldown ${r.cooldown.remaining.toFixed(1)} s`);
  if (r.window) bits.push(r.id === RUNE.hail ? `${r.window.remaining} fast attacks left` : `window ${r.window.remaining.toFixed(1)} s`);
  if (r.chargeUp) bits.push(`charging ${r.chargeUp.remaining.toFixed(1)} s`);
  if (r.state !== 'idle') bits.push(r.state);
  return bits.join(' · ');
}

function RuneChip({ r, reduced }: { r: Rune; reduced: boolean }) {
  const size = r.keystone ? 'is-key' : isShard(r.id) ? 'is-shard' : 'is-minor';
  const cd = r.cooldown && r.cooldown.remaining > 0 ? r.cooldown : null;
  return (
    <span role="listitem" className={cx('px__rune', size, `is-${r.state}`)} title={runeTitle(r)} aria-label={runeTitle(r)} data-testid={`px-rune-${r.id}`} data-state={r.state}>
      <img src={runeIcon(r.icon)} alt="" draggable={false} />
      {cd && <span className="px__sweep" style={sweep(cd.remaining / Math.max(0.01, cd.total))} data-testid={`px-rune-cd-${r.id}`} />}
      {cd && r.keystone && <span className="px__rnum">{secs(cd.remaining)}</span>}
      {r.chargeUp && <Sprite id="rune.grasp-ring" anims={`charge${clamp(4 - Math.ceil(r.chargeUp.remaining), 0, 4)}`} scale={r.keystone ? 3 : 2} still className="px__rring" />}
      {r.id === RUNE.grasp && r.state === 'ready' && <Sprite id="rune.grasp-ring" anims="ready" scale={r.keystone ? 3 : 2} still className="px__rring" />}
      {r.window && <span className="px__rwin" data-testid={`px-rune-win-${r.id}`}>{r.id === RUNE.hail ? `×${r.window.remaining}` : `${r.window.remaining.toFixed(1)}s`}</span>}
      {r.stacks && <RunePips r={r} still={reduced} />}
    </span>
  );
}

function RunePips({ r, still }: { r: Rune; still: boolean }) {
  const st = r.stacks!;
  const full = st.current >= st.max;
  const inner = st.max > 0 && st.max <= 8
    ? Array.from({ length: st.max }, (_, i) => {
      const on = i < st.current;
      if (r.id === RUNE.lethalTempo) return <Sprite key={i} id="rune.lethal-tempo-pip" anims={full ? 'max' : on ? 'filled' : 'empty'} scale={1} still={still} className="px__pip" />;
      if (r.id === RUNE.conqueror) return <Sprite key={i} id="rune.conqueror-pip" anims={full ? 'full' : on ? 'filled' : 'empty'} scale={1} still={still} className="px__pip" />;
      return <i key={i} className={cx('px__pipsq', on && 'is-on', full && 'is-full')} />;
    })
    : <span className="px__rcount">{st.current}/{st.max}</span>;
  return <span className={cx('px__rpips', full && 'is-full')} data-testid={`px-rune-stacks-${r.id}`} data-current={st.current} data-max={st.max}>{inner}</span>;
}

// ------------------------------------------------------------------ effects on the dummy

interface Transient { id: number; sprite: string; anims: string[]; label: string; born: number; ttl: number; at: string }
const AT: Record<string, { left: string; top: string }> = { center: { left: '50%', top: '48%' }, head: { left: '50%', top: '10%' }, feet: { left: '50%', top: '88%' }, left: { left: '16%', top: '30%' }, right: { left: '82%', top: '18%' }, chest: { left: '50%', top: '34%' } };

/** One-shot effects from proc events, stack pops from state changes, and the persistent rune states. */
export function ProcFx({ floaters, s, reduced }: { floaters: Floater[]; s: FightSessionState; reduced: boolean }) {
  const idx = useSprites();
  const now = performance.now();
  // stack pops (Lethal Tempo after each auto, Conqueror per stack) from the state
  const prev = useRef<Record<number, number>>({});
  const [pops, setPops] = useState<Transient[]>([]);
  const nextId = useRef(1);
  useEffect(() => {
    const add: Transient[] = [];
    for (const r of s.runes) {
      const cur = r.stacks?.current ?? 0;
      const was = prev.current[r.id] ?? 0;
      if (cur > was && (r.id === RUNE.lethalTempo || r.id === RUNE.conqueror)) {
        const lt = r.id === RUNE.lethalTempo;
        add.push({ id: nextId.current++, sprite: lt ? 'rune.lethal-tempo-pip' : 'rune.conqueror-pip', anims: [lt ? (cur >= (r.stacks?.max ?? 99) ? 'max' : 'pop') : (cur >= (r.stacks?.max ?? 99) ? 'full' : 'filled')], label: `${r.name} ${cur}/${r.stacks?.max}`, born: performance.now(), ttl: 420, at: 'chest' });
      }
      prev.current[r.id] = cur;
    }
    if (add.length) setPops((p) => [...p.filter((x) => performance.now() - x.born < x.ttl), ...add]);
  }, [s]);
  useEffect(() => {
    if (!pops.length) return;
    const t = window.setTimeout(() => setPops((p) => p.filter((x) => performance.now() - x.born < x.ttl)), 450);
    return () => window.clearTimeout(t);
  }, [pops]);

  const oneShots: Transient[] = [];
  for (const f of floaters) {
    const spec = fxForEvent(f.e, f.what);
    if (!spec) continue;
    const ttl = spec.ttl ?? Math.max(280, animMs(idx, spec.sprite, spec.anims));
    if (now - f.born < ttl) oneShots.push({ id: f.id, sprite: spec.sprite, anims: spec.anims, label: spec.label, born: f.born, ttl, at: spec.at ?? 'center' });
  }
  // persistent rune states on the dummy
  const persistent: { key: string; sprite: string; anims: string; label: string; at: string }[] = [];
  for (const r of s.runes) {
    const st = r.stacks;
    if (r.id === RUNE.conqueror && st && st.current >= st.max && st.max > 0) persistent.push({ key: 'conq', sprite: 'rune.conqueror-flame', anims: 'loop', label: 'Conqueror: full stacks', at: 'feet' });
    if (r.id === RUNE.pta && st && st.current > 0 && st.current < 3) persistent.push({ key: 'pta', sprite: 'rune.press-the-attack', anims: `mark${st.current}`, label: `Press the Attack ${st.current}/3`, at: 'head' });
    if (r.id === RUNE.pta && r.state === 'active' && !(st && st.current > 0)) persistent.push({ key: 'pta', sprite: 'rune.press-the-attack', anims: 'mark3', label: 'Press the Attack: exposed', at: 'head' });
    if (r.id === RUNE.firstStrike && r.window) persistent.push({ key: 'fs', sprite: 'rune.first-strike-coin', anims: 'spin', label: `First Strike ${r.window.remaining.toFixed(1)} s`, at: 'right' });
    if (r.id === RUNE.hail && r.window) persistent.push({ key: 'hob', sprite: 'rune.hail-of-blades', anims: 'rain', label: `Hail of Blades ×${r.window.remaining}`, at: 'right' });
    if (r.id === RUNE.phaseRush && r.state === 'active') persistent.push({ key: 'pr', sprite: 'rune.phase-rush', anims: 'streak', label: 'Phase Rush', at: 'left' });
    if (r.id === RUNE.lethalTempo && reduced && st && st.current > 0) persistent.push({ key: 'lt', sprite: 'rune.lethal-tempo-pip', anims: 'filled', label: `Lethal Tempo ${st.current}/${st.max}`, at: 'chest' });
  }
  const all = [...oneShots, ...pops.filter((p) => now - p.born < p.ttl)];
  if (reduced) {
    // text badges, no motion
    const labels = [...persistent.map((p) => ({ key: p.key, label: p.label })), ...all.map((t) => ({ key: `t${t.id}`, label: t.label }))];
    return (
      <div className="px__badges" data-testid="px-badges">
        {labels.slice(0, 5).map((b) => <span key={b.key} className="px__badge" data-testid="px-badge">{b.label}</span>)}
      </div>
    );
  }
  return (
    <div className="px__fx" aria-hidden>
      {persistent.map((p) => <span key={p.key} className="px__fxi" style={AT[p.at]} data-testid="px-fx" data-fx={p.sprite} data-persist="1"><Sprite id={p.sprite} anims={p.anims} scale={3} /></span>)}
      {all.map((t) => <span key={t.id} className="px__fxi is-shot" style={AT[t.at]} data-testid="px-fx" data-fx={t.sprite}><Sprite id={t.sprite} anims={t.anims} scale={t.sprite.endsWith('pip') ? 3 : 4} /></span>)}
    </div>
  );
}

// ------------------------------------------------------------------ inventory

export function ItemBar({ s, onAct, used, shake, reduced }: { s: FightSessionState; onAct: (a: PlayerAction) => void; used: Record<number, number>; shake: string | null; reduced: boolean }) {
  const now = performance.now();
  return (
    <div className="px__inv" role="group" aria-label="Items: click an active, or keys 1–6 while the dummy has focus" data-testid="px-inv">
      <span className="px__invhint" aria-hidden>1–6</span>
      {[1, 2, 3, 4, 5, 6].map((slot) => {
        const it = s.items.find((x) => x.slot === slot);
        if (!it) return <span key={slot} className="px__islot is-empty" data-testid={`px-item-${slot}`} data-empty="1"><span className="px__ikey">{slot}</span></span>;
        return <ItemSlot key={slot} it={it} onAct={onAct} usedAgo={used[slot] ? now - used[slot] : Infinity} shake={shake === `I${slot}`} reduced={reduced} />;
      })}
    </div>
  );
}

function ItemSlot({ it, onAct, usedAgo, shake, reduced }: { it: Item; onAct: (a: PlayerAction) => void; usedAgo: number; shake: boolean; reduced: boolean }) {
  const a = it.active;
  const p = it.passive;
  const label = p?.label ?? '';
  const spellblade = !!p && /spellblade/i.test(label);
  const energized = !!p && /energi[sz]ed/i.test(label);
  const charged = p?.state === 'ready';
  const pcd = p?.state === 'cooldown' && p.cooldown && p.cooldown.remaining > 0 ? p.cooldown : null;
  const acd = a && a.readyIn > 0 ? a : null;
  const justUsed = usedAgo < 650;
  const title = [it.name, a ? `Active: ${a.name}${acd ? ` (ready in ${acd.readyIn.toFixed(1)} s)` : ' (ready)'}` : null, label || null, p?.stacks ? `${p.stacks.current}/${p.stacks.max}` : null].filter(Boolean).join(' · ');
  const body = (
    <>
      <img src={itemIcon(it.icon)} width={36} height={36} alt="" draggable={false} />
      {pcd && <span className="px__sweep px__sweep--passive" style={sweep(pcd.remaining / Math.max(0.01, pcd.total))} data-testid={`px-item-pcd-${it.slot}`} />}
      {acd && <span className="px__sweep" style={sweep(acd.readyIn / Math.max(0.01, acd.cooldown))} data-testid={`px-item-cd-${it.slot}`} />}
      {acd && <span className="px__cdnum px__cdnum--sm">{secs(acd.readyIn)}</span>}
      {charged && spellblade && !reduced && <Sprite id="item.spellblade-ring" anims="glow" scale={3} className="px__iring" />}
      {charged && energized && !reduced && <Sprite id="item.energized-spark" anims="spark" scale={2} className="px__ispark" />}
      {p?.stacks && <span className="px__istacks" data-testid={`px-item-stacks-${it.slot}`} data-current={p.stacks.current}>{p.stacks.current}/{p.stacks.max}</span>}
      {justUsed && (reduced ? <span className="px__iused" data-testid={`px-item-used-${it.slot}`}>used</span> : <><Sprite id="item.proc-flash" anims="flash" scale={2} className="px__iflash" /><span className="px__iused" data-testid={`px-item-used-${it.slot}`}>used</span></>)}
      <span className="px__ikey">{it.slot}</span>
    </>
  );
  const cls = cx('px__islot', a && 'is-active', charged && 'is-charged', spellblade && 'is-spellblade', shake && 'is-shake', acd && 'is-cd');
  const common = { className: cls, title, 'data-testid': `px-item-${it.slot}`, 'data-item': it.id, 'data-charged': charged ? 'true' : 'false' } as const;
  return a
    ? <button type="button" {...common} onClick={() => onAct(`I${it.slot}` as PlayerAction)} aria-label={`${it.slot}: ${it.name}, ${a.name}${acd ? `, ready in ${acd.readyIn.toFixed(1)} seconds` : ', ready'}`} data-ready={acd ? 'false' : 'true'}>{body}</button>
    : <span {...common} role="img" aria-label={title}>{body}</span>;
}

// ------------------------------------------------------------------ your damage by source

export function SourceList({ s, kit, started }: { s: FightSessionState; kit: ChampionKit; started: boolean }) {
  const rows = [...s.bySource].filter((r) => r.damage > 0).sort((x, y) => y.damage - x.damage);
  const total = Math.max(1, s.totalDamage);
  return (
    <section className="px__panel px__src" aria-label="Your damage by source" data-testid="px-sources">
      <h3 className="px__ptitle">Your damage by source</h3>
      {!started || !rows.length ? <p className="px__mit">Hit the dummy: every ability, attack, item and rune is listed on its own.</p> : (
        <ul className="px__srclist">
          {rows.map((r) => {
            const info = sourceInfo(r.source, s, kit, r.label);
            return (
              <li key={r.source} className={`px__srcrow is-${info.group}`} data-testid="px-src-row" data-source={r.source}>
                {info.icon ? <img src={info.icon} width={18} height={18} alt="" /> : <i className="px__srcdot" />}
                <span className="px__srcname" title={r.label}>{info.label}</span>
                <span className="px__num px__srcval">{n0(r.damage)}</span>
                <span className="px__num px__srcpct">{fmtPct(r.damage / total)}</span>
                <span className="px__srcbar" style={{ width: `${clamp(r.damage / total, 0, 1) * 100}%` }} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** The icon + label marker next to a floating number (items and runes), so a proc never reads as the attack. */
export function FloatMarker({ f, s, kit }: { f: Floater; s: FightSessionState | null; kit: ChampionKit }) {
  const m = eventIcon(f.e, s, kit);
  if (m.icon) return <img className="px__ficon" src={m.icon} width={16} height={16} alt="" />;
  if (f.kind === 'proc') return <i className="px__fdot" />;
  return null;
}
