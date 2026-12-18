/** Per-cast cards: every ability, the auto attack, item and rune procs (one cast against the dummy). */
import { Fragment, useState } from 'react';
import type { ChampionKit, EffectPart } from '@/engine';
import type { AbilityDamage, DamageLine, DamageReport } from '@/engine/damage';
import { useApp } from '@/state/app';
import { NumberStepper } from '@/components/NumberStepper';
import { ItemIcon } from '@/components/ui';
import { RuneIcon } from '@/runes/RuneEditor';
import { clamp, cx, fmtNum, fmtPct } from '@/lib/format';
import type { useDamageState } from './state';
import { dmg, TYPE_LABEL } from './shared';

const base = import.meta.env.BASE_URL;

/** All cards plus the calculator's warnings. */
export function AbilityCards({ kit, st, report, curHp }: { kit: ChampionKit; st: ReturnType<typeof useDamageState>; report: DamageReport; curHp: number }) {
  return (
    <>
      <div className="acards" data-testid="ability-cards">
        {report.abilities.map((a) => <AbilityCard key={a.slot} a={a} curHp={curHp} parts={(a.slot === 'P' ? kit.passive?.parts : kit.abilities[a.slot]?.parts) ?? []} hpPct={st.target.currentHealthPercent ?? 100} stacks={st.stacks[a.slot]} setStacks={(v) => st.setStacks(a.slot, v)} />)}
        <AutoCard report={report} curHp={curHp} />
        {report.itemProcs.map((p) => <ProcCard key={p.itemId} p={p} />)}
        {(report.runeProcs ?? []).map((p) => <ProcCard key={`r${p.runeId}`} p={{ itemId: p.runeId, name: p.name, lines: p.lines }} rune />)}
      </div>
      {report.warnings.length > 0 && (
        <ul className="notes dmg__warn" data-testid="damage-warnings">{report.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
      )}
    </>
  );
}

function SpellIcon({ a }: { a: AbilityDamage }) {
  // The engine passes the kit's icon file name; the pipeline self-hosts the images under img/spell and img/passive.
  const [failed, setFailed] = useState(false);
  if (!a.icon || failed) return null;
  return <img className="icon acard__icon" src={`${base}img/${a.slot === 'P' ? 'passive' : 'spell'}/${a.icon.split('/').pop()}`} width={44} height={44} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />;
}

function HealthShare({ value, curHp, suffix }: { value: number; curHp: number; suffix?: string }) {
  const pct = curHp > 0 ? (value / curHp) * 100 : 0;
  return (
    <div className="hshare" title={`${fmtNum(pct, 1)}% of the dummy’s current health${suffix ? ` ${suffix}` : ''}`}>
      <span className="hshare__track"><span className="hshare__fill" style={{ width: `${clamp(pct, 0, 100)}%` }} /></span>
      <span className="num hshare__pct">{fmtNum(pct, pct < 10 ? 1 : 0)}%{pct > 100 && <small> kills</small>}</span>
    </div>
  );
}

type Cond = { targetHealthBelowPercent?: number; targetHealthAbovePercent?: number; stacks?: number; empowered?: boolean; note?: string };

function LineRow({ l, cond, reason, suffix }: { l: DamageLine; cond?: Cond; reason?: string; suffix?: string }) {
  const type = l.kind === 'damage' ? l.damageType ?? 'true' : l.kind;
  const toggle = l.perSecond && l.totalOverDuration === undefined && l.duration === undefined;
  const total = l.perSecond ? l.totalOverDuration ?? l.afterMitigation * (l.duration ?? 1) : l.afterMitigation;
  const notCounted = l.counted === false;
  return (
    <li className={cx('dline', `dline--${type}`, notCounted && 'dline--alt')} data-type={type} data-counted={l.counted === undefined ? undefined : String(l.counted)}
      data-cond={cond?.targetHealthBelowPercent !== undefined ? 'below' : cond?.targetHealthAbovePercent !== undefined ? 'above' : cond?.stacks !== undefined ? 'stacks' : undefined}>
      <div className="dline__main">
        <span className="dline__label">{suffix ? l.label.replace(/\s*\([^)]*\)\s*$/, '') : l.label}{suffix && <small className="dim"> — {suffix}</small>}{l.hits > 1 && <small className="dim"> × {l.hits} hits</small>}{l.counted === true && <span className="tag tag--ok dline__counted">counted</span>}</span>
        <span className={cx('dtype', `dt-${type}`)}>{l.kind === 'damage' ? TYPE_LABEL[l.damageType ?? 'true'] : l.kind}</span>
        <span className="dline__nums num">
          {l.kind === 'damage' ? <><span className="dim" data-testid="line-raw">{dmg(l.raw)}</span> <span aria-hidden className="dim">→</span> <strong data-testid="line-after">{dmg(l.afterMitigation)}</strong></> : <strong data-testid="line-after">{dmg(l.raw)}</strong>}
          {l.perSecond && (toggle ? <small> per second while on</small> : <small> /s × {fmtNum(l.duration ?? 1, 1)} s = <strong>{dmg(total)}</strong></small>)}
        </span>
      </div>
      {notCounted && reason && <p className="dline__why" data-testid="not-counted"><span className="tag">not counted</span> {reason}</p>}
      {(l.blend || (l.modelledHitShare !== undefined && l.modelledHitShare < 1) || l.canCrit) && (
        <p className="dline__flags">
          {l.blend && <span className="tag tag--est" title={l.blend}>modelled average</span>}
          {l.blend && <span className="dim small"> {l.blend}</span>}
          {l.canCrit && <span className="tag">can crit</span>}
          {l.modelledHitShare !== undefined && l.modelledHitShare < 1 && <span className="dim small"> The fight model counts {fmtPct(l.modelledHitShare)} of this as landing; here it is shown in full.</span>}
        </p>
      )}
      <details className="steps dline__formula"><summary>formula</summary><p className="num small">{l.formula}</p>{l.notes?.map((n, i) => <p key={i} className="small dim">{n}</p>)}</details>
    </li>
  );
}

/** Why an alternative is not the one counted, in the dummy's current state. */
function whyNot(c: Cond | undefined, counted: DamageLine | undefined, countedCond: Cond | undefined, hpPct: number, stacksSet: boolean): string {
  const at = `the dummy is at ${fmtNum(hpPct, 0)}% health`;
  if (!c) return counted ? `this cast counts ${counted.label.toLowerCase()}` : '';
  if (c.targetHealthBelowPercent !== undefined && countedCond?.targetHealthAbovePercent === 100) return `the maximum, reached at ${fmtNum(c.targetHealthBelowPercent, 0)}% health or below — ${at}; the counted line is scaled to it`;
  if (c.targetHealthBelowPercent !== undefined) return `applies below ${fmtNum(c.targetHealthBelowPercent, 0)}% health — ${at}`;
  if (c.targetHealthAbovePercent !== undefined) return `applies above ${fmtNum(c.targetHealthAbovePercent, 0)}% health — ${at}`;
  if (c.stacks !== undefined) return stacksSet ? `the end point at ${c.stacks} stacks; the counted line is scaled to the stacks you set` : `at ${c.stacks} stacks — set the stacks on this card to choose`;
  return `${c.note ? `${c.note}; ` : ''}this card counts the more usual case${counted ? ` (${counted.label.toLowerCase()})` : ''}`;
}

/** Lines in kit order; alternatives (same `variantOf`) are grouped, the counted one first, the others as "or". */
function Lines({ lines, parts = [], hpPct = 100, stacksSet = false, stackValue }: { lines: DamageLine[]; parts?: EffectPart[]; hpPct?: number; stacksSet?: boolean; stackValue?: number }) {
  const condOf = (i: number) => (parts[i] as (EffectPart & { variantCondition?: Cond }) | undefined)?.variantCondition;
  const groups: { key: string; idx: number[] }[] = [];
  lines.forEach((l, i) => {
    const g = l.variantOf ? groups.find((x) => x.key === l.variantOf) : undefined;
    if (g) g.idx.push(i); else groups.push({ key: l.variantOf ?? `#${i}`, idx: [i] });
  });
  return (
    <ul className="dlines">
      {groups.map((g) => {
        if (g.idx.length === 1) return <LineRow key={g.key} l={lines[g.idx[0]]} />;
        const ordered = [...g.idx].sort((a, b) => Number(lines[b].counted === true) - Number(lines[a].counted === true));
        const ci = ordered.find((i) => lines[i].counted === true);
        return (
          <li key={g.key} className="dalt" data-testid="variant-group">
            <span className="dalt__label">alternatives — one counts</span>
            <ul className="dlines">{ordered.map((i, j) => <Fragment key={i}>{j > 0 && <li className="dalt__or" aria-hidden>or</li>}<LineRow l={lines[i]} cond={condOf(i)} suffix={lines[i].counted && stacksSet && condOf(i)?.stacks !== undefined ? `at ${stackValue} stacks` : lines[i].counted && condOf(i)?.targetHealthAbovePercent === 100 && hpPct < 100 ? `at ${fmtNum(hpPct, 0)}% health` : undefined} reason={lines[i].counted === false ? whyNot(condOf(i), ci !== undefined ? lines[ci] : undefined, ci !== undefined ? condOf(ci) : undefined, hpPct, stacksSet) : undefined} /></Fragment>)}</ul>
          </li>
        );
      })}
    </ul>
  );
}

function AbilityCard({ a, curHp, parts, hpPct, stacks, setStacks }: { a: AbilityDamage; curHp: number; parts: EffectPart[]; hpPct: number; stacks?: number; setStacks: (v: number | null) => void }) {
  const notModelled = a.quality === 'not-modelled' || a.lines.length === 0;
  // a stacks alternative group (Darius R, Tristana E): its stack range, and the stacks this cast uses
  const stackConds = parts.map((p) => (p as EffectPart & { variantCondition?: Cond }).variantCondition?.stacks).filter((x): x is number => x !== undefined);
  const stackRange = stackConds.length >= 2 ? [Math.min(...stackConds), Math.max(...stackConds)] as const : null;
  const countedStacks = a.lines.map((l, i) => (l.counted ? (parts[i] as EffectPart & { variantCondition?: Cond } | undefined)?.variantCondition?.stacks : undefined)).find((x) => x !== undefined);
  const stackValue = stacks ?? countedStacks ?? stackRange?.[1] ?? 0;
  const toggle = a.toggle;
  return (
    <article className={cx('acard', notModelled && 'acard--none')} data-slot={a.slot} data-testid={`card-${a.slot}`}>
      <header className="acard__head">
        <SpellIcon a={a} />
        <div className="acard__title">
          <h3><span className="src-key">{a.slot}</span> {a.name}</h3>
          <p className="acard__meta num">
            {a.slot !== 'P' && <span>{a.rank > 0 ? `rank ${a.rank}/${a.maxRank}` : 'not learned'}</span>}
            {a.cooldown !== undefined && a.rank > 0 && <span>{fmtNum(a.cooldown, a.cooldown < 10 ? 1 : 0)} s</span>}
            {a.cost && a.rank > 0 && <span>{a.cost.amount > 0 ? `${dmg(a.cost.amount)} ${a.cost.resource}${a.cost.perSecond ? '/s' : ''}` : ''}{a.cost.healthCost ? `${a.cost.amount > 0 ? ' + ' : ''}${dmg(a.cost.healthCost)} health` : ''}</span>}
          </p>
        </div>
        {a.quality === 'approximate' && <span className="tag tag--est" title="Part of this ability is a modelling average, not a game number">modelled average</span>}
      </header>
      {a.slot !== 'P' && a.rank === 0 ? <p className="muted small acard__empty">Not learned at this level — add a rank in the caster panel.</p>
        : notModelled ? <p className="muted small acard__empty" data-testid="not-modelled">No damage modelled for this ability (crowd control, mobility or an effect the data does not describe).</p>
        : <Lines lines={a.lines} parts={parts} hpPct={hpPct} stacksSet={stacks !== undefined} stackValue={stackValue} />}
      {stackRange && a.rank > 0 && (
        <div className="dfield acard__stacks" data-testid={`stacks-${a.slot}`}>
          <span className="dfield__label" id={`stk-${a.slot}`} title={`Stacks on the target, ${stackRange[0]} to ${stackRange[1]}`}>Target’s stacks</span>
          <NumberStepper labelledBy={`stk-${a.slot}`} value={stackValue} min={stackRange[0]} max={stackRange[1]} step={1} onChange={(v) => setStacks(v)} />
          {stacks !== undefined && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setStacks(null)}>Default</button>}
        </div>
      )}
      {!notModelled && a.rank > 0 && (toggle && a.totalAfterMitigation < 0.5 ? (
        <footer className="acard__foot">
          <span className="acard__total" data-testid="card-toggle"><strong className="num">{dmg(toggle.damagePerSecond)}</strong> per second while on</span>
          <HealthShare value={toggle.damagePerSecond} curHp={curHp} suffix="per second" />
        </footer>
      ) : (
        <footer className="acard__foot">
          <span className="acard__total">one cast <strong className="num" data-testid="card-total">{dmg(a.totalAfterMitigation)}</strong></span>
          <HealthShare value={a.totalAfterMitigation} curHp={curHp} />
          {toggle && <span className="acard__toggle muted small" data-testid="card-toggle">+ <span className="num">{dmg(toggle.damagePerSecond)}</span> per second while the toggle is on</span>}
        </footer>
      ))}
      {a.notes && a.notes.length > 0 && <details className="steps acard__notes"><summary>notes</summary><ul className="notes">{a.notes.map((n, i) => <li key={i}>{n}</li>)}</ul></details>}
    </article>
  );
}

function AutoCard({ report, curHp }: { report: DamageReport; curHp: number }) {
  const a = report.autoAttack;
  return (
    <article className="acard" data-slot="A" data-testid="card-A">
      <header className="acard__head">
        <div className="acard__title"><h3><span className="src-key">A</span> Auto attack</h3><p className="acard__meta num"><span>crit chance {fmtPct(a.critChance)}</span></p></div>
      </header>
      <ul className="dlines">
        <li className="dline dline--physical"><div className="dline__main"><span className="dline__label">Attack</span><span className="dtype dt-physical">physical</span><span className="dline__nums num"><span className="dim">{dmg(a.raw)}</span> <span className="dim" aria-hidden>→</span> <strong data-testid="aa-after">{dmg(a.afterMitigation)}</strong></span></div></li>
        {a.onHit.map((l, i) => <LineRow key={i} l={l} />)}
      </ul>
      <footer className="acard__foot"><span className="acard__total">one attack <strong className="num">{dmg(a.total)}</strong></span><HealthShare value={a.total} curHp={curHp} /></footer>
    </article>
  );
}

function ProcCard({ p, rune }: { p: DamageReport['itemProcs'][number]; rune?: boolean }) {
  const { view } = useApp();
  const it = rune ? undefined : view.itemById.get(p.itemId);
  const r = rune ? view.runes?.runeById.get(p.itemId) : undefined;
  return (
    <article className={cx('acard acard--proc', rune && 'acard--rune')} data-testid={rune ? 'card-rune' : 'card-proc'} data-rune={rune ? p.itemId : undefined}>
      <header className="acard__head">{it ? <ItemIcon item={it} size={44} className="acard__icon" /> : rune ? <RuneIcon id={p.itemId} size={44} className="acard__icon" /> : null}<div className="acard__title"><h3>{p.name}</h3><p className="acard__meta">{rune ? `rune${r?.row === 0 ? ' · keystone' : ''}` : 'item effect'}</p></div></header>
      <Lines lines={p.lines} />
    </article>
  );
}
