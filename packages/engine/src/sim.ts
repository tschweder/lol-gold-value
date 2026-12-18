// Target dummy: a deterministic timed fight simulation (docs/SPEC-dps.md §1). The fight itself runs inside the damage
// calculator (damage.ts, CalcInput.sim) so that every hit is computed by the same one-cast line code as damageCalc and
// the combo, on the same clock (procs re-arming on their cooldowns, charge-ups, amplifier durations, ramps). This file
// resolves the request (mode, priority, cast times, defaults), and turns the raw run into the FightSimResult.

import { CONSTANTS } from './constants.ts';
import type { AbilityDamage, CalcInput, ComboToken, DamageCalcRequest, DamageReport, SimSpec } from './damage.ts';
import { SIM_TICK, SIM_WEAVE_WAIT } from './damage.ts';
import type { AbilitySlot, ChampionKit } from './kit-types.ts';
import type { ActionResult, FightSession, FightSessionRequest, FightSessionState, FightSimRequest, FightSimResult } from './sim-types.ts';

/** Cast time of an ability the kit gives none for: a basic ability (instant-feel), and an ultimate. */
export const SIM_CAST_TIME_BASIC = 0.25;
export const SIM_CAST_TIME_ULTIMATE = 0.5;
/** The event list is cut after this many events (the totals, series and by-source rows always cover the whole fight). */
export const SIM_EVENT_CAP = 400;
/** Chart resolution of FightSimResult.series, s. */
export const SIM_SERIES_STEP = 0.25;

const SLOTS: AbilitySlot[] = ['Q', 'W', 'E', 'R'];
const r2 = (x: number) => Math.round(x * 100) / 100;

/** An ability whose damage grows as the target loses health (an execute): its alternatives or ratios read missing health. */
function isExecute(kit: ChampionKit, slot: AbilitySlot): boolean {
  return kit.abilities[slot].parts.some((p) => {
    const vc = (p as { variantCondition?: { targetHealthBelowPercent?: number } }).variantCondition;
    return vc?.targetHealthBelowPercent !== undefined || p.ratios.some((r) => r.stat === 'targetMissingHealth');
  });
}

/** Cast time of an ability: the kit's `castTime` (number or per rank) if present, else the documented defaults. */
export function castTimeFor(kit: ChampionKit, ranks: Record<AbilitySlot, number>): (slot: AbilitySlot) => number {
  return (slot) => {
    const a = kit.abilities[slot] as ChampionKit['abilities']['Q'] & { castTime?: number | number[] };
    if (a.castTime !== undefined) { const ct = Array.isArray(a.castTime) ? a.castTime[Math.max(0, (ranks[slot] || 1) - 1)] ?? a.castTime[0] : a.castTime; if (Number.isFinite(ct)) return Math.max(0, ct); }
    if (a.attackModifier || a.isToggle) return 0;
    return slot === 'R' ? SIM_CAST_TIME_ULTIMATE : SIM_CAST_TIME_BASIC;
  };
}

export function simulateWith(req: FightSimRequest, calc: (r: DamageCalcRequest, sim?: SimSpec) => DamageReport, kitOf: (id: string) => ChampionKit): FightSimResult {
  const kit = kitOf(req.championId);
  const warnings: string[] = [];
  const assumptions: string[] = [];
  const duration = Math.max(1, Math.min(60, Number.isFinite(req.duration) ? req.duration : 10));
  if (duration !== req.duration && req.duration !== undefined) warnings.push(`Duration ${req.duration} s is outside 1-60 s: ${duration} s used.`);
  const mode = req.mode ?? 'auto';
  const useUltimate = req.useUltimate ?? true, resources = req.resources ?? true, stopAtKill = req.stopAtKill ?? true;
  const base: DamageCalcRequest = { ...req };
  delete (base as { combo?: unknown }).combo;

  // the per-cast numbers (for the auto priority) - the same request without a simulation
  const r0 = calc(base);
  const info = (s: AbilitySlot) => r0.abilities.find((a) => a.slot === s) as AbilityDamage;
  const damaging = (s: AbilitySlot) => {
    const a = info(s);
    return !!a && a.rank > 0 && a.cooldown !== undefined && (a.totalAfterMitigation > 0 || (a.toggle?.damagePerSecond ?? 0) > 0);
  };

  // ---- priority
  let order: ComboToken[];
  const executes = new Set<AbilitySlot>();
  if (mode === 'autos-only') {
    order = ['A'];
    assumptions.push('Autos only: basic attacks and what rides on them (on-hit effects, item and rune procs); no ability is cast.');
  } else if (mode === 'custom') {
    const seen = new Set<string>();
    order = (req.priority ?? []).map((x) => String(x).toUpperCase()).filter((x): x is ComboToken => /^[QWERA]$/.test(x) && !seen.has(x) && (seen.add(x), true));
    if (!order.includes('A')) order.push('A');
    if ((req.priority ?? []).length !== order.filter((x) => x !== 'A' || (req.priority ?? []).includes('A')).length) warnings.push('priority: only Q, W, E, R and A are understood, each once; the others were ignored.');
    assumptions.push(`Custom priority ${order.join(' > ')}: at every moment the first ability in this order that is ready and affordable is cast; when the list reaches A, the champion attacks if its attack is ready (abilities after A are only cast while the attack is not ready). An ability that is not learned or has no cooldown (a passive) is skipped.`);
  } else {
    const basics = (['Q', 'W', 'E'] as AbilitySlot[]).filter(damaging).sort((a, b) => info(b).totalAfterMitigation - info(a).totalAfterMitigation || SLOTS.indexOf(a) - SLOTS.indexOf(b));
    const ult = useUltimate && damaging('R') ? (isExecute(kit, 'R') ? 'last' : 'first') : 'none';
    if (ult === 'last') executes.add('R');
    order = [...(ult === 'first' ? ['R' as const] : []), ...basics, ...(ult === 'last' ? ['R' as const] : []), 'A'];
    const skipped = SLOTS.filter((s) => info(s)?.rank > 0 && !damaging(s));
    assumptions.push(`Weaving: right after a cast, the champion attacks first when the attack would carry something - a charged spellblade (Sheen, Lich Bane, Trinity Force, Essence Reaver, Iceborn Gauntlet) or an ability that empowers the next attack - waiting up to ${SIM_WEAVE_WAIT} s for the attack to be ready before casting again.`);
        assumptions.push(`Auto rotation ${order.join(' > ')}: every damaging ability is cast as soon as it is ready and affordable${ult === 'first' ? ', the ultimate first (a burst ability)' : ''}, basic abilities in the order of their damage per cast${ult === 'last' ? `, the ultimate last and held until it would kill the dummy or the fight is about to end (its damage grows with the dummy's missing health)` : ''}; otherwise the champion attacks.${skipped.length ? ` Not cast (no damage of their own): ${skipped.join(', ')}.` : ''}${!useUltimate ? ' The ultimate is not used.' : ''}`);
  }
  if (!useUltimate) order = order.filter((x) => x !== 'R');

  // ---- cast times
  const castTime = castTimeFor(kit, r0.ranks);
  const anyCastTime = SLOTS.some((s) => (kit.abilities[s] as { castTime?: unknown }).castTime !== undefined);
  assumptions.push(`Cast times: ${anyCastTime ? 'the kit\'s where it has one, else ' : 'the kit data has none, so '}${SIM_CAST_TIME_BASIC} s for a basic ability and ${SIM_CAST_TIME_ULTIMATE} s for an ultimate; abilities that empower the next attack and toggles take none. A cast delays the next basic attack until it ends; an ability that empowers attacks resets the attack timer (the empowered attack follows at once and delivers the ability's damage).`);
  assumptions.push('Charges: one recharges at a time; the kit\'s cooldown is the wait between two casts when it is shorter than the recharge, and is ignored when it only repeats the recharge. A cooldown starts when the cast starts (or, for abilities marked so, when their effect ends).');
  assumptions.push(`Basic attacks every 1 ÷ attack speed (capped at ${CONSTANTS.ATTACK_SPEED_CAP} attacks per second); the damage lands when the attack starts.`);
  assumptions.push(`Deterministic: no random rolls. Critical strikes ${req.crit === 'always' ? 'on every attack that can crit' : req.crit === 'none' ? 'never happen' : 'are counted at their expected value on every attack (chance × extra damage)'}.`);
  assumptions.push(`Cooldowns after ability and ultimate haste; charges recharge one at a time; toggles are switched on at the start and stay on${resources ? ' while their cost per second can be paid' : ''}; damage over time ticks every ${SIM_TICK} s over its duration; item and rune procs follow their triggers and cooldowns on the fight clock (spellblade after a cast, on-hit and every-Nth attack, burns, keystones such as Electrocute, Press the Attack, Conqueror stacks, First Strike's window and Grasp's charge-up).`);
  assumptions.push(resources
    ? 'Resources start full and regenerate per second (mana, energy, health); a cast that cannot be paid is skipped until it can. Health costs come out of the caster\'s health; nothing heals the caster in the simulation.'
    : 'Resources are ignored: every ability is cast whenever it is off cooldown.');
  assumptions.push(`The dummy does not fight back, move or heal; its health changes only by the simulation's damage, and every hit reads it at that moment (executes, missing-health scaling, health windows).${stopAtKill ? ' The fight stops when the dummy dies.' : ''}`);

  const sim: SimSpec = {
    duration, order, useUltimate, resources, stopAtKill, castTime, weave: mode === 'auto',
    wantsCast: (slot, hp, damage, timeLeft) => {
      if (!executes.has(slot)) return true;
      return damage() >= hp - 1e-9 || timeLeft <= castTime(slot) + 0.5;
    },
  };
  const report = calc(base, sim);
  const out = report.simulation!;
  for (const w of report.warnings) if (!warnings.includes(w)) warnings.push(w);

  const end = out.timeToKill !== undefined && stopAtKill ? out.timeToKill : duration;
  const total = out.dealt;
  const series: FightSimResult['series'] = [];
  const hp0 = Math.max(0, req.target.maxHealth) * Math.max(0, Math.min(100, req.target.currentHealthPercent ?? 100)) / 100;
  let k = 0, cum = 0;
  const evs = [...out.events].sort((a, b) => a.t - b.t);
  for (let t = 0; t <= duration + 1e-9; t = r2(t + SIM_SERIES_STEP)) {
    while (k < evs.length && evs[k].t <= t + 1e-9) cum += evs[k++].damage;
    series.push({ t, cumulative: cum, remainingHealth: Math.max(0, hp0 - cum) });
    if (stopAtKill && out.timeToKill !== undefined && t >= out.timeToKill) break;
  }
  const bySource = out.tally.map((x) => ({ source: x.source === 'item' || x.source === 'rune' ? `${x.source}:${x.sourceId}` : x.source, label: x.label, damage: x.damage, share: total > 0 ? x.damage / total : 0,
    ...(x.source !== 'item' && x.source !== 'rune' && x.source !== 'P' ? { casts: x.casts } : {}), hits: x.hits }))
    .filter((x) => x.damage > 0 || (x.casts ?? 0) > 0).sort((a, b) => b.damage - a.damage);
  if (out.events.length > SIM_EVENT_CAP) warnings.push(`The event log shows the first ${SIM_EVENT_CAP} of ${out.events.length} events; the totals cover the whole fight.`);
  if (out.timeToKill === undefined && hp0 > 0 && stopAtKill) assumptions.push(`The dummy survives ${duration} s (${Math.round(Math.max(0, hp0 - total))} health left).`);
  return {
    duration: r2(end), totalDamage: total, dps: end > 0 ? total / end : 0,
    ...(out.timeToKill !== undefined ? { timeToKill: out.timeToKill } : {}),
    bySource, byType: out.byType, series, events: evs.slice(0, SIM_EVENT_CAP),
    ...(out.resourceLog ? { resourceLog: out.resourceLog } : {}),
    assumptions, warnings, priority: order, ...(out.events.length > SIM_EVENT_CAP ? { eventsTruncated: true } : {}),
    ...(out.actions ? { actions: out.actions.filter((a) => !stopAtKill || out.timeToKill === undefined || a.t <= out.timeToKill + 1e-9) } : {}),
  };
}

// ---------------------------------------------------------------- interactive dummy (docs/SPEC-dummy-play.md §1)

/**
 * A player-driven fight: the same machine as simulateFight (damage.ts makeFight), fed with the player's inputs. Inputs
 * too early are rejected with the time until they are possible; a cast blocks other casts and the attack for its cast
 * time; the clock only moves forward (an input with an earlier time is taken at the session's current time).
 */
export function sessionWith(req: FightSessionRequest, calc: (r: DamageCalcRequest, session: NonNullable<CalcInput['session']>) => DamageReport, kitOf: (id: string) => ChampionKit): FightSession {
  const kit = kitOf(req.championId);
  const base: DamageCalcRequest = { ...req };
  delete (base as { combo?: unknown }).combo;
  delete (base as { resources?: unknown }).resources;
  const resources = req.resources ?? true;
  let report: DamageReport;
  const build = () => {
    report = calc(base, { resources, castTime: (slot) => castTimeFor(kit, report ? report.ranks : { Q: 1, W: 1, E: 1, R: 1 })(slot) });
  };
  build();
  const maxHp = Math.max(0, req.target.maxHealth);
  const m = () => report.session!.machine;
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  return {
    act: (action, t) => report.session!.act(action, t) as ActionResult,
    advance: (t) => report.session!.advance(t),
    reset: () => build(),
    state: (): FightSessionState => {
      const mm = m();
      const t = mm.lastT as number;
      const dead = mm.dead() as boolean;
      const deathTime = mm.timeToKill as number | undefined;
      const first = mm.firstHit as number | undefined;
      const end = dead && deathTime !== undefined ? deathTime : t;
      const elapsed = first !== undefined ? end - first : 0;
      const total = mm.dealt as number;
      const abilities = {} as FightSessionState['abilities'];
      for (const sl of SLOTS) {
        const a = kit.abilities[sl] as ChampionKit['abilities']['Q'] & { icon?: string };
        const info = report.abilities.find((x) => x.slot === sl) as AbilityDamage;
        const ch = mm.charges[sl] as { n: number; max: number; next?: number } | undefined;
        const learned = info.rank > 0 && info.cooldown !== undefined;
        const readyIn = learned ? Math.max(0, mm.readyAt(sl) - t, a.isToggle ? 0 : mm.busyUntil - t) : 0;
        abilities[sl] = {
          name: a.name, ...(a.icon ? { icon: a.icon } : {}), rank: info.rank, learned,
          cooldown: info.cooldown ?? 0, readyIn: r3(readyIn),
          ...(ch ? { charges: { current: ch.n, max: ch.max, nextIn: ch.next !== undefined ? r3(Math.max(0, ch.next - t)) : 0 } } : {}),
          ...(a.isToggle ? { toggle: { on: report.session!.toggledOn.has(sl) } } : {}),
          ...(info.cost && info.cost.amount > 0 ? { cost: { amount: info.cost.amount, resource: info.cost.resource } } : {}),
          damaging: info.totalAfterMitigation > 0 || (info.toggle?.damagePerSecond ?? 0) > 0,
        };
      }
      const res = mm.resources as { mana: number; energy: number; health: number };
      const anyHealthCost = SLOTS.some((sl) => (report.abilities.find((x) => x.slot === sl)?.cost?.healthCost ?? 0) > 0);
      return {
        t: r3(t), dummyHealth: Math.max(0, mm.hp as number), dummyMaxHealth: maxHp, dead, ...(deathTime !== undefined ? { deathTime } : {}),
        totalDamage: total, dps: elapsed > 1e-9 ? total / elapsed : 0,
        byType: { ...mm.byType },
        bySource: [...mm.tally.values()].map((x: { source: string; sourceId?: number; label: string; damage: number; casts: number; hits: number }) => ({
          source: x.source === 'item' || x.source === 'rune' ? `${x.source}:${x.sourceId}` : x.source, label: x.label, damage: x.damage,
          ...(x.source !== 'item' && x.source !== 'rune' && x.source !== 'P' ? { casts: x.casts } : {}), hits: x.hits })).sort((a: { damage: number }, b: { damage: number }) => b.damage - a.damage),
        abilities,
        attack: { interval: mm.attackPeriod(), readyIn: r3(Math.max(0, mm.attackReadyAt() - t)), ...(mm.empoweredQueue.length ? { empoweredNext: mm.empoweredQueue.length } : {}) },
        ...(resources && mm.usesMana ? { resource: { kind: 'Mana', current: res.mana, max: mm.maxMana } } : resources && kit.resourcePool ? { resource: { kind: kit.resource, current: res.energy, max: kit.resourcePool.max } } : {}),
        activeEffects: mm.effects(t),
        runes: mm.runeStates(t), items: mm.itemStates(t),
        ...(resources && anyHealthCost ? { health: { current: res.health, max: report.stats.health ?? res.health } } : {}),
      };
    },
  };
}
