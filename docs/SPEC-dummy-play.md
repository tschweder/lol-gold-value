# Interactive pixel training dummy — feature contract (2026-12-05)

User request: on the Damage tab, replace the damage-over-time chart with an animated **pixel-art training dummy**
that takes damage, with the dummy settings (max HP, current HP %, armor, MR, damage reduction, presets) beside it
in the same pixel style. Decisions: **our own dummy sprite** (drawn in code, `docs/research/pixel-dummy/`), font
**Silkscreen** (`@fontsource/silkscreen`, OFL, self-hosted), and the fight is **played by the user**: **Q/W/E/R cast
the champion's abilities, with cooldown indicators along the bottom (LoL-style HUD), and a mouse click on the dummy
is a basic attack, capped by attack speed.**

## 1. Engine — `createFightSession` (packages/engine; additive, no existing number changes)

```ts
interface FightSessionRequest extends Omit<DamageCalcRequest, 'combo'> { resources?: boolean /* default true */ }
type PlayerAction = 'A' | 'Q' | 'W' | 'E' | 'R';
interface ActionResult {
  accepted: boolean;
  reason?: 'cooldown' | 'resource' | 'not-learned' | 'attack-not-ready' | 'dead' | 'no-damage';
  readyIn?: number;                       // seconds until the action is possible again (when rejected)
  events: FightSimEvent[];                // damage events produced by this action (same shape as simulateFight)
}
interface FightSessionState {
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
}
interface FightSession {
  act(action: PlayerAction, t: number): ActionResult;   // t = session time of the input (monotonic)
  advance(t: number): FightSimEvent[];                  // tick to t: DoTs, toggles, burns, regen, recharge
  state(): FightSessionState;
  reset(): void;                                        // full health, cooldowns ready, clock 0
}
engine.createFightSession(req: FightSessionRequest): FightSession
```

Rules:
- Same step logic, numbers, procs and clock rules as `simulateFight` (the shared combo step function): cast times
  (0.25 s Q/W/E, 0.5 s R) delay the next attack; cooldowns after haste start at cast; charges recharge one at a
  time; toggles switch on/off per press with per-second damage and cost while on; DoTs tick every 0.25 s on
  `advance`; attack-modifier abilities empower the next attacks; item and rune procs on their triggers and
  cooldowns; executes and variants by the dummy's health at that moment; resources drain and regenerate.
- Inputs too early are rejected with `readyIn` (no queueing in v1). An attack click is accepted only when the
  attack timer is ready (attack speed incl. cap, re-read as stacking attack speed builds).
- After death, inputs return `dead`; `reset()` restarts. Non-damaging abilities can be cast (cooldown and cost
  apply) and return `no-damage` with `accepted: true`.
- Deterministic (expected-value crits as in the sim; also offer `crit: 'always' | 'none'` from the request).
- Performance: `act` and `advance` < 1 ms; a session must handle 60 inputs per second.
- Tests: an attack click faster than the attack interval is rejected; Q on cooldown rejected with the right
  `readyIn`; a sequence of inputs at the same times as a `simulateFight` custom run produces the same total
  damage; DoT ticks on advance; toggle on/off; charges; resource exhaustion; reset.

### 1.1 As shipped (engine, 2026-12-05)

- `engine.createFightSession(req): FightSession` with the types exactly as above (`packages/engine/src/sim-types.ts`,
  exported from `@lolgv/engine`). ADDITIVE: `FightSessionState.health` (the caster's health, present when an ability
  costs health); `FightSimResult.actions` (`{ t, action }[]`: every input the simulation made - attacks, casts, toggle
  switches - so "Watch the model play" is `actions` fed to `session.act(action, t)`).
- One machine: simulateFight and the session drive the same fight machine (damage.ts `makeFight`, built on the shared
  step function), so numbers, procs, clock rules, resources, charges, toggles, DoTs and attack timing are identical.
  Tested: a custom simulateFight run's `actions` played into a session at the same times give the same total damage
  (Darius, Karthus, Jinx with items and default runes).
- Rules decided here:
  - One cast at a time: during a cast's cast time (0.25 s Q/W/E, 0.5 s R) other casts are rejected with
    `reason: 'cooldown'` and `readyIn` = the rest of the cast time (the contract has no 'busy' reason); the attack is
    rejected with 'attack-not-ready' until the cast ends. `abilities[x].readyIn` includes that lock.
  - Toggles: a press switches on (cooldown and the cast cost apply; then the cost per second while on; it switches off
    by itself when the cost cannot be paid) and the next press switches off; the toggle's cooldown starts when it is
    switched off.
  - Attack-modifier abilities: the cast takes no time, resets the attack timer, and the next accepted attack delivers
    the ability's damage (`attack.empoweredNext` counts the pending ones).
  - Time only moves forward: an input with a time before the session clock is taken at the session clock. `advance`
    processes every tick up to and including `t`.
  - `dps` = total ÷ (t − first hit), frozen at the death time once the dummy is dead; 0 before a second moment exists
    (a single instant of damage). After the kill every input returns 'dead' (the clock still advances); `reset()`
    rebuilds the session (full health, cooldowns, charges, resources, procs and stacks; clock 0).
  - A non-damaging ability is cast (cooldown and cost apply) and returns `accepted: true, reason: 'no-damage'`.
- Performance: creating a session 0.5-1 ms once the engine is warm (the first one on a fresh engine also builds the
  default preset's caches, about 80 ms); `act` / `advance` 1-2 µs, `state()` 5-7 µs.

## 2. Web — the pixel stage (apps/web, Damage tab "Over a fight")

Layout (desktop): result cards stay on top (DPS of the model rotation as "Model DPS", plus live "Your DPS", total
damage, time to kill / health left); below, the **stage** (large dummy) and to its right the **pixel dummy panel**;
under the stage the **HUD bar** with Q W E R (and the basic attack) like the game's ability bar.
- Dummy: original sprite from `docs/research/pixel-dummy/` (frames idle, hit-flash, hit-lean, worn below 50 % HP,
  destroyed), drawn at integer scale with `image-rendering: pixelated`, self-hosted (no `data:` URIs — CSP).
  Hit flash + lean on each damage event, floating damage numbers coloured by damage type (physical / magic / true
  tokens), crits larger with "!", a pixel health bar with a delayed "recent damage" segment, a destroyed state with
  the time to kill and a "Reset dummy" button.
- HUD: ability icons (self-hosted spell icons already in `public/img/spell/`) with the key letter, rank pips, a
  radial cooldown sweep + seconds remaining, greyed when unaffordable, charge count, toggle glow; resource bar
  (mana/energy) and attack-ready indicator. Rejected inputs give a short visual "not ready" shake.
- Input: Q/W/E/R keys cast (only while the Damage tab is shown and focus is not in an input; must not clash with
  the 1–4 / C / X hotkeys); click or tap on the dummy = basic attack (respecting the attack timer; holding the
  mouse button keeps attacking at the attack rate is a nice-to-have); on touch devices the HUD buttons are tappable.
  The session clock runs from the first input; idle time counts (like the real practice tool) — show a "fight
  timer". Changing champion, level, items, runes or dummy settings resets the session.
- Pixel dummy panel (same style, Silkscreen): max HP, current HP %, armor, magic resist, damage reduction with
  pixel icons (heart, broken heart, shield, magic orb, reduction shield from the research folder) and pixel
  steppers; presets as plaques (practice dummy, squishy / bruiser / tank by stage). Visible in Simple mode (it is
  the main interaction here); the mitigation line ("takes 59 % physical, 71 % magic") under it.
- The chart is removed from this view. The automatic simulation remains as "Model DPS" (and in Expert: rotation
  settings, sources, event log; a "Watch the model play" button that replays the auto rotation on the dummy would
  be welcome if cheap).
- Accessibility: keyboard play works; a visually hidden live region announces totals periodically (not every hit);
  `prefers-reduced-motion`: no shake/float animations — numbers appear in a static list instead.
- Mobile (≤ 767 px): stage full width, panel collapses under it, HUD buttons large enough to tap (≥ 44 px).
