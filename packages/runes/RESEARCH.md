# Runes — research notes (patch 16.23.1)

`packages/runes` builds `data/generated/runes.json`, `data/generated/rune-pages.json` and the icons in
`apps/web/public/img/rune/` (docs/SPEC-runes.md §1). Everything here was read from the snapshot; no rune number was typed from
memory. Commands: `npm run fetch:raw`, `npm run fetch:icons`, `npm run generate`, `npm run validate`, `npm run wiki:fetch`,
`npm run wiki:check` (inside `packages/runes`).

## 1. Sources

| What | File | Origin |
|---|---|---|
| Rune constants, calculations, end-of-game stat keys, tooltip keys | `raw/perks.cdtb.bin.json` | CommunityDragon 16.23 `game/perks.cdtb.bin.json` (106 `Perk` objects) |
| Trees, rows, shard rows, client texts | `raw/perkstyles.json`, `raw/perks.json` | CommunityDragon 16.23 `plugins/rcp-be-lol-game-data/global/default/v1/` |
| Default pages | `raw/champion-rune-recommendations.json` | same plugin folder |
| (not used: style per champion for the client art) | `raw/championperkstylemap.json`, `raw/gameplay.playerperks.bin.json` | same build |
| In-game tooltips and includes | `data/raw/cdragon/lol.stringtable.json` | already in the snapshot, same content build |
| Names, keys, icon paths | `data/raw/ddragon/runesReforged.json` | Data Dragon 16.23.1 |
| Icons | `apps/web/public/img/rune/<id>.png` | Data Dragon 16.23.1 `cdn/img/<runesReforged icon>` (runes, trees); CommunityDragon 16.23 `perk-images/statmods/*.png` (shards) |
| Cross-check | `wiki-cache/<id>.wikitext`, `wiki-cache/shards.wikitext` | live wiki `Template:Rune data <name>` and `Rune (League of Legends)`, fetched 2026-12-05 |

All CommunityDragon files are pinned to `https://raw.communitydragon.org/16.23/` and come from content build
`16.23.8418428+branch.releases-16-23.content.release` — the same build as `data/raw` (`raw/SOURCES.json`). Downloads are
JSON / PNG data only: parsed or byte-checked, never executed.

Where the rune constants live: not in the champion or item bins of the snapshot but in their own bin, `game/perks.cdtb.bin.json`.
Each `Perk` object holds `mScript.mSpellScriptData.mEffectAmount` (named constants, Summoner's Rift values),
`mEffectAmountGameMode` (ARAM / URF / Nexus Blitz / King Poro overrides), `mCalculations` (the same `GameCalculation` structures
as champion spells, evaluated with a copy of `packages/kits/src/lib/calc.ts`), `mTooltipNameLocalizationKey` and
`mEndOfGameStatDescriptions` (string-table keys).

## 2. What runes.json holds

- **62 runes + 7 stat shards** (69 records); 5 trees: Precision 13 (4 keystones), Domination 12 (3), Sorcery 13 (4),
  Resolve 12 (3), Inspiration 12 (3) = 17 keystones. Shards: Adaptive Force 5008, Attack Speed 5005, Ability Haste 5007,
  Move Speed 5010, Health Scaling 5001, Health 5011, Tenacity and Slow Resist 5013. Shard rows (identical in every tree):
  offense 5008 / 5005 / 5007, flex 5008 / 5010 / 5001, defense 5011 / 5013 / 5001 — 5008 and 5001 sit in two rows each
  (`shardRows` on the record lists both; `row` is the first).
- **Legal page** (`meta.legality`, and `src/legality.ts` `pageProblems()`): one rune from each of the four primary rows; a
  different secondary tree with two runes from two different rows among rows 1-3; one shard from each shard row. Every tree
  allows every other as secondary (`allowedSubStyles`).
- **values**: every bin constant (`kind: 'constant'`, with `modes` when another mode overrides it) and every calculation
  evaluated per champion level (`kind: 'calculation'`, `perLevel[18]`, `ratios`, `ranged` when the bin has a ranged variant,
  `display` in player language). Hashed constant names (`{1b48f5ea}`) get their name back when the tooltip uses it
  (Jack of All Trades `Adaptive5` / `Adaptive10`).
- **cooldown**: the `Cooldown` / `CooldownCalc` calculation (per level, e.g. Arcane Comet 20 → 8, Guardian 75 → 40, First
  Strike 25 → 15) or a constant named `Cooldown` / `CooldownSeconds` / `CooldownDuration` / `CooldownTime` / `RechargeTime`.
- **text**: the in-game tooltip with every slot filled from the bin (see §4); `rawText` keeps the tooltip verbatim;
  `textHash` = sha256 over (name, "rune", text), 12 hex chars (as item passives); `shortText` = the client's short description.

## 3. Level curves

Three kinds, all from the bin:
- `ByCharLevelInterpolationCalculationPart`: linear from level 1 to 18, or, with `mScaleByStatProgressionMultiplier`, along the
  champion stat-growth curve `(L-1) x (0.7025 + 0.0175 x (L-1)) / 17` — only Fleet Footwork's heal; the wiki writes the same
  formula (`15+(145/17)*(x-1)*(0.7025+0.0175*(x-1))`).
- `ByCharLevelBreakpointsCalculationPart` (piecewise): Absorb Life (1, +0.25 per level to 5, +1 to 10, +2 after = wiki),
  `ByCharLevelFormulaCalculationPart` (a value per level): Presence of Mind (6 → 44 at level 18; the list continues to 52-60 for levels beyond 18).
- **Derived** (`source: 'derived-linear'`): four tooltips show a "min – max (based on level)" pair the perk script interpolates
  and the data has no calculation for: Health Scaling shard (`StatGainMin/Max` 10–180), Press the Attack (`MinDamage/MaxDamage`
  40–160), Conqueror (`MinAdaptivePerStack/Max` 1.8–4 adaptive force per stack), Shield Bash (`ProcBaseMin/Max` 5–30). All four
  are linear on the wiki (`10 * x`, `40 + (160-40)/17*(x-1)`, `1.8 + (4-1.8)/17*(x-1)`, `5 + (30-5)/17*(x-1)`), checked by
  `scripts/wiki-check.ts`.

Melee / ranged: the bin's `mRangedMultiplier` and `IsRangedCastRequirement` / `IsMeleeCastRequirement` conditionals give the
`ranged` values (Lethal Tempo, Fleet Footwork, Grasp, Font of Life, Demolish, Stormraider's Surge, First Strike / Hail of Blades
through `MeleeItemCalcValue` / `RangedItemCalcValue`). Stat 34 in calculations is heal and shield power (wiki Glacial Augment:
"+ 9% per 10% heal and shield power") — added to the copied evaluator's stat table.

Adaptive force: the shard bin gives both forms (`StatGain1` 5.4 AD, `StatGain2` 9 AP): 1 adaptive force = 1 AP or 0.6 AD.
Conqueror's per-stack value and Absolute Focus / Waterwalking are adaptive-force numbers (the AD form = 0.6 x).

## 4. Text

The in-game tooltip mixes effect text with live counters (`@f1@` … values the game fills while playing: "Total Healing",
"Souls harvested", bounty lists). Every line is resolved from the bin; a line that still needs a live value is left out
(`dropped-tooltip-lines.json`). Includes chosen by a run-time value (AD or AP form, melee or ranged) are replaced in
`src/overrides.ts` by text that holds for every champion, built from the same rune's bin values (e.g. Adaptive Force:
"+9 Adaptive Force (+5.4 Attack Damage or +9 Ability Power)"). The few `@fN@` slots that carry an effect number are filled from
the rune's own constants (`TOKENS`: Health Scaling, Press the Attack, Unflinching, Shield Bash, Unsealed Spellbook's 270 s
initial swap cooldown = `ShardRechargeMinutes` x 60; the wiki's `cdb` variable is 270 too). The validator rejects any `@`, `{{`, `%i:` or markup left in `text`.

## 5. Disagreements (bin vs in-game tooltip vs client text vs wiki)

| Rune | What | Bin | In-game tooltip | Client `perks.json` | Wiki | runes.json |
|---|---|---|---|---|---|---|
| Guardian (8465) | damage threshold | constants `ThresholdMin/Max` 50 / 165; calculation `ThresholdCalc` 40–150 | 40–150 (shows `ThresholdCalc`, which reuses the shield's 40 / 150) | 50–165 | 50–165 | both: constants and calculation are in `values`, `text` shows the tooltip's 40–150 — the encoder should use 50–165 (constants + wiki + client agree) |
| Guardian (8465) | shield duration | `ShieldDuration` 1.5 | 1.5 s | 1.5 s | 2 s | 1.5 (bin) |
| Guardian (8465) | guard time for allies you target | `GuardDuration` 2.5 | 2.5 s | 2.5 s | 3 s | 2.5 (bin) |
| Presence of Mind (8009) | mana per hit | `RegenAmount` 6 → 44 (levels 1-18), 52-60 beyond; `MaxFlatRestore` 50 | "6-50 (80% for ranged)" (literal text) | same | 6 → 44, ranged 80% | bin curve 6 → 44, melee only: the bin calculation has no ranged multiplier; the 80% for ranged champions is in the text and on the wiki, not in the data |
| Lethal Tempo (8008) | ranged bolt damage | calculation x 0.667 = 6 → 20; tooltip constants `TTMinNoteDamageRanged/Max` 6 / 24 | shows the calculation (6 → 20) | "6 - 24 Ranged" | x 0.667 = 6 → 20 | calculation (6 → 20) |
| Lethal Tempo (8008) | ranged attack speed per stack | 6% x 0.8 = 4.8% | 4.8% | "4% Ranged" | 4.8% | 4.8% |
| Gathering Storm (8236) | AD form | `AdaptiveAD` 6, `AdaptiveAP` 8 | literal table "8 AP or 5 AD", "24 AP or 14 AD" … (AD = 0.6 x AP, rounded) | same | 4·m(m−1) AP or 2.4·m(m−1) AD | constants as in the bin; `AdaptiveAD` 6 does not match the tooltip / wiki 0.6 ratio — use the adaptive conversion |
| Biscuit Delivery (8345) | heal | `HealthHealPercent` 0.015, `FlatHeal` 20 | "20 + 1.5% of your maximum health" | "20 + 2% of your maximum health" | not in the rune template (item page) | 1.5% (bin) |
| Glacial Augment (8351) | slow scaling with heal & shield power | stat 34 coefficient 0.9 | resolved from the bin | "+90% per 100% Heal and Shield Power" | "+ 9% per 10%" | same number everywhere; noted because the stat id was unmapped |
| First Strike (8369), Hail of Blades (9923), Fleet Footwork (8021), Grasp (8437), Font of Life (8463), Stormraider's Surge (8230) | ranged values | in the bin | in the tooltip | partly | wiki templates give `{{rd|melee|ranged}}` for most: equal | bin |

No other difference: the 20-rune / 7-shard spot check (§8) and a number-by-number comparison of every client text with the
rendered text found nothing else.

## 6. End-of-game stats (`participant.perks.styles[].selections[].var1..3`)

From the bin's `mEndOfGameStatDescriptions` string-table lines (`@eogvarN@`), read by hand where a line holds several vars
(`src/overrides.ts` `EOG`), and checked on the three Riot fixtures in `data/fixtures/riot` (30 players, 16.16 and 15.14 games,
read only): all 30 pages parse and are legal on 16.23, all 540 var values are non-negative integers, and every non-zero var is
one the rune declares. Meanings `damage` / `healing` / `shielding` / `mitigated` are what the match analysis may use as measured.

### Keystones and every rune with damage / healing / shielding / mitigation stats

| Rune | Tree / row | var1 | var2 | var3 |
|---|---|---|---|---|
| Press the Attack (8005) | Precision keystone | Total Damage (**damage**) | Bonus Damage (**damage**); fixtures (16.16): var1 = var2 for both players (2018 / 2018, 4133 / 4133): count one of them, not both | — |
| Lethal Tempo (8008) | Precision keystone | Max Attack Speed Uptime (minutes?) (**other**); the client line reads "Max Attack Speed Uptime: var1:var2 / Damage Dealt: var2" (var2 used twice, a client string bug); fixtures (16.16): (489, 507) Zeri and (164, 164) Draven — var1 is not a minute count; unverified | Damage Dealt (**damage**); unverified: see var1 | — |
| Fleet Footwork (8021) | Precision keystone | Total Healing (**healing**) | — | — |
| Conqueror (8010) | Precision keystone | Total healing (**healing**) | — | — |
| Absorb Life (9101) | Precision row 1 | Total Healing (**healing**) | — | — |
| Triumph (9111) | Precision row 1 | Total Health Restored (**healing**) | Total bonus gold granted (**gold**) | — |
| Coup de Grace (8014) | Precision row 3 | Total Bonus Damage (**damage**) | — | — |
| Cut Down (8017) | Precision row 3 | Total Bonus Damage (**damage**) | — | — |
| Last Stand (8299) | Precision row 3 | Total Bonus Damage (**damage**) | — | — |
| Electrocute (8112) | Domination keystone | Total Damage Dealt (**damage**) | — | — |
| Dark Harvest (8128) | Domination keystone | Total Damage Dealt (**damage**) | Total Souls Harvested (**stacks**) | — |
| Hail of Blades (9923) | Domination keystone | Attacks made with extra Attack Speed (**other**) | Damage Dealt (**damage**) | — |
| Cheap Shot (8126) | Domination row 1 | Total damage (**damage**) | — | — |
| Taste of Blood (8139) | Domination row 1 | Total Healing (**healing**) | — | — |
| Sudden Impact (8143) | Domination row 1 | Bonus Damage (**damage**) | — | — |
| Summon Aery (8214) | Sorcery keystone | Damage Dealt (**damage**) | Damage Shielded (**shielding**) | — |
| Arcane Comet (8229) | Sorcery keystone | Total Damage Dealt (**damage**) | — | — |
| Stormraider's Surge (8230) | Sorcery keystone | Total activations (**other**) | — | — |
| Deathfire Touch (8992) | Sorcery keystone | Burn Damage Dealt (**damage**) | — | — |
| Scorch (8237) | Sorcery row 3 | Total Bonus Damage (**damage**) | — | — |
| Grasp of the Undying (8437) | Resolve keystone | Total damage (**damage**) | Total Healing (**healing**) | — |
| Aftershock (8439) | Resolve keystone | Total Damage Dealt (**damage**) | Total Damage Mitigated (**mitigated**) | — |
| Guardian (8465) | Resolve keystone | Total Shield Strength (**shielding**) | — | — |
| Demolish (8446) | Resolve row 1 | Total Bonus Damage (**damage**) | — | — |
| Font of Life (8463) | Resolve row 1 | Total Ally Healing (**healing**) | — | — |
| Shield Bash (8401) | Resolve row 1 | Total Damage (**damage**) | — | — |
| Second Wind (8444) | Resolve row 2 | Total Healing (**healing**) | — | — |
| Bone Plating (8473) | Resolve row 2 | Total Damage Blocked (**mitigated**) | — | — |
| Revitalize (8453) | Resolve row 3 | Bonus Healing (**healing**) | Bonus Shielding (**shielding**) | — |
| Glacial Augment (8351) | Inspiration keystone | Duration enemy champions slowed (seconds) (**time**) | Damage Reduced (**mitigated**); damage the frozen zones prevented against allies | — |
| Unsealed Spellbook (8360) | Inspiration keystone | Summoner Spells swapped (**other**) | — | — |
| First Strike (8369) | Inspiration keystone | Damage Dealt (**damage**) | Gold Gained (**gold**) | — |
| Time Warp Tonic (8352) | Inspiration row 2 | — | Instant health restored (**healing**); var1 is not used | — |
| Biscuit Delivery (8345) | Inspiration row 2 | Biscuits Received (**stacks**) | — | Total Healing (**healing**); var2 is not used (0 in every fixture) |

### Every other rune with end-of-game stats

| Rune | var1 | var2 | var3 |
|---|---|---|---|
| Presence of Mind (8009) | Resource Restored (other) | — | — |
| Legend: Alacrity (9104) | Time completed (minutes) (time) | Time completed (seconds part) (time); game time at which the last Legend stack was earned, var1:var2 (m:s); 0:0 = not completed (fixtures: (11, 30), (0, 0)) | — |
| Legend: Haste (9105) | Time completed (minutes) (time) | Time completed (seconds part) (time); game time at which the last Legend stack was earned, var1:var2 (m:s); 0:0 = not completed (fixtures: (11, 30), (18, 20)) | — |
| Legend: Bloodline (9103) | Time completed (minutes) (time) | Time completed (seconds part) (time); game time at which the last Legend stack was earned, var1:var2 (m:s); 0:0 = not completed (fixtures: (18, 40), (0, 0)) | — |
| Sixth Sense (8137) | Wards sensed (other) | — | — |
| Grisly Mementos (8140) | Mementos Collected (stacks) | — | — |
| Deep Ward (8141) | Deep Wards (other) | — | — |
| Treasure Hunter (8135) | Gold Collected (gold); fixture: (210, 3) = 50 + 70 + 90 | Total Stacks (stacks) | — |
| Relentless Hunter (8105) | Move Speed Increase (other); fixtures: (32, 4) = 4 stacks x 8 move speed | Total Stacks (stacks) | — |
| Ultimate Hunter (8106) | Total Stacks (stacks) | Ultimate Haste (other); fixtures: (5, 31) = 6 + 5 x 5 | — |
| Axiom Arcanist (8224) | Ultimate cooldown reduced (seconds) (time) | Bonus ultimate damage / healing / shielding to champions (other); damage, healing and shielding together: not usable as damage alone | — |
| Manaflow Band (8226) | Total bonus mana (other) | Total mana restored (other) | — |
| Nimbus Cloak (8275) | Times activated (stacks) | — | — |
| Transcendence (8210) | Seconds refunded (time) | — | — |
| Celerity (8234) | Extra Distance Travelled (other) | — | — |
| Absolute Focus (8233) | Total time active (minutes) (time) | Total time active (seconds part) (time); time = var1:var2 (m:s); fixtures: (22, 10) twice in a 34-minute game | — |
| Waterwalking (8232) | Total time active (minutes) (time) | Total time active (seconds part) (time); time = var1:var2 (m:s) | — |
| Gathering Storm (8236) | Total Bonus AD/AP (other) | — | — |
| Conditioning (8429) | Percent of game active (other) | Total Bonus Armor (other) | Total Bonus Magic Resist (other) |
| Overgrowth (8451) | Total Bonus Max Health (other) | — | — |
| Unflinching (8242) | Seconds in combat with bonus resistances (time) | — | — |
| Hextech Flashtraption (8306) | Times Hexflashed (stacks) | — | — |
| Magical Footwear (8304) | Boots arrival time (minutes) (time) | Boots arrival time (tens of seconds) (time) | Boots arrival time (seconds) (time); time = var1:var2var3 — var2 and var3 are the two DIGITS of the seconds (fixtures: (9, 4, 5) = 9:45, (12, 0, 0) = 12:00) |
| Cash Back (8321) | Gold Gained (gold) | — | — |
| Triple Tonic (8313) | Items Gained (other) | — | — |
| Approach Velocity (8410) | Time Spent Hasted (time) | — | — |
| Jack Of All Trades (8316) | Different stats from items (stacks) | Bonus Adaptive Force (?) (other); client line "Bonus stats gained: var1 - var2"; fixtures (7, 10), (6, 8): var2 is not the 8 / 20 Adaptive Force step alone; unverified | — |

No end-of-game stats: Cosmic Insight (its line is "--") and the seven shards.

Notes on reading them:
- **Press the Attack**: var1 (Total Damage) and var2 (Bonus Damage) were equal for both players in the fixtures — count one.
- **Lethal Tempo**: the client line uses var2 twice ("Max Attack Speed Uptime: var1:var2 … Damage Dealt: var2"); the fixtures
  ((489, 507), (164, 164)) do not settle which var is the damage. Treat as unverified (estimate, not measured).
- **Axiom Arcanist** var2 mixes damage, healing and shielding: `other`, not damage.
- Times written as two or three vars: Legend runes, Absolute Focus, Waterwalking `var1:var2` (m:s); Magical Footwear
  `var1:var2var3` (var2 and var3 are the two digits of the seconds: (9, 4, 5) = 9:45).
- Bounty runes: Relentless Hunter var1 = move speed (8 per stack), var2 = stacks; Ultimate Hunter var1 = stacks, var2 =
  ultimate haste; Treasure Hunter var1 = gold, var2 = stacks — all three verified on the fixtures.

## 7. Default pages (`rune-pages.json`)

The client ships recommended pages per champion: `champion-rune-recommendations.json` (178 champion entries; most champions
appear twice, a 2026-03-16 and a 2026-11-08 recommendation set). Rule: the newest set per champion, map 11 (Summoner's Rift),
`isDefaultPosition: true`, first in file order → `rune-pages.json[<Data Dragon id>]` = `RunePage` (+ `source`, `position`,
`championKey`, and the other default-position Rift pages as `alternatives`). Coverage: all 173 champions; every page and
alternative passes `pageProblems()`. ARAM (map 12) recommendations are not used. `championperkstylemap.json` only maps a
champion to a style for client art and holds no page.

## 8. Wiki spot check (`npm run wiki:check` → `wiki-check.json`)

20 runes (Electrocute, Conqueror, Press the Attack, First Strike, Dark Harvest, Grasp, Aery, Arcane Comet, Lethal Tempo, Fleet
Footwork, Hail of Blades, Aftershock, Guardian, Taste of Blood, Cheap Shot, Sudden Impact, Bone Plating, Shield Bash, Scorch,
Presence of Mind) and the 7 shards: 72 numbers (level curves compared at all 18 levels, melee and ranged where the wiki gives
both) — 69 match, 3 differ and are explained in §5 (Guardian threshold and shield duration, Presence of Mind ranged).

## 9. For the engine and the rune encoders

- **Adaptive**: the shard is 9 adaptive force (5.4 AD or 9 AP); Conqueror 1.8–4 per stack (x 12), Absolute Focus 3–30,
  Waterwalking 13–30, Jack of All Trades 8 / +12 are adaptive-force numbers too; Electrocute, Press the Attack, Dark Harvest,
  Aery, Comet, Shield Bash deal adaptive damage (the Effect schema's `damageType: 'adaptive'`).
- **Not expressible with the current Effect schema / StatKeys** (encode as `utility` or `ignored` with a rationale, or extend):
  item haste (Cosmic Insight +10) and trinket haste (Grisly Mementos) — no StatKey; Celerity (all movement bonuses 7% more
  effective); Last Stand (damage amp by the HOLDER's missing health — only target-health conditions exist); Axiom Arcanist's
  12% healing / shielding on the ultimate (damageAmp 'ultimate' covers the damage only); Lethal Tempo's bolt damage x (1 + bonus
  attack speed) with a per-level base (Amount ratios take one coefficient, not a curve); Aftershock's resist bonus capped by a
  per-level cap (Amount.cap is one number); Glacial Augment's damage reduction against allies inside the zone; Cash Back (7.5%
  of legendary item cost refunded — not a per-minute gold flow); items granted (Triple Tonic elixirs, Biscuits, Magical
  Footwear) and Time Warp Tonic (potion timing); game-time growth (Gathering Storm by minutes, Overgrowth by minions, Grasp's
  permanent health, Dark Harvest souls, Manaflow mana, Legend stacks) needs tunables for the stacks at the scenario's time.
- **Presence of Mind** ranged 80% and **Guardian** threshold 50–165: use the values in §5, not the tooltip calculation.
- **Cooldowns per level** (arrays of 18): Arcane Comet, Stormraider's Surge, Guardian, First Strike; the holder's level picks
  the entry.
- **Modes**: `values[].modes` keeps ARAM / URF / Nexus Blitz / King Poro numbers; everything else is Summoner's Rift.
