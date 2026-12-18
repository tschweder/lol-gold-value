// Target dummy: the timed fight simulation (docs/SPEC-dps.md §1). Types exactly as the contract writes them; additive
// fields are marked ADDITIVE.

import type { DamageCalcRequest } from './damage.ts';

export interface FightSimRequest extends Omit<DamageCalcRequest, 'combo'> {
  duration: number;                       // seconds, 1..60, default 10
  mode: 'auto' | 'autos-only' | 'custom';  // auto = engine picks the rotation; custom = given priority list
  priority?: ('Q' | 'W' | 'E' | 'R' | 'A')[];   // custom: cast the first ready ability in this order, else attack
  useUltimate?: boolean;                  // default true
  resources?: boolean;                    // respect mana/energy/health costs and the pool (default true)
  stopAtKill?: boolean;                   // default true: stop when the dummy dies (time to kill)
}

export interface FightSimEvent {
  t: number; what: string; source: 'A' | 'Q' | 'W' | 'E' | 'R' | 'P' | 'item' | 'rune';
  sourceId?: number; damage: number; damageType: 'physical' | 'magic' | 'true'; crit?: boolean; remainingHealth: number;
  /** ADDITIVE (SPEC-dummy-runes-items-smite.md §1): stable id of the proc for animations - rune:<id>, item:<id>:<effect id>,
   *  stats:onhit, passive:onhit, toggle:<slot> - and what kind of damage it is */
  procId?: string;
  kind?: 'hit' | 'proc' | 'dot' | 'active';
}

export interface FightSimResult {
  duration: number; totalDamage: number; dps: number;
  timeToKill?: number;                    // seconds, if the dummy died
  bySource: { source: string; label: string; damage: number; share: number; casts?: number; hits?: number }[];
  byType: { physical: number; magic: number; true: number };
  series: { t: number; cumulative: number; remainingHealth: number }[];   // 0.25 s resolution for charts
  events: FightSimEvent[];                // capped (e.g. first 400)
  resourceLog?: { t: number; mana?: number; energy?: number; health?: number }[];
  assumptions: string[]; warnings: string[];
  /** ADDITIVE: the priority the simulation used (auto mode: the engine's), and whether the event list was cut at 400 */
  priority?: ('Q' | 'W' | 'E' | 'R' | 'A')[];
  eventsTruncated?: boolean;
  /** ADDITIVE (SPEC-dummy-play.md): every input the rotation made (attacks, casts, toggle switches) with its time -
   *  played into a fight session at the same times it reproduces the fight ("watch the model play") */
  actions?: { t: number; action: PlayerAction }[];
}

// ---------------------------------------------------------------- interactive dummy (docs/SPEC-dummy-play.md §1)

export interface FightSessionRequest extends Omit<DamageCalcRequest, 'combo'> { resources?: boolean /* default true */ }
/** ADDITIVE (SPEC-dummy-runes-items-smite.md §1): 'I1' … 'I6' fire the active of the item in that inventory slot */
export type PlayerAction = 'A' | 'Q' | 'W' | 'E' | 'R' | 'I1' | 'I2' | 'I3' | 'I4' | 'I5' | 'I6';
export interface ActionResult {
  accepted: boolean;
  reason?: 'cooldown' | 'resource' | 'not-learned' | 'attack-not-ready' | 'dead' | 'no-damage';
  readyIn?: number;                       // seconds until the action is possible again (when rejected)
  events: FightSimEvent[];                // damage events produced by this action (same shape as simulateFight)
}
export interface FightSessionState {
  t: number;                              // session clock, seconds since start
  dummyHealth: number; dummyMaxHealth: number; dead: boolean; deathTime?: number;
  totalDamage: number; dps: number;       // dps over (t − first hit time)
  byType: { physical: number; magic: number; true: number };
  bySource: { source: string; label: string; damage: number; casts?: number; hits?: number }[];
  abilities: Record<'Q' | 'W' | 'E' | 'R', {
    name: string; icon?: string; rank: number; learned: boolean;
    cooldown: number;                     // full cooldown after haste
    readyIn: number;                      // seconds remaining (0 = ready)
    charges?: { current: number; max: number; nextIn: number };
    toggle?: { on: boolean };
    cost?: { amount: number; resource: string };
    damaging: boolean;
  }>;
  attack: { interval: number; readyIn: number; empoweredNext?: number /* attackModifier attacks pending */ };
  resource?: { kind: string; current: number; max: number };
  activeEffects: { label: string; remaining?: number; stacks?: number }[];   // e.g. Conqueror stacks, First Strike window
  /** ADDITIVE: the caster's health when abilities cost health (current, max) */
  health?: { current: number; max: number };
  /** ADDITIVE (SPEC-dummy-runes-items-smite.md §1): the rune page's live state */
  runes: { id: number; name: string; icon: string; keystone: boolean;
    state: 'idle' | 'charging' | 'ready' | 'cooldown' | 'active';
    stacks?: { current: number; max: number };
    cooldown?: { total: number; remaining: number };
    window?: { remaining: number };
    chargeUp?: { remaining: number } }[];
  /** ADDITIVE (SPEC-dummy-runes-items-smite.md §1): the inventory, slot 1-6 in the request's order */
  items: { slot: number; id: number; name: string; icon: string;
    active?: { name: string; cooldown: number; readyIn: number; damaging: boolean };
    passive?: { state: 'idle' | 'ready' | 'cooldown'; stacks?: { current: number; max: number };
                cooldown?: { total: number; remaining: number }; label?: string } }[];
}
export interface FightSession {
  act(action: PlayerAction, t: number): ActionResult;   // t = session time of the input (monotonic)
  advance(t: number): FightSimEvent[];                  // tick to t: DoTs, toggles, burns, regen, recharge
  state(): FightSessionState;
  reset(): void;                                        // full health, cooldowns ready, clock 0
}
