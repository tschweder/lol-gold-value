# LoL Gold Value — build specification (frozen contract)

Read `docs/PLAN.md` first for the why. This file is the contract every build
agent works against. **Do not change a type, file path or formula defined here
unilaterally** — extend additively if you must, and report the change in your
final message so the orchestrator can reconcile.

**Revision: calibration pass (wave 3).** This file describes the contract as
shipped after the calibration of the engine and the item models. Everything
that changed against the gate-1 text is marked "(calibration)". The two
changes that are not purely additive are in §8: efficiencies are `number | null`
(null = the item costs nothing), and `ItemRecord` has a required `rankable`.
The model as implemented, with every constant, is `packages/engine/docs/model.md`;
the item-encoding conventions are `packages/models/ENCODING-GUIDE.md`.

Research inputs (read what is relevant to your part):
- `docs/research/data-sources.md` — sources, bin-reading traps, item/champion data
- `docs/research/gold-efficiency-methodology.md` — wiki method, stat prices
- `docs/research/ui-reference.md` + `docs/research/screens/` — UI brief
- `data/research/*.json`, `data/reference/*.json`, `scripts/recon*/` — parsed data and reusable parsers

Ground rules: patch **16.23.1**. Never rely on remembered LoL numbers — every
number comes from the snapshot in `data/raw/` or the research files. Node 26
(runs `.ts` directly), npm, TypeScript strict, vitest. English UI.

---

## 1. Decisions taken at gate 1

| Topic | Decision |
|---|---|
| Item source | CommunityDragon game bins + string table, pinned to `16.23`; Data Dragon as cross-check and for icons; Meraki not used |
| Item set | the 216 Summoner's Rift items in `data/research/sr-items.json`; the 7 transform-only items are separate rows flagged `transformOf` |
| Stat prices | the wiki's anchors (reproduced from current item costs); the stats-only number must match the wiki's main table |
| Levels | 1–18 (the level-20 quest cap is out of scope for v1) |
| Assets | item and champion icons and both fonts are **self-hosted** — the site makes no third-party requests |
| Fonts | Archivo (UI) + IBM Plex Mono (numbers) via `@fontsource` packages (OFL) |
| Landing page | efficiency table at `/`, build tester at `/build` |
| Routing | real paths (BrowserRouter); all state that defines a view lives in the query string |
| Display name | "Gold Value" — not "League of Legends …"; Riot fan-content disclaimer in the footer |
| Wiki data | used as test oracle only, not shipped (CC BY-SA) |

## 2. Repository layout and ownership

```
package.json                 root scripts only; workspaces: ["packages/*"]     (engine agent)
packages/kits/               champion kit types, extractor, overrides, generated kits  (kits agent)
packages/engine/             valuation engine, pure TS, zero runtime deps        (engine agent)
packages/pipeline/           item pipeline: raw → normalised app data + icons    (engine agent)
packages/models/             hand-written item passive encodings, one file per item (engine agent seeds; encoding agents fill)
apps/web/                    standalone Vite + React app (NOT a workspace member) (web agent)
data/generated/              pipeline outputs consumed by engine and web
deploy/                      nginx vhost, deploy script
```

`apps/web` is standalone: its own `package.json`/`node_modules`, and it imports
the engine **from source** through a Vite alias + tsconfig path
(`@lolgv/engine` → `../../packages/engine/src/index.ts`). The engine therefore
must stay dependency-free and browser-safe (no `fs`, no Node APIs).

Only write inside the directories you own.

## 3. Stat vocabulary

```ts
export type StatKey =
  // stat-block stats (present in sr-items.json `stats`)
  | 'health' | 'mana' | 'armor' | 'magicResist'
  | 'attackDamage' | 'abilityPower' | 'attackSpeedPercent'
  | 'critChancePercent' | 'critDamagePercent'
  | 'abilityHaste' | 'lethality' | 'armorPenPercent'
  | 'magicPenFlat' | 'magicPenPercent'
  | 'lifeStealPercent' | 'omnivampPercent'
  | 'moveSpeedFlat' | 'moveSpeedPercent'
  | 'baseHealthRegenPercent' | 'baseManaRegenPercent' | 'healthRegenFlatPerSecond'
  | 'healShieldPowerPercent' | 'tenacityPercent' | 'slowResistPercent'
  | 'goldPer10'
  // pseudo-stats that only passives grant
  | 'ultimateHaste' | 'basicAbilityHaste' | 'summonerSpellHaste'
  | 'onHitDamage' | 'physicalVampPercent';

export type Channel = 'offense' | 'defense' | 'utility';
```

`data/model/stat-values.json` (engine agent) holds per stat: `goldPerPoint`,
`source: 'wiki-anchor' | 'derived'`, the derivation text, and `channel`.
Wiki-anchored prices are in `data/reference/wiki-stat-gold-values.json`.

## 4. Champion kits (`packages/kits`)

```ts
export type RatioStat =
  | 'ap' | 'ad' | 'bonusAd' | 'baseAd'
  | 'maxHealth' | 'bonusHealth' | 'armor' | 'bonusArmor' | 'mr' | 'bonusMr'
  | 'maxMana' | 'bonusMana' | 'lethality' | 'critChance' | 'attackSpeed' | 'moveSpeed'
  // target-based
  | 'targetMaxHealth' | 'targetCurrentHealth' | 'targetMissingHealth';

export interface Ratio {
  stat: RatioStat; coeff: number | number[] /* per rank */;
  /** effective coefficient = coeff + Σ coeffScaling[i].coeff × stat_i ("4% (+1% per 100 AP) of max health") */
  coeffScaling?: { stat: RatioStat; coeff: number | number[] }[];
}

export interface EffectPart {                 // one damage / heal / shield component
  kind: 'damage' | 'heal' | 'shield';
  damageType?: 'physical' | 'magic' | 'true';
  base: number[];                             // per rank
  ratios: Ratio[];
  perSecond?: boolean;                        // amount is per second while active
  duration?: number;                          // seconds of a DoT / channel / zone
  appliesOnHit?: boolean;
  canCrit?: boolean;
  recipient?: 'enemy' | 'self' | 'ally';
  hitShare?: number;                          // 0..1 realistically landed (override; default 1)
}

export interface AbilityKit {
  slot: 'Q' | 'W' | 'E' | 'R';
  name: string;
  maxRank: number;
  cooldown: number[];                         // per rank, seconds (the CURRENT field, see data-sources.md traps)
  cooldownStartsOnEnd?: boolean;
  cost: number[];
  costPerSecond?: number[];
  costType: 'mana' | 'energy' | 'health' | 'none' | 'other';
  isToggle: boolean;
  charges?: { max: number; recharge: number[] };
  targeting: 'single' | 'aoe' | 'global';
  maxTargets?: number;
  parts: EffectPart[];
  notes?: string[];
  cooldownIgnoresHaste?: boolean;             // cooldown / recharge not reduced by ability haste
  /**
   * (calibration; kits QA) The fraction (0-0.5) of the champion's total fight contribution attributed to this ability
   * when its value is NOT damage, healing or shielding. Set on 86 ultimates (0.1 minor / 0.2 significant / 0.3 defining).
   * The engine reads it on the ultimate: see §6.1.
   */
  utilityShare?: number;
  utilityRationale?: string;                  // one line, always present with utilityShare
  /** (fix round 2, D6) The parts are delivered by the next `attacks` basic attacks: see §6.1. */
  attackModifier?: { attacks: number };
  /**
   * (fix round 3) Health the caster pays per cast, on top of `cost` (which stays the mana / energy cost and is 0 for
   * `costType: 'health'`): base[rank] + Σ ratio × the caster's stat (`maxHealth` for "x% of maximum health") +
   * percentCurrent[rank] % of the caster's current health. Averages where the game refunds or reduces the cost. §6.1.
   */
  healthCost?: { base?: number[]; ratios?: Ratio[]; percentCurrent?: number[] };
}

export interface ChampionKit {
  id: string;                                 // Data Dragon id, e.g. "Karthus", "MonkeyKing"
  key: number;
  name: string;
  tags: string[];                             // Data Dragon class tags
  archetype: 'marksman' | 'mage' | 'assassin' | 'fighter' | 'tank' | 'enchanter';
  adaptive: 'physical' | 'magic';
  attackType: 'melee' | 'ranged';
  attackRange: number;
  resource: string;                           // 'Mana', 'Energy', 'None', ...
  usesMana: boolean;
  base: {                                     // level-1 value and per-level growth
    health: [number, number]; mana: [number, number];
    armor: [number, number]; magicResist: [number, number];
    attackDamage: [number, number];
    attackSpeed: number; attackSpeedRatio: number; attackSpeedGrowthPercent: number;
    healthRegen: [number, number]; manaRegen: [number, number];
    moveSpeed: number;
  };
  autoUptime: number;                         // share of a fight spent basic-attacking (archetype default, overridable)
  abilities: { Q: AbilityKit; W: AbilityKit; E: AbilityKit; R: AbilityKit };
  passive?: { name: string; parts: EffectPart[]; trigger: 'onHit' | 'perSecond' | 'onAbility' | 'none'; notes?: string[] };
  parseQuality: 'full' | 'partial' | 'fallback';
  overridesApplied: string[];
  icon: string;                               // file name under apps/web/public/img/champion/
  notes?: string[];                           // champion-level modelling notes
  /** (fix round 2, D6) What the champion builds: selects the standard-loadout template and the default playstyle. */
  buildStyle?: 'crit' | 'onhit' | 'lethality' | 'bruiser' | 'ap-bruiser' | 'mage' | 'tank' | 'enchanter';
  /** (fix round 2, D6) Energy users: the pool that limits casts like mana does (no out-of-fight floor);
   *  regenPerSecond is the in-fight income including the kit's own refunds. */
  resourcePool?: { max: number; regenPerSecond: number };
}
```

The three D6 fields are optional for the engine: without them it falls back to the archetype template, casts
limited by the cooldown alone, and no limit on energy. An ability that is a passive (never cast) has `parts: []`
and a 600 s placeholder cooldown; the engine never casts an ability without parts (§6.1).

`packages/kits/src/types.ts` is the source of these types; `packages/engine/src/kit-types.ts` is the engine's
dependency-free copy, and a test (`kit-contract.test.ts`) fails when the two list different fields.

Output: `data/generated/champion-kits.json` = `{ meta: {patch, generatedAt, counts}, kits: ChampionKit[] }`,
all 173 champions. Hand corrections live in `packages/kits/overrides/*.ts` (one
per champion, each with a comment citing the evidence) and are applied by the
generator — never edit the generated file by hand.

## 5. Scenario

```ts
export interface Scenario {
  id: string; label: string;
  level: number;                 // 1..18, holder level; ability ranks follow a standard skill order
  fightDuration: number;         // seconds of sustained combat, default 10
  fightInterval: number;         // seconds between fights, default 90 (drives ultimate availability)
  minutesHeld: number;           // how long the item is owned (stacking, gold income), default 15
  target: { maxHealth: number; armor: number; magicResist: number; avgHealthPercent: number /* default 50 */ };
  targetsHit: number;            // average enemies hit by AoE, default 1.5
  alliesAffected: number;        // allies in aura / buff range, default 2
  incoming: { physical: number; magic: number; true: number };  // shares, sum 1
  baselineGold: number;          // standard-loadout budget for the level (see 6.1)
}
```

Presets (engine agent derives target numbers from champion base stats + typical
itemisation and documents them): `early` (level 6), `mid` (11), `late` (16) and,
since fix round 3, `full` (level 18: five legendaries and tier-2 boots at median
cost, `baselineGold` 15 050; a finished six-item build), each × target
`squishy | bruiser | tank`: twelve presets, ids `<stage>-<target>`. Default:
`mid` vs `bruiser`. Derivation: `packages/engine/docs/scenarios.md`.

## 6. Valuation model

Gold is the unit. Wiki stat prices are the anchors. Everything that is not a
plain stat is converted through two exchange rates derived from those anchors.

*(Fix round 2: sections 6.1-6.7 are rewritten to the release decisions D1-D7 in
`docs/release-fixlist.md`, which overrule the earlier text. The mechanics are
described in full in `packages/engine/docs/model.md`.)*

### 6.1 Champion power functions
For champion `c` with total stats `x` in scenario `S` the rotation model returns

- **O_c(x)** — offense: expected post-mitigation damage to the scenario
  target(s) per fight, plus healing/shielding given to allies **× the ally-heal
  weight `w`** (D5; `w` = health price ÷ gold per point of damage, so a point
  of health for an ally is worth the health price; ≈ 0.5), plus the utility of
  the ultimate (below).
  Built from: basic attacks (`attackSpeed × autoUptime × fightDuration`, with
  expected crit), ability casts, per-second and toggle abilities by uptime,
  charges, on-hit application, and target mitigation after penetration (correct
  order of operations).
  **Area abilities (D6)**: the enemy aimed at counts in full, each further
  enemy (`min(targetsHit, maxTargets) − 1`) at `SECONDARY_TARGET_WEIGHT` = 0.5.
  **Casts wanted** `= 1 + 1 ÷ (e^(cooldown(haste) ÷ fightDuration) − 1)`.
  An ability whose kit entry has no parts (a passive in an ability slot, a form
  swap) is not cast at all, except an ultimate with a `utilityShare`.
  **Abilities delivered by attacks (D6, `attackModifier {attacks}`)**: casts ≤
  attacks landed ÷ `attacks`, shared between such abilities; they take no
  casting time and add no attacks.
  **Casts made**: the champion keeps the casts that maximise
  `damage + w × ally healing + 0.4 × own effective health gained` subject to
  casts ≤ casts wanted, casting time (time not attacking is free; further casts
  cost 0.5 s of attacks each) and the resource: mana (the fight starts with
  20 / 40 / 60 / 80% of the pool, equally likely, plus regeneration; the result
  is the average), or for energy users the kit's `resourcePool {max,
  regenPerSecond}` handled the same way (D6). An exact linear-programme
  optimum, so **lowering a cooldown never lowers output**.
  **Health costs (fix round 3, `healthCost`)**: health paid per cast = flat +
  ratios on the caster's stats + a share of current health (counted as
  `OWN_AVERAGE_HEALTH_SHARE` = 0.5 of the pool). It is subtracted from what the
  cast is worth in the objective (× 0.4 per point of effective health, like own
  healing; a cast with a health cost and a non-positive value is not made), it
  is subtracted from the caster's health in E, and the health spent per fight
  is at most `HEALTH_COST_POOL_SHARE` = 0.25 of the pool, shared between
  abilities by value per point of health.
  **Skill order**: the order in which the three basic abilities are maxed is,
  of the six orders, the one with the largest `O × E` at the champion's
  standard loadout in the preset (the kit-only heuristic "largest base growth
  per cooldown" breaks ties and is the fallback outside the engine).
  **Ultimate availability** `aR = fightInterval ÷ (fightInterval + cooldownR)`;
  toggles have `aR = 1`. **Every cooldown is counted by the same rule (D7)**:
  an item effect on a cooldown is used `availability × casts wanted` times per
  fight, `fightInterval ÷ (fightInterval + cd) × (1 + 1 ÷ (e^(cd ÷ fightDuration) − 1))`;
  an emergency effect that a fight calls for with probability `p`:
  `p × fightInterval ÷ (fightInterval + p × cd)`.
  **Ultimate utility**: an ultimate with `utilityShare u` adds
  `aR × u ÷ (1 − u) × O_c(x0_c without utility)` of output.
- **E_c(x)** — defense: effective health against `S.incoming`, plus self
  healing, shields and vamp over the fight.

**Standard loadout** `x0_c` (D6): base stats at `S.level` plus `S.baselineGold`
spent on the stat template of the kit's `buildStyle` (crit, onhit, lethality,
bruiser, ap-bruiser, mage, tank, enchanter; table in `loadout.ts`), AD or AP
variant by the kit's adaptive type where the style has both. Without a
`buildStyle` the archetype template applies, with the variant read from the
ratios (the previous behaviour).

### 6.2 Attribution, references, exchange rates
- **Normalisation.** Gains are measured in percent of the roster-median offense
  `Ō` / effective health `Ē` of the standard loadouts, so a point of damage is
  worth the same gold for every champion.
- **Marginal gain** `m_c(s)`: percent of `Ō` (`Ē`) per point, by a forward
  difference of one basic item's worth of the stat at the evaluation sheet.
- **Attributed gain** `a_c(s)` (D1, the one rule used wherever a stat is
  credited): the secant over ALL of the stat on the sheet (what the sheet would
  lose without it, per point) × a synergy share `k ≤ 1`, one per channel,
  chosen so that the stats of the sheet together claim exactly what they give
  together over the bare champion. A stat that is not on the sheet is credited
  its marginal gain.
- **Users of a stat** (D2) = its buyers: champions whose standard loadout
  contains the stat and whose gain is at least 20% of the 90th percentile; a
  stat fewer than 5 templates contain falls back to the threshold alone.
  *(D2 defined users by the threshold only; with that definition champions who
  never buy a stat pulled its median down and a champion's own loadout read
  1.2-1.6. See model.md §6.)*
- **Exchange rates** (D4). For every wiki-priced offense stat
  `rate(s) = price(s) ÷ median over users of m_c(s)` (gold per 1% of `Ō`).
  **GPO** = the rate of a basket that spends equal gold on attack damage and
  ability power: `2 ÷ (1 ÷ rate(AD) + 1 ÷ rate(AP))`. **GPE** = `rate(health)`
  in the defense channel. Gold per point of damage = `GPO × 100 ÷ Ō`.
- **Reference of a stat** `ref(s)` = median over its users of
  `a_c(s)_O × GPO + a_c(s)_E × GPE` (gold per point, both channels). This is
  "fit 1".
- **Reference users of an item** `R(item)` = top quartile (at least 3) of the
  eligible champions by the champion-adjusted value of the item's stat block
  (or of its passives when the stat block cannot tell champions apart).
  Eligible = purchase restrictions plus the model's `referenceUsers` hint
  (`buildStyles` / archetypes, tags, attack type, adaptive type, uses mana, ally
  heal or shield). `everyone: true` takes all eligible champions (enchanter
  items: every enchanter); `include` adds named champions (flagship buyers).
  Their mean default offense share is the item's reference playstyle (6.7).

### 6.3 Stat value
- No champion selected: `gold(s) = price(s) × amount` — **exactly the wiki number.**
- Champion selected: `gold_c(s) = price(s) × amount × fit_c(s)`,
  `fit_c(s) = (a_c(s)_O × GPO × wO + a_c(s)_E × GPE × wE) ÷ ref(s)`, both channels
  in one number, `fit` before playstyle weights clamped to `[0, 2.5]`.
  `wO`, `wE` are the playstyle weights of the item the stat is on (6.7).
  `a_c` is taken on the sheet the item is valued on (6.5).
- **Priced through what they add** (not against a median user): heal and shield
  power (D5), mana and mana regeneration. `fit = marginal gold ÷ wiki price`.
  For mana users mana and mana regeneration are at least
  `MANA_OUT_OF_FIGHT_FLOOR` = 0.5; champions without mana stay at exactly 0.
- Utility-channel stats (move speed, gold income, tenacity, slow resist) have fit 1.
- Stats with no wiki price (`ultimateHaste`, `basicAbilityHaste`, crit damage,
  physical vamp): `price(s)` = median over users of the marginal gold per point.

### 6.4 Effect value
Each encoded effect is evaluated in context (champion, sheet, scenario,
tunables) and yields `ΔO`, `ΔE`, granted stats, value for allies and/or utility gold:

```
gold_c(effect) = (ΔO ÷ Ō) × 100 × GPO × wO
               + (ΔE ÷ Ē) × 100 × GPE × wE
               + Σ granted stat gold (6.3)
               + health healed or shielded on allies × price(health) × wO      (D5)
               + utility estimate
generic gold   = mean over R(item) of gold_c without playstyle weights,
                 with stats granted to the holder at price × amount (D7)
fit_c(effect)  = gold_c ÷ generic gold        (gated effects: 1 or 0; display cap 9.99)
```
Every effect value is ≥ 0 unless the effect is declared a cost (`isCost`,
≤ 0); the declared costs of an optional active are capped at 50% of what the
active gives the champion (`ACTIVE_COST_CAP_SHARE`).

### 6.5 Builds — one valuation path (D1)
`valueItem(item, champion)` **is** `valueBuild([item], champion).items[0]`.
A build is valued on one sheet: champion base + the items' stats + the stats
their passives grant + **filler**: `max(0, baselineGold − build cost)` of the
champion's standard template. Stat fits come from the attribution of 6.2 on
that sheet; effects are evaluated on it. The reference (6.2) is the same rule
on the reference users' own standard loadouts, so a champion's own loadout
reads about 1.
Unique-passive exclusivity and item limits are applied first. **An item the
build cannot hold** (a limit group, a duplicate of a unique item, a seventh
item) **contributes nothing**: no passives, no stats, no cost; the valuation
carries `notOwnable` and a warning in player language.
`rankNextItems` = `valueBuild(build + item) − valueBuild(build)` in the same
context, over purchasable items with `rankable: true` that the build can hold;
empty when the six slots are full. Sorted by gold added ("gold added for this
champion"), or by gold added per gold spent with `sortBy: 'goldPerGold'`.
`rankSwaps(build, slot)` (fix round 3) is the same for replacing one item.

**Budget-matched builds (fix round 3).** With `EvalContext.matchStageToBuild`
a build is judged at the preset with the same kind of target (same id suffix)
whose `baselineGold` is nearest the cost of the items the build can hold
(`engine.stageForCost(cost, scenario)`); `BuildValuation.stage` reports it.
`rankNextItems` and `rankSwaps` then value BOTH sides of every comparison at the
stage nearest the cost AFTER the change, with the same filler
(`max(0, baselineGold − cost after)`), and report the stage per candidate. Off
by default; `valueItem`, `tableRows` and `championProfile` never match. A
scenario whose id is not a preset's is never replaced; a scenario that is
itself the nearest stage is used as given.

**Capped stats (2026-12-05).** The sheet caps crit chance at 100%, bonus attack
speed at what reaches 2.5 attacks per second at the champion's level, and
percent armor / magic penetration at 100% (`statCaps`, `CAPPED_STATS` in
stats.ts). In champion mode, points of such a stat beyond its cap are worth
exactly 0 g and belong to the item(s) that pushed the sheet over the cap, in
slot order: each item's stat block followed by the stats its passives grant
(Yun Tal's Practice Makes Lethal counts in its slot). The assumed filler is
hypothetical and comes last: it absorbs any excess itself, never pushes a real
item over a cap, and its own excess is not reported (`caps` and the warning
cover the real items; `total` is what the real items carry). The points under the cap are credited with the attribution of 6.2 over
those points only (secant = what the sheet loses without all of the stat ÷ the
points under the cap; the synergy share is unchanged), so the per-point fit is
not diluted. Output: `StatLine.overCap { wasted, cap, total }` on the affected
stat line, the same on the `EffectValuation` of a passive grant,
`BuildValuation.caps` per capped stat (`wastedOn`: item ids) and a warning
("125% critical strike chance: 25% over the 100% cap is wasted (Navori
Flickerblade)"). The build's `statBreakdown` line carries the summed `overCap`
and its fit is per point under the cap. A candidate's over-cap points add
nothing to `rankNextItems` / `rankSwaps`. Generic mode keeps the wiki's number
(no cap). The standard loadouts are under every crit cap (at most 94% at the
full stage); three on-hit loadouts at the full stage (Kog'Maw, Varus, Viego)
exceed the attack-speed cap and are attributed the same way.

### 6.6 Confidence grades
`A` arithmetic (stat grants with certain uptime) · `B` modelled in the scenario ·
`C` judgment (utility). Totals are reported per grade so the UI can filter.

### 6.7 Playstyle (D3)
`EvalContext.offenseShare` (0..1): how much of the champion's job is output
(damage, or healing and shielding for an enchanter) as opposed to staying
alive. Shares (`DEFAULT_OFFENSE_SHARE`) by build style: crit 0.85, lethality
0.85, onhit 0.8, mage 0.8, enchanter 0.75, ap-bruiser 0.6, bruiser 0.55, tank
0.3; by archetype: marksman 0.85, assassin 0.85, mage 0.8, enchanter 0.75,
fighter 0.55, tank 0.3. **Default (fix round 3) = max(share by archetype, share
by build style)**: the template a champion buys and the job it is played for
are different things (Ezreal: bruiser template, marksman job → 0.85);
`ChampionProfile.offenseShareBasis` says which of the two decided. For an item whose reference
users have mean share `σ_ref`:
`wO = min(1, σ ÷ σ_ref)`, `wE = min(1, (1 − σ) ÷ (1 − σ_ref))`.
An item bought by champions like this one is unchanged; the channel the
champion cares less about than the item's buyers is discounted. *(D3 wrote the
weights without the cap; uncapped they pay a carry 1.5× for the damage of a
bruiser item. Capped, a weight only ever discounts.)* `'neutral'` switches the
weights off; generic mode has none. `ItemValuation.role` reports them.

## 7. Passive encoding schema (`packages/models`)

One file per item: `packages/models/src/items/<itemId>-<kebab-name>.ts`
exporting a default `ItemModel`. Every one of the 216 items has a file; items
without passives export `passives: []`.

```ts
export type BasicNum = number | { $t: string };     // literal, or reference to a tunable of this item
export type Num = BasicNum | { melee: BasicNum; ranged: BasicNum };   // (calibration) any Num may be split by attack type

export interface Tunable { label: string; default: number; min: number; max: number; step: number; unit?: string; help?: string }

export interface Amount {
  base?: number | number[];                         // flat, or 18 values by holder level
  ranged?: number | number[];                       // replaces `base` for ranged holders
  ratios?: { stat: RatioStat; coeff: number; rangedCoeff?: number }[];
  cap?: number;                                     // e.g. vs monsters caps are ignored; champion caps kept
  scale?: Num;                                      // (calibration) multiplies the whole amount; lets it follow a tunable
}

export type Trigger =
  | { kind: 'always' }
  | { kind: 'onHit'; everyN?: number }
  | { kind: 'onAbilityHit'; cooldown?: number; perTarget?: boolean;
      perCast?: boolean }                           // (calibration) count damaging casts, not hit events (DoT ticks)
  | { kind: 'spellblade'; cooldown: number }        // attacks × casts ÷ (attacks + casts), limited by the cooldown
  | { kind: 'energized'; extraStacksPerAttack?: number }
  | { kind: 'onUltimate';                           // (calibration) triggers on cast, damaging or not
      requiresDamage?: boolean;                     //   only ultimates that damage an enemy (Malignance)
      cooldown?: number }                           //   the effect's own cooldown
  | { kind: 'onImmobilize'; cooldown?: number }
  | { kind: 'onTakeDamage'; cooldown?: number }
  | { kind: 'periodic'; cooldown: Num }             // item cooldown or active; affected by nothing unless noted
  | { kind: 'perSecond'; uptime: Num }              // auras, burns while in combat
  | { kind: 'oncePerFight'; times?: Num }
  | { kind: 'lifeline'; cooldown: number; chance: Num };   // (calibration) chance × fightInterval ÷ (fightInterval + chance × cooldown)

export interface Requires {                         // (calibration) champion conditions; unmet = worth nothing
  usesMana?: boolean; attackType?: 'melee' | 'ranged'; allyHealOrShield?: boolean;
}

interface EffectBase {
  id: string;                                       // unique within the item
  label: string;                                    // short, user-facing
  grade: 'A' | 'B' | 'C';
  beneficiary?: 'self' | 'ally' | 'team'            // default self; ally/team scale with scenario.alliesAffected
              | 'oneAlly';                          // (calibration) exactly one ally
  notes?: string;                                   // modelling caveats shown in the UI
  sourceKeys?: string[];                            // value keys in sr-items.json this was read from
  requires?: Requires;                              // (calibration)
  uniqueGroup?: string;                             // (calibration) unique group of this one effect (Grievous Wounds)
  isCost?: boolean;                                 // (calibration) a genuine cost: value ≤ 0 (manaCost effects only)
}

export type Effect = EffectBase & (
  | { type: 'stat'; stats: Partial<Record<StatKey, Amount | Num>>; uptime: Num;
      stacks?: { max?: number; average: Num };      // amount is per stack when `stacks` is set
      adaptiveForce?: Amount | Num;                 // (calibration) 1 AP or 0.6 AD per point, whichever the holder has more of
      combatOnly?: boolean }                        // (calibration) in-fight buff: its move speed is priced at half
  | { type: 'statAmp'; stat: StatKey; percent: Num; scope: 'total' | 'bonus'; uptime?: Num /* (calibration) */ }
  | { type: 'damage'; damageType: 'physical' | 'magic' | 'true'; amount: Amount; trigger: Trigger;
      aoe?: boolean; duration?: number /* DoT: amount is the total over duration */; canCrit?: boolean;
      secondaryTargetsOnly?: boolean; maxTargets?: number;   // (calibration) × (targetsHit − 1), capped: Cleave, Runaan's
      targetHealth?: { stat: 'targetMaxHealth' | 'targetCurrentHealth' | 'targetMissingHealth'; coeff: number; rangedCoeff?: number };
      missingHealthAmp?: Num }
  | { type: 'damageAmp'; percent: Amount | Num; appliesTo: 'all' | 'attacks' | 'abilities' | 'physical' | 'magic' | 'crits' | 'ultimate';
      uptime: Num; onlyBelowTargetHealthPercent?: number; onlyAboveTargetHealthPercent?: number }
  | { type: 'penetration'; kind: 'armorShredPercent' | 'armorShredFlat' | 'mrShredPercent' | 'mrShredFlat' | 'armorPenPercent' | 'magicPenPercent' | 'lethality' | 'magicPenFlat';
      amount: Amount | Num; uptime: Num; sharedWithAllies?: boolean }
  | { type: 'heal'; amount: Amount; trigger: Trigger; percentOfDamageDealt?: Num; effectiveness?: Num }
  | { type: 'shield'; amount: Amount; trigger: Trigger; duration?: number; effectiveness?: Num }
  | { type: 'damageReduction'; percent?: Num; flatPerHit?: Amount; appliesTo: 'all' | 'physical' | 'magic' | 'attacks' | 'abilities';
      uptime: Num }                                 // damage taken × (1 − percent × uptime)
  | { type: 'healingReceived'; percent: Num; uptime?: Num; externalHealing?: Num }   // (calibration) Spirit Visage; not heal and shield power
  | { type: 'manaCost'; percentMore: Num; uptime?: Num }                             // (calibration) a cost (isCost: true)
  | { type: 'cooldownRefund'; ability: 'ultimate' | 'basic' | 'all'; percent?: Amount | Num; seconds?: Num; trigger: Trigger }
  | { type: 'resource'; manaRestore: Amount; trigger: Trigger; effectiveness?: Num }
  | { type: 'gold'; perMinute?: Num; flat?: Num }
  | { type: 'utility'; kind: 'slow' | 'cc' | 'stasis' | 'revive' | 'spellShield' | 'cleanse' | 'antiHeal' | 'antiShield' | 'vision' | 'range' | 'mobility' | 'other';
      estimateGold: Num; rationale: string; appliesTo?: 'melee' | 'ranged' | 'both' }
  | { type: 'ignored'; reason: string }             // minion/monster/structure-only, quest flavour, cosmetic
);

export interface PassiveModel {
  ref: string;                                      // "<itemId>#<index>" matching sr-items.json passives order
  name: string;
  kind: 'passive' | 'active';
  uniqueGroup?: string;                             // same group across items = does not stack
  effects: Effect[];                                // every sentence of the passive is covered by an effect or an `ignored`
}

export interface ReferenceUsersHint {               // (calibration) who realistically buys the item; see §6.2
  archetypes?: ChampionKit['archetype'][]; tags?: string[]; attackType?: 'melee' | 'ranged';
  adaptive?: 'physical' | 'magic'; usesMana?: boolean; allyHealOrShield?: boolean; why?: string;
  buildStyles?: BuildStyle[];                       // (fix round 2) matched instead of `archetypes` for kits that carry a build style
  include?: string[];                               // (fix round 2) champion ids always counted (flagship buyers: Ezreal for Muramana)
  everyone?: boolean;                               // (fix round 2) all eligible champions, not the top quartile (enchanter items)
}

// (fix round 2) Stacks that build up with hits: the average share of full stacks over the holder's hits in a fight.
// n = hits ÷ hitsPerStack; share = n ÷ (2 × stacks) while n ≤ stacks, else (n − stacks ÷ 2) ÷ n.
export interface Ramp { stacks: number; hitsPerStack?: number; hits: 'attacks' | 'physicalHits' }
// used as `stat.stacks.ramp` (Terminus) and `penetration.ramp` (Black Cleaver, Terminus)

// (fix round 2, D5) new effect type: amplifies the healing and shielding the holder's KIT gives to allies (Moonstone Renewer)
// { type: 'healingGiven'; percent: Num; uptime?: Num }

export interface ItemModel {
  itemId: number;
  name: string;
  reviewedPatch: string;                            // "16.23.1"
  textHash: string;                                 // from the pipeline; mismatch = passive text changed since review
  tunables?: Record<string, Tunable>;
  passives: PassiveModel[];
  modelNotes?: string;                              // what is deliberately not modelled and why
  referenceUsers?: ReferenceUsersHint;              // (calibration) presets in packages/models/src/hints.ts
}
```

Encoding rules:
1. Numbers come from `sr-items.json` `values` (bin constants). Where the bin and wiki text disagree, use the bin and say so in `notes`.
2. Every assumption that is not a game constant (uptime, average stacks, a utility estimate) is a **tunable** with a default, sensible range and a one-line `help`.
3. Utility estimates need a `rationale` that ties the number to something priced (e.g. "2.5 s of invulnerability ≈ the effective health a 400 HP shield gives at mid game → 400 × 2.67").
4. No double counting: stats in the item's stat block are never repeated in an effect.
5. Prefer several simple effects over one clever one.
6. (calibration) One convention per recurring question, written down in `packages/models/ENCODING-GUIDE.md`
   ("Conventions") and checked by `npm run data:validate` where a machine can: in-combat move speed
   (`combatOnly`, × 0.5), Lifeline (`lifeline` trigger, chance 0.5 → a third of the fights at 90 s, 0.8 absorbed), buffs to allies (roster-mean
   fit; `oneAlly`), Grievous Wounds (275 g, effect-level unique group), the Tear family (item limits, no Awe
   group), vision (Control Ward 75 g, Stealth Ward 30 g), grades (assumed uptime = B), reference-user hints.
7. (calibration) Every effect value is ≥ 0 except effects declared `isCost`, whose value is ≤ 0 (the engine
   clamps; an amount that turns negative under a level override is worth 0). (fix round 2) The costs of an active
   (`kind: 'active'`) are capped at half of the active's benefits for the champion: a player presses it when it pays.
8. (fix round 2) Buffs "to you and the ally you heal or shield" (Ardent Censer, Staff of Flowing Water) are two
   effects: the holder (`beneficiary: 'self'`) and one ally (`'oneAlly'`). Effects that share a mechanic across
   items carry the same effect-level `uniqueGroup` (Grievous Wounds; `Stasis` on Zhonya's Hourglass and Seeker's
   Armguard). Stack counts that depend on how often the holder hits use `ramp`, not an assumed average.

## 8. Engine API (`packages/engine/src/index.ts`)

```ts
export interface AppData { patch: string; items: ItemRecord[]; models: ItemModel[]; kits: ChampionKit[]; statValues: StatValueTable; scenarios: Scenario[] }

export interface EvalContext {
  championId?: string;                              // undefined = generic (wiki-compatible stats, reference-user passives)
  scenario: Scenario;
  tunables?: Record<number /* itemId */, Record<string, number>>;
  gradeFilter?: ('A' | 'B' | 'C')[];                // default all
  /** (fix round 2, D3) Playstyle, 0..1; default = the champion's ChampionProfile.offenseShareDefault;
   *  'neutral' = no playstyle weights. Ignored without a champion. See §6.7. */
  offenseShare?: number | 'neutral';
  /** (fix round 3) judge a build at the stage whose gold is nearest its cost; see §6.5. Off by default;
   *  read by valueBuild, rankNextItems and rankSwaps only. */
  matchStageToBuild?: boolean;
}

export interface Step { label: string; value: number | string; unit?: string; formula?: string }

export interface StatLine { stat: StatKey; amount: number; goldPerPoint: number; genericGold: number; fit: number; gold: number; note?: string }

export interface EffectValuation {
  passiveRef: string; passiveName: string; effectId: string; label: string; type: Effect['type']; grade: 'A' | 'B' | 'C';
  genericGold: number; fit: number; gold: number;
  deltaOffensePercent?: number; deltaDefensePercent?: number;
  steps: Step[];                                    // human-readable derivation, in order
  tunablesUsed: string[]; notes?: string; suppressedBy?: string;
  isCost?: boolean;                                 // (calibration) a declared cost: gold ≤ 0
}

export interface ItemValuation {
  itemId: number; name: string; cost: number;
  stats: StatLine[]; effects: EffectValuation[];
  totals: { statGold: number; passiveGold: number; passiveGoldByGrade: Record<'A' | 'B' | 'C', number>;
            totalGold: number;
            // (calibration, NOT additive) null when the item costs nothing: "not applicable", never 0%
            efficiency: number | null /* total ÷ cost */; statEfficiency: number | null /* wiki-style */;
            genericTotalGold: number; genericEfficiency: number | null };
  warnings: string[];
  referenceUsers?: { championIds: string[]; basis: string };   // (calibration) generic mode: who the passive values are averaged over
  /** (fix round 2, D3) champion mode: the playstyle weights applied to this item (absent with 'neutral' and in generic mode) */
  role?: { offenseShare: number; referenceOffenseShare: number; offenseWeight: number; defenseWeight: number };
  /** (fix round 2, D7) set when the build cannot hold this item (limit group, duplicate, seventh item): the reason in
   *  player language. Such an item has zero value, zero stats on the sheet and is left out of the build's cost. */
  notOwnable?: string;
}

export interface BuildValuation {
  items: ItemValuation[];                           // valued in the context of the whole build
  stats: Record<string, number>;                    // final stat sheet (champion base + items) when a champion is selected
  statBreakdown: StatLine[];                        // aggregated per stat across the build
  totals: { cost: number; totalGold: number; efficiency: number | null /* (calibration) null for a cost-0 build */; valuePerSlot: number; genericTotalGold: number };
  suppressed: { itemId: number; passiveRef: string; effectId?: string /* (calibration) only this effect */; reason: string }[];
  warnings: string[];
  /** (fix round 3) with matchStageToBuild: the stage the build was judged at, and the scenario that was asked for */
  stage?: { scenarioId: string; label: string; level: number; baselineGold: number; requestedScenarioId: string };
}

export interface ChampionProfile {
  championId: string; scenarioId: string;
  // (fix round 2, NOT additive in meaning) elasticity / reference are now GOLD PER POINT of the stat for this champion
  // and for the stat's median user (both channels); fit = elasticity ÷ reference, clamped to [0, 2.5]
  statFit: Partial<Record<StatKey, { fit: number; unclamped: number; elasticity: number; reference: number; reason: string }>>;
  offense: { total: number; bySource: Record<'autos' | 'Q' | 'W' | 'E' | 'R' | 'passive', number> };
  ultimate: { cooldown: number; availability: number; shareOfOffense: number /* includes the utility */; isToggle: boolean;
              utilityShare: number; utilityRationale?: string };   // (calibration) 0 when the kit has none
  effectiveHealth: number;
  parseQuality: ChampionKit['parseQuality'];
  caveats: string[];
  offenseShareDefault: number;                      // (fix round 2, D3) REQUIRED: the default playstyle of this champion ...
  offenseShareBasis: string;                        // ... and where it comes from ("build style: crit")
}

export function createEngine(data: AppData): {
  valueItem(itemId: number, ctx: EvalContext): ItemValuation;
  valueBuild(itemIds: number[], ctx: EvalContext): BuildValuation;
  // (fix round 2) only purchasable items with rankable: true that the build can hold; [] when six slots are full;
  // sortBy 'goldGained' (default; label it "gold added for this champion") or 'goldPerGold'
  rankNextItems(itemIds: number[], ctx: EvalContext, opts?: { limit?: number; classes?: string[]; sortBy?: 'goldGained' | 'goldPerGold' }): { itemId: number; goldGained: number; goldPerGold: number; valuation: ItemValuation }[];
  // (fix round 3) what replacing itemIds[slot] with each candidate gains; both sides in the context after the swap.
  // goldPerGold = gold gained ÷ the candidate's own cost; `valuation` = the candidate inside the new build.
  rankSwaps(itemIds: number[], slot: number, ctx: EvalContext, opts?: { limit?: number; classes?: string[]; sortBy?: 'goldGained' | 'goldPerGold' }): { itemId: number; goldGained: number; goldPerGold: number; valuation: ItemValuation; stage?: BuildValuation['stage'] }[];
  // (fix round 3) the preset with the same kind of target as `scenario` whose baselineGold is nearest `cost`
  stageForCost(cost: number, scenario: Scenario): Scenario;
  championProfile(championId: string, scenario: Scenario): ChampionProfile;
  tableRows(ctx: EvalContext): ItemValuation[];     // all items, memoised per context
};
// rankNextItems results carry the same optional `stage` (fix round 3).
```

`ItemRecord` is the pipeline's normalised item (id, name, class, cost, stats
keyed by `StatKey`, tags, buildsFrom/Into, limits, `transformOf`, icon file
name, passives with display text and `textHash`).

(calibration) Three fields tell the UI which rows are not shop purchases:

```ts
freeUpgradeOf?: number;   // tier-3 boots (→ their tier-2 boots) and the support quest upgrades (→ the previous stage)
rankable: boolean;        // REQUIRED. false for free upgrades, the 7 transform-only items and items that cost nothing (25 items)
costNote?: string;        // one sentence on what the listed cost means; present exactly when rankable is false
```

The efficiency of a non-rankable item is still computed against its listed cost (the price of the item it came
from); the UI should show those rows in their own group, outside the default ranking, with the note.

(fix round 2) Further additive fields of `ItemRecord`:

```ts
passives[].text: string;      // now in player language: "60 + 5% AP", "60% bonus health", "0.5% per 100 bonus mana"
passives[].rawText?: string;  // the text as extracted (with "0.05 x abilityPower:total"), present when it differs;
                              // textHash is computed from it, so rewording the display text never invalidates a model
limits[].label?: string;      // player-language name of the limit group ("Lifeline", "Last Whisper (armor penetration)")
plaintext?: string;           // unchanged; dropped for the 4 items whose Data Dragon tagline belongs to another item
```

Also exported: `LIMIT_LABELS`, `BUILD_STYLE_TEMPLATES`, `DEFAULT_OFFENSE_SHARE`, `defaultOffenseShare(kit)`,
`bestSkillOrder`, `rampShare`, type `BuildStyle`, type `Ramp`. `engine.debug.loadout()` adds `style`, `skillOrder`
and `synergyShare`; `engine.debug.exchangeRates()` adds `ref`, `goldPerDamage`, `allyHealWeight`;
`engine.debug.statUsers(stat, scenario)` lists the users of a stat.

## 9. Acceptance tests (engine)

1. Stats-only efficiency matches `data/reference/wiki-item-efficiency.json` within 1 gold for every SR item, except the documented exceptions in `wiki-vs-recomputed.json` (Redemption uses 2300).
2. With no champion, every wiki-priced stat is worth exactly its wiki price.
3. Karthus: `ultimateHaste` fit ≥ 5 × Anivia's, and Anivia's ≤ 0.15, in every preset.
4. Every champion with `usesMana = false`: `mana` and `baseManaRegenPercent` fit = 0.
5. Champions with no AP ratios anywhere in the kit: `abilityPower` fit ≤ 0.1; same for AD on champions with no AD ratios and negligible auto uptime.
6. Crit chance beyond 100 % in a build is worth 0.
7. Two items sharing a unique group: the passive counts once and `suppressed` lists the other.
8. Every effect type has a unit test with a hand-computed expected value.
9. Changing any tunable changes only the effects that reference it — or, (calibration) when the tunable belongs
   to a stat-granting effect, effects that read the stat sheet (an item's own stat grants are on the sheet its
   other effects are valued on: Manaflow's mana feeds Awe). Utility, gold and ignored effects never move.
10. `tableRows` for all 216 items in under 150 ms after warm-up; changing champion re-evaluates in under 300 ms.

Added by the calibration pass (`packages/engine/test/calibration.test.ts`, `rotation.test.ts`, `effects.test.ts`):

11. A cooldown refund or more basic-ability haste never has a negative value: Navori Flickerblade, Axiom Arc,
    Spear of Shojin and Actualizer on every champion in every preset; the rotation's objective never falls when
    haste is added.
12. `onUltimate` triggers for ultimates without damage parts (Zeke's Convergence on Alistar, Taric, Soraka, Shen,
    Janna, Lulu); `requiresDamage` keeps Malignance's burn off them.
13. An amplifier for allies applies only to the matching share of their damage; a percent reduction with partial
    uptime lowers damage taken by percent × uptime.
14. Reference users: no alphabetical tie-break; support items on supports; enchanter items on enchanters; stat-less
    items not on all champions; melee passives on melee champions; mana items on mana users.
15. Utility ultimates (Twisted Fate, Taric, Bard, Mordekaiser) have ultimate-haste fit > 0; with the ultimate
    always up the utility is exactly `utilityShare` of the output.
16. Items that cost nothing report `efficiency: null`.
17. Corki, Teemo and Kog'Maw use their basic abilities; no champion reaches the mana fit clamp, alone or (Karthus)
    in a build.
18. Every effect value is ≥ 0 except declared costs (≤ 0); Grievous Wounds counts once per build and is 275 g on
    every item; two Tear items cannot be owned together, Muramana and Seraph's Embrace can.
19. `packages/engine/src/kit-types.ts` lists the same fields as `packages/kits/src/types.ts`.
20. Ultimate availability is `fightInterval ÷ (fightInterval + cooldown)`: output rises with ultimate haste at
    every cooldown; ultimate-haste fit > 0.1 for Darius, Zed, Aatrox and Jinx (ultimates under 100 s) at mid game;
    Axiom Arc's refund and Experimental Hexplate's ultimate haste are worth more than a token; test 3 still holds.
21. Every champion with `usesMana` has mana and mana-regeneration fit ≥ 0.5, with the floor named in the reason
    and in the stat line's note; mana granted by a passive is priced with the same fit; test 4 still holds.

Added by fix round 2 (`packages/engine/test/release-fixes.test.ts`; fixtures: the audit's builds, `next` cases and
exchange-rate table):

22. D1: `valueItem(item, champion)` deep-equals `valueBuild([item], champion).items[0]` for every item (8 champions
    at mid game, every legendary at late game, generic mode too). Per fight-model stat the median buyer's fit at its
    own standard loadout is within 0.9-1.15; the gold-weighted fit of a champion's own loadout has a roster median
    within 0.9-1.15 and more than 80% of champions within 0.75-1.33. Attack damage on Jinx's core crit builds has
    fit > 1 and within 0.75-1.33 of her profile fit.
23. D2: `ref(s)` equals the median over `statUsers(s)` of the champions' gold per point; the median user's fit is 1;
    every user of crit chance holds crit chance in its loadout. Enchanter items' reference users are exactly the
    enchanter-style champions; flagship buyers are in the sets (Ezreal, Kayle, Malphite, Brand, Camille, Jax).
24. D3: for the audit's six champions every deliberately wrong build scores below 0.7 × the worst realistic build.
    `next` for Jinx (Kraken Slayer + Berserker's Greaves): the top five by gold added are marksman items, Infinity
    Edge among them and above Trinity Force and Black Cleaver; by gold per gold Infinity Edge, Runaan's Hurricane and
    Phantom Dancer are all above both. `next` for Darius (Trinity Force + Plated Steelcaps): no crit item in the top
    ten, at least three attack-damage-with-durability items in it. `next` never returns a non-rankable item and
    nothing for a full build. Weights only discount; the reference playstyle and `'neutral'` give the same numbers;
    generic mode ignores the setting.
25. D4: at all presets (nine then, twelve since fix round 3) `GPO ÷ rate(AD)` and `GPO ÷ rate(AP)` are within 0.85-1.15 and `GPE = rate(health)`;
    Kraken Slayer's proc on its reference users is paid within 15% of the attack damage that adds the same damage.
26. D5: on Soraka a point of health for an ally is worth the health price ± 15% through an item heal, her kit's
    heal and heal and shield power. The ally-heal weight × gold per damage equals the health price ± 5% against
    squishy and tank targets. Moonstone amplifies ally healing only. The median enchanter on the audit's enchanter
    builds is within 0.7-1.3 of the other roles' median on theirs.
27. D6 (fixtures): build style → template and default playstyle, adaptive type → variant; `attackModifier` limits
    casts to attacks landed ÷ N, shared; `resourcePool` limits energy casts, mana stats do nothing for it; secondary
    targets at 0.5; an ability without parts is never cast (a utility ultimate is); `bestSkillOrder` picks the best
    of six orders. On the generated kits: every kit has a build style; Akali AP mage, Kayle AP on-hit; Jinx maxes Q.
28. D7: grade-A and other self stat grants at price × amount in generic mode (Sterak's Gage); no negative non-cost
    effect at any level override (Giant Slayer) or for any item × 4 champions; effect fits ≤ 9.99; one stasis for
    Zhonya's + Seeker's; Terminus and Black Cleaver ramp with hits; Actualizer's cost ≤ 50% of its benefit; Ardent
    and Staff: `buff` + `buff-ally`; Malignance: one burn zone for a toggle ultimate. An unownable item (limit
    group, duplicate, seventh item) is worth nothing and says why in player language (`build.test.ts`).

Added by fix round 3 (`packages/engine/test/round3.test.ts`; criteria that are not met are pinned at what is
reached, with the reason in the test):

29. The `full` presets exist (level 18, one legendary more than `late`), with exchange rates within the D4 band,
    model prices and reference loadouts; the median attack-damage user reads 1 there too.
30. `stageForCost` returns the nearest preset of the same target, the scenario itself when it is the nearest or
    not a preset. `valueBuild` with `matchStageToBuild` deep-equals `valueBuild` at that stage and reports
    `stage`; `valueItem` ignores the option. `rankNextItems` and `rankSwaps` results equal
    `valueBuild(after) − valueBuild(before)` at the stage nearest the cost after the change; swaps exclude the item
    itself, respect item limits without the replaced item, and reject a slot outside the build.
31. Criterion "Jinx's audit crit builds within 0.8-1.4 × generic at the matched stage": 1.30, 1.15 and her six-item
    build 1.31 are; Yun Tal / Infinity Edge / Runaan's / Lord Dominik's is 1.55 (not met).
32. Criterion "no item of a realistic six-item build above 250%": met for 35 of 36 items; Lord Dominik's Regards on
    Jinx is 310% (not met).
33. Criterion "a suggestion for a full build adds at most 3 × its cost": met for Karthus, Darius, Soraka, Ornn
    (at most 2.6 ×); Jinx up to 6.4 ×, Zed up to 3.8 × (not met).
34. Criterion "wrong builds below 0.7 × the worst realistic build at the matched stage": met for all but a full
    ability-power build on Soraka (0.79 ×).
35. Default playstyle = max(class share, build-style share) for every champion; Ezreal, Kayle, Teemo, Akali 0.85;
    Nasus, Udyr, Volibear 0.55; Galio, Singed 0.6; Seraphine 0.8; Taric 0.75 (`release-fixes.test.ts`).
36. Health costs: flat, share of maximum health and share of current health; at most a quarter of the pool per
    fight, shared by value; a cast not worth its health is not made; the health spent is missing from E. Every
    `costType: 'health'` ability in the kits carries one. Soraka's enchanter builds lie inside the range of the
    other ten enchanters; health-cost champions keep health, armor and magic resist fits between 0.5 and 2.

## 10. Damage calculator

A per-cast damage calculator against a configurable target dummy (`engine.damageCalc`), separate from the gold
valuation and moving none of its numbers. The contract is **`docs/SPEC-damage.md`**: kit fields for it (§1:
`EffectPart.label / variantOf / variantWeight / blend / hits`, `AbilityKit.icon`, `passive.icon`), the engine API
(§2) and the web view (§3). The fight model reads `hits` (amount × hits) and `variantOf` / `variantWeight` (weighted
alternatives) so its averages do not change when the kits split a blend; the pipeline self-hosts the spell and
passive icons (`apps/web/public/img/spell/`, `img/passive/`, step 3 of `data:update`).

## 10a. Match analysis

`engine.analyzeMatch` distributes one player's measured Riot totals (damage to champions by type per minute, damage
taken, healing) over the items owned, with the build attribution of §6.5 run at the player's actual stats against the
enemy team's average resistances. Contract and method: **`docs/SPEC-match.md`** (§2 and §2.1); types in
`packages/engine/src/match-types.ts`. Additive engine support: `Mods.ranks` and `EvalPoint.ranks` (explicit ability ranks
instead of the skill order).

## 10b. Runes and stat shards

Runes count in champion mode (build tester, item pages with a champion, damage calculator, match analysis) and never
in generic mode, so every wiki-compatible number is unchanged. A page is `EvalContext.runes` / `DamageCalcRequest.runes`
(`RunePage | 'default' | 'none'`; default = the champion's page from `data/generated/rune-pages.json`, else none) or,
in a match, the participant's `perks`. Runes are free: `BuildValuation.runes` / `totals.runeGold` show their gold
equivalent separately; items are valued with the page on the sheet. Encodings: one `RuneModel` per rune and shard in
`packages/models/src/runes/` (same Effect union as items, exported to `data/generated/rune-models.json`). Contract and
the engine as shipped: **`docs/SPEC-runes.md`** (§2, §2.1); encoding rules: `packages/models/ENCODING-GUIDE.md`,
"Encoding runes".

## 11. Web app

Follow `docs/research/ui-reference.md` §"proposed screens" for layout, tokens and interaction patterns (original
implementation; no assets, code, name or logo from the reference site). Redesign of 2026-12 (approved plan
"one Workbench + Simple/Expert"):

- **Screens.** `/` the **Workbench**; `/items` the item table; `/items/:id` item detail (also as the `?item=` drawer on
  every page); `/champions/:id` a slim champion page (header, "Open in workbench", the champion sheet); `/match`,
  `/match/:id` match analysis; `/guide` the user guide (the full model in a collapsed appendix). Old addresses redirect
  with their parameters: `/build` → `/`, `/dummy` → `/?tab=damage`, `/champions/:id/damage` → `/?champ=:id&tab=damage`
  (stage pinned to the old default), old table links → `/items`, `/methodology#x` → `/guide#x`.
- **Workbench.** The loadout is the context (left column; a strip + sheet up to 1023 px): champion, level, target
  (stage read-only in Simple), six slots, runes, pin as B, notes; Expert adds stage, playstyle and grades. Results in
  tabs Value · Damage · Stats · Next item (keys 1–4); Damage is lazy and opens on "Over a fight" (DPS), with "One cast
  each" and, in Expert, the combo and the dummy/caster panels. The last loadout is stored per device (`gv.loadout`)
  and restored only when `/` carries no loadout parameter. First visit: "Who are you playing?".
- **No global context bar.** Items, item and champion pages carry a `ContextChip` ("for Jinx ▾ × · Mid game vs
  bruiser — change"); `C` opens the champion picker everywhere. Nothing writes a champion into the URL silently.
- **Simple / Expert.** Simple by default; the top-bar switch (`role=switch`, key `X`, `localStorage gv.expert`, synced
  across tabs) shows every column, formula and assumption. Expert is not in the URL; a link that carries Expert-only
  parameters shows "Custom assumptions (n) · Show · Reset" in Simple.
- **One badge vocabulary.** Solid tag = fact; orange outline = loses value (over cap, not ownable, cost); dotted
  `est.` = estimate (grade C reads "C est."); one gold button per view; green/orange tones only for above/below par;
  teal hatch only for passive value. Beta appears once in the footer (plus "private beta" on the match pages);
  explanations sit behind one `Help` (?) popover.

Must-haves: URL-synced state; keyboard-usable pickers and tabs; every number expandable to its derivation (`steps`);
grade filter; tunable sliders with default tick and reset; duplicate-unique warnings; undo for build edits; works at
360, 768, 1024 and 1440 px; dark theme with sufficient contrast (body text ≥ 13 px); `prefers-reduced-motion`
respected; no third-party requests.
