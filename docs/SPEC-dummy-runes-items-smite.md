# Dummy: runes + item bar with animations, and a Smite minigame — contract (2026-12-05)

User: "add the runes to the damage dummy and make little animations like Electrocute pop and Lethal Tempo stacking
after each auto; for items just make a bar with items to make clickable; then make a minigame with Drake and Baron
for smiting."

Interpretation (stated to the user): the rune page and its live state are shown on the dummy stage, each rune proc /
stack gets a small pixel animation; the HUD gets an **inventory bar** with the loadout's items — items with an
**active** can be clicked (and keys 1–6 while the stage has focus) and fire their active; passive item states
(Spellblade charged, energized charge, stacks, proc cooldowns) are animated on the item icons. The Smite minigame is a
separate screen.

## 1. Engine (packages/engine; additive, no existing number changes)

Extend `createFightSession` state and events:
- `FightSimEvent` gains `procId?: string` (stable id, e.g. `rune:8112`, `item:3078:spellblade`) and `kind?: 'hit' |
  'proc' | 'dot' | 'active'` so the UI can play the right animation.
- `FightSessionState.runes: { id: number; name: string; icon: string; keystone: boolean;
    state: 'idle' | 'charging' | 'ready' | 'cooldown' | 'active';
    stacks?: { current: number; max: number };     // Lethal Tempo, Conqueror, PTA hit count, Electrocute hit count,
                                                   // Dark Harvest souls, Gathering Storm etc.
    cooldown?: { total: number; remaining: number };
    window?: { remaining: number };                // First Strike window, Hail of Blades attacks left …
    chargeUp?: { remaining: number } }[]`          // Grasp's 4 s in combat
- `FightSessionState.items: { slot: number; id: number; name: string; icon: string;
    active?: { name: string; cooldown: number; readyIn: number; damaging: boolean };
    passive?: { state: 'idle' | 'ready' | 'cooldown'; stacks?: { current: number; max: number };
                cooldown?: { total: number; remaining: number }; label?: string } }[]`
- **Item actives** become playable: `act('I1' … 'I6', t)` (PlayerAction extended additively). Damaging actives (as
  far as the item models encode them — Rocketbelt, Stridebreaker, the Hydras, Gunblade-type, etc.) deal their damage
  via the existing line computation; non-damaging actives (Zhonya's, Quicksilver …) start their cooldown and return
  `no-damage`. Cooldowns from the model (item haste where modelled). `simulateFight` does not use actives by default
  (unchanged numbers).
- Tests: rune stack progression for Lethal Tempo / Conqueror / PTA / Electrocute matches the existing combo
  behaviour; procId on proc events; item active damage and cooldown; non-damaging active; state after reset.

### 1.1 As shipped (engine, 2026-12-05)

- Types as above (`packages/engine/src/sim-types.ts`). `FightSimEvent.procId` / `kind` are set on every event, in
  sessions and in `simulateFight`: attacks and ability lines `kind: 'hit'`; item and rune procs `kind: 'proc'` with
  `procId` `rune:<runeId>` or `item:<itemId>:<effect id>` (`item:3100:spellblade`, `item:3153:on-hit`,
  `item:6672:proc`); on-hit damage from stats `stats:onhit`, a champion's on-hit passive `passive:onhit`; damage over
  time and toggles `kind: 'dot'` (`procId` of the burn's item / rune, `toggle:<slot>`); item actives `kind: 'active'`.
  Every proc is its own event (separate damage and damage type); the attack event carries only the attack.
- `PlayerAction` gains `'I1'` … `'I6'` (ADDITIVE): the active of the item in that inventory slot (slots = the request's
  `itemIds` order, runes excluded). Instant: no cast time, the attack timer is untouched, no ability procs. Damaging
  effects of the active passive (all but per-second ones) go through the item's proc line at the dummy's current
  health; the cooldown is items.json's active cooldown, else the effect's trigger cooldown (no item haste in the data).
  `reason: 'not-learned'` for a slot that is empty, not owned or has no active; `'cooldown'` with `readyIn`;
  `'no-damage'` (accepted) for a non-damaging active (its cooldown starts; its stats / shields are not applied).
  Damaging actives in 16.23: Tiamat, Ravenous Hydra, Titanic Hydra, Profane Hydra, Stridebreaker, Hextech Gunblade,
  Hextech Rocketbelt, Redemption (its damage part). Everything else with an active is non-damaging (potions, elixirs,
  Control Ward, trinkets, Zhonya's / Seeker's / Shattered Armguard, Quicksilver / Mercurial, Youmuu's, Randuin's,
  Locket, Mikael's, Shurelya's, Actualizer, Knight's Vow, Black Spear, the support quest items).
  `simulateFight` never uses actives (unchanged).
- `FightSessionState.runes` (one per page entry, shards included): `icon` from runes.json, `keystone` = row 0 of a tree.
  Derived from the rune's encoding and the fight machine:
  - `stacks`: a stacking stat (Conqueror, Lethal Tempo) = the stacks the hits so far have built (what the next hit
    reads); an `afterHits` trigger with hits > 1 (Electrocute, Press the Attack) = hits since its last proc, 0 while on
    cooldown; a count earned over the game behind an amount's `scale` tunable (Dark Harvest souls) or a stat's average
    stacks (Legend runes) = that value, max = the tunable's / stacks' max.
  - `cooldown`: a proc's cooldown on the clock (total, remaining). `chargeUp`: `afterHits.chargeUp` before the first
    proc (Grasp). `window`: an activation amplifier's remaining seconds (First Strike; infinite windows are left out),
    Hail of Blades' attacks left (`firstAttacksAfterCooldown`).
  - `state`: 'active' (stacks built, a window open - wins over 'cooldown', which is still reported), 'cooldown',
    'charging' (hits being counted, charge-up running), 'ready' (proc due / available), else 'idle' (shards).
- `FightSessionState.items` (slots 1-6): `active` as above; `passive` = the first notable proc of the item: spellblade
  ('ready' after a cast, 'cooldown' with its cooldown), every-Nth attack (`stacks` = attacks % N; 'ready' when the next
  attack procs), energized ('ready' until used), other proc cooldowns; `label` = the effect's label.
- Auto rotation of `simulateFight` (a sim behaviour change; valuation unaffected - 15,036-value comparison 0 differ):
  right after a cast, attack first when the attack would carry a charged spellblade or an empowered ability, waiting up
  to `SIM_WEAVE_WAIT` 0.5 s for the attack to be ready (documented in `assumptions`). Custom priority is unchanged.

## 2. Monster and Smite data (packages/kits agent → `data/generated/monsters.json`)

From the 16.23 game data (bins / CommunityDragon; wiki cross-check; no remembered numbers):
- Smite: damage by level / tier (base Smite and its upgraded forms as present in 16.23), cooldown and charges,
  any bonus vs epic monsters; icons (self-hosted, Data Dragon summoner spell images).
- Epic monsters: Baron Nashor, each elemental Drake and the Elder Dragon (and Rift Herald / any other epic objective
  present in 16.23 if smiteable): base health and growth by game time / level, armor/MR, spawn times. Record the
  formula and its source.
- Self-host icons where Data Dragon provides them; sprites for the minigame are drawn originally (see §3).

## 3. Original pixel art (art agent)

Original sprites, same palette and pixel scale as the training dummy (`docs/research/pixel-dummy/`), no licence
questions: Baron Nashor-like purple serpent and a Drake (idle, hit, slain frames; drake recolours for the elements),
a Smite lightning/strike effect, small rune-proc effects (Electrocute burst, Lethal Tempo stack pip, Conqueror
flame/stacks, PTA mark burst, First Strike gold coin, Dark Harvest soul, Comet, Aery), and item-state effects
(Spellblade glow, energized spark). Generic designs — inspired by, not copies of, Riot art.

## 4. Web (apps/web)

- **Dummy stage:** rune strip (keystone + minor runes with stack pips / cooldown sweeps / windows from
  `state.runes`); proc animations on the dummy by `procId` (Electrocute pop, Lethal Tempo stack pip after each
  auto, Conqueror stacks + full-stack flame, PTA 3-hit mark burst, First Strike coin window, Grasp charge ring,
  Dark Harvest soul, Comet, Aery …); reduced-motion fallback = text badges.
- **Inventory bar** in the HUD: the 6 loadout items; actives clickable + keys 1–6 while the stage is focused (must
  not trigger the workbench 1–4 tab hotkeys — scope the keys to the stage); cooldown sweep on actives and on passive
  procs; stack counters; Spellblade glow when charged.
- **Smite minigame** (`/smite`, linked from the Damage tab and the Guide; not a top-nav item unless the owner asks):
  choose monster (Baron / Drake types / Elder), game time (sets the monster's HP from monsters.json) and your
  champion level (sets Smite damage); the monster's HP drains from simulated team damage with bursts (difficulty
  presets); press **D or F** (configurable) or tap to Smite; succeed if the monster's HP ≤ Smite damage at the
  moment, too early = wasted charge with cooldown; an enemy jungler AI may contest-smite with a human-like reaction
  time (difficulty); results: secured / stolen / wasted, your reaction margin in ms and HP, streaks and best scores
  (localStorage only). Pixel art, Silkscreen, same HUD style. Accessible: keyboard, reduced motion, live region.
