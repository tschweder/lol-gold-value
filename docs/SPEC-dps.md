# Target dummy: DPS simulation and a top-level page — feature contract (2026-12-05)

User: "where is the target dummy to test the damage of abilities and autos and dps potential?" The per-cast
calculator exists (`damageCalc`, `/champions/:id/damage`, build tab 4) but is hard to find, and there is no
damage-over-time view. This adds a timed fight simulation and makes the dummy a first-class page.

## 1. Engine — `simulateFight` (packages/engine)

```ts
interface FightSimRequest extends Omit<DamageCalcRequest, 'combo'> {
  duration: number;                       // seconds, 1..60, default 10
  mode: 'auto' | 'autos-only' | 'custom';  // auto = engine picks the rotation; custom = given priority list
  priority?: ('Q' | 'W' | 'E' | 'R' | 'A')[];   // custom: cast the first ready ability in this order, else attack
  useUltimate?: boolean;                  // default true
  resources?: boolean;                    // respect mana/energy/health costs and the pool (default true)
  stopAtKill?: boolean;                   // default true: stop when the dummy dies (time to kill)
}
interface FightSimEvent { t: number; what: string; source: 'A' | 'Q' | 'W' | 'E' | 'R' | 'P' | 'item' | 'rune';
  sourceId?: number; damage: number; damageType: 'physical' | 'magic' | 'true'; crit?: boolean; remainingHealth: number }
interface FightSimResult {
  duration: number; totalDamage: number; dps: number;
  timeToKill?: number;                    // seconds, if the dummy died
  bySource: { source: string; label: string; damage: number; share: number; casts?: number; hits?: number }[];
  byType: { physical: number; magic: number; true: number };
  series: { t: number; cumulative: number; remainingHealth: number }[];   // 0.25 s resolution for charts
  events: FightSimEvent[];                // capped (e.g. first 400)
  resourceLog?: { t: number; mana?: number; energy?: number; health?: number }[];
  assumptions: string[]; warnings: string[];
}
createEngine(...).simulateFight(req): FightSimResult
```

Rules:
- Deterministic. Crit with `crit: 'expected'` uses expected value per attack; `'always'` / `'none'` as in the
  calculator. (No random rolls — say so in `assumptions`.)
- Time: attacks every 1 ÷ attack speed (with the attack-speed cap); a cast takes the ability's cast time if the
  kit has it, else 0.25 s for instant-feel abilities and 0.5 s otherwise (documented constants); casting delays
  the next attack (simple attack-reset rules where the kit marks an attack modifier).
- Cooldowns after ability/ultimate haste, charges (`charges.recharge`), toggles on for the whole fight with
  per-second damage and cost, per-second parts / DoTs ticking over their duration, `attackModifier` abilities
  empowering the next attacks, `cooldownStartsOnEnd`.
- Same one-cast numbers as `damageCalc` (full hit; variants by the dummy's current health at that moment; stacks
  request; net-of-attack rule) — the simulation reuses damageCalc's line computation, it does not re-derive.
- Item and rune procs on their triggers and cooldowns on the sim clock (spellblade, on-hit, every-Nth-attack,
  burns, keystones such as Electrocute / Press the Attack / Conqueror ramps / First Strike window / Grasp
  charge-up), amplifiers, executes; Conqueror-style ramps update stats as stacks build.
- Auto rotation: cast every damaging ability when ready (R first if it is a burst ability, at the end if it is an
  execute or below-health-scaled), otherwise attack; abilities without damage are not cast. Explain the chosen
  priority in `assumptions`.
- Resources: start full (configurable later); regen per second; skip a cast if unaffordable.
- Performance: a 10 s sim < 20 ms, 30 s < 60 ms after warm-up.
- Tests: hand-computed autos-only DPS for Jinx (attack speed × expected crit damage after armor), a caster with
  one ability on cooldown (cast count = floor(T / cd) + 1), a toggle, a DoT, a spellblade item, a charge ability,
  time-to-kill against a low-health dummy, resource exhaustion, and consistency: the first events equal the
  calculator's combo lines.

### 1.1 As shipped (engine, 2026-12-05)

- `engine.simulateFight(req): FightSimResult` with the types exactly as above (`packages/engine/src/sim-types.ts`,
  exported from `@lolgv/engine`). ADDITIVE on `FightSimResult`: `priority` (the order the simulation used - in auto
  mode the engine's) and `eventsTruncated` (true when the log was cut at `SIM_EVENT_CAP` = 400).
- The fight runs inside the damage calculator (`buildDamageReport` with `CalcInput.sim`): the combo's step engine was
  factored out (`doStep`), so a simulated attack or cast is computed by the same line code at the dummy's health at that
  moment, with the same procs, re-arming cooldowns, charge-ups, amplifier windows and Conqueror-style ramps on the clock.
  `damageCalc` itself is unchanged (all its tests pass unchanged).
- Rules as implemented (also in `assumptions` of every result):
  - Cast times: the kit's `castTime` (number or per rank) if present - the kit data has none today - else
    `SIM_CAST_TIME_BASIC` 0.25 s (Q/W/E) and `SIM_CAST_TIME_ULTIMATE` 0.5 s (R); attack modifiers and toggles 0. A cast
    delays the next attack to its end; an attack-modifier cast resets the attack timer and its damage rides on the next
    attack. Attacks every 1 ÷ attack speed (capped at 2.5, re-read as stacking attack speed builds), damage at attack start.
  - Cooldowns after haste start when the cast starts (`cooldownStartsOnEnd`: when the longest damage over time ends).
    Charges recharge one at a time; the kit's cooldown is the wait between casts when shorter than the recharge.
  - Toggles: switched on at t = 0 for the whole fight, ticking every `SIM_TICK` 0.25 s, paying their cost per second
    and switching off for good when it cannot be paid. Damage over time (per-second lines with a duration, item / rune
    burns with a duration) ticks every 0.25 s over its duration, frozen at the cast's numbers.
  - Auto rotation: damaging abilities only (damage per cast > 0 or a damaging toggle), basic abilities by damage per
    cast, the ultimate first unless it is an execute (alternatives by target health or a target-missing-health ratio:
    then last, held until its damage would kill or the fight has ≤ cast time + 0.5 s left); otherwise attack.
    Custom: the first ready and affordable entry; 'A' attacks if the attack is ready, else later entries are tried; an
    'A' is appended if missing.
  - Resources start full and regenerate (mana, energy pool `resourcePool`, health); unaffordable casts are skipped until
    affordable; health costs reduce the caster's health (never below 1). `resourceLog` after every action.
  - Deterministic, expected crit; `stopAtKill` stops at the killing hit (`timeToKill`, `duration` = time to kill; the
    killing hit counts in full). `series` every 0.25 s; `bySource` keys: 'A', 'P', 'Q'…'R', 'item:<id>', 'rune:<id>'.
- CLI: `node packages/engine/cli.ts sim <Champion> [items…] [--duration 10] [--mode auto|autos-only|custom]
  [--priority QWEA] [--level 11] [--health 2000] [--armor 80] [--mr 60] [--hp% 100] [--crit …] [--runes …] [--no-ult]
  [--no-resources] [--no-stop] [--events 30]`.
- Performance: 0.5-3 ms per 10 s fight once warm (test budget: 10 s < 20 ms, 30 s < 60 ms); the first call on a fresh
  engine also builds the default preset's caches (about 80-90 ms, shared with damageCalc).
- Gaps: no channel / cast-time data in the kits (defaults above); no movement, no dummy damage or healing, no
  heals on the caster; abilities without damage (buffs that raise attack speed, e.g. a steroid W) are not cast, so their
  stats are not in the fight unless the kit puts them in parts; recasts and multi-stage abilities count as one cast;
  item actives are not used.

## 2. Web

- **Top-level "Target dummy" page** `/dummy` in the main and bottom navigation: champion picker (pre-filled,
  e.g. last used or Jinx), level, ranks, items (docked picker), runes (editor), crit mode; the dummy panel
  (presets incl. "Practice dummy" and the scenario targets, all fields); then three sections:
  1. **DPS simulation** (default view): duration slider (default 10 s, up to 60), mode (auto / autos only /
     custom priority with drag-or-keyboard ordering), stop-at-kill toggle; headline numbers (DPS, total damage,
     time to kill), damage by source (bars with casts/hits), by type, a cumulative damage chart over time with the
     dummy's health line and the kill moment, and an event log (collapsible).
  2. **Abilities**: the existing ability cards (per-cast numbers).
  3. **Combo**: the existing manual combo strip.
  URL-synced state. `/champions/:id/damage` and the build tab keep working and link to `/dummy` with the same
  state; the build tab gains the DPS section too.
- **Compare**: optionally pin a configuration and compare DPS / time to kill side by side (e.g. two builds or
  two rune pages) if it fits cleanly.
- Same quality bar (360–1440 px, keyboard, no third-party requests, CSP unchanged).
