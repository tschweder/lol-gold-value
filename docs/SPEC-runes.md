# Runes — feature contract (2026-12-05)

User request: "please also add runes that are included in the calculation". Runes and stat shards must count in
the build tester, the damage calculator and the match analysis. Patch 16.23.1; no remembered rune numbers —
everything from the snapshot (CommunityDragon `perks.json` / `perkstyles.json` and the game bins for constants,
Data Dragon `runesReforged.json` for names/icons), cross-checked with the live wiki.

## 1. Rune data — `packages/runes` (new; kits agent)

- Generator → `data/generated/runes.json`:
  ```ts
  interface RuneRecord {
    id: number; key: string; name: string;
    tree: 'Precision' | 'Domination' | 'Sorcery' | 'Resolve' | 'Inspiration' | 'Shards';
    treeId: number; row: 0 | 1 | 2 | 3;          // 0 = keystone; shards: row 0 offense, 1 flex, 2 defense
    icon: string;                                 // file under apps/web/public/img/rune/
    text: string; rawText: string; textHash: string;   // player language, like item passives
    values: { key: string; kind: 'constant' | 'calculation'; ... }[];  // bin constants, level curves, melee/ranged
    cooldown?: number | number[];
    endOfGameStats?: { var: 1 | 2 | 3; label: string; meaning?: 'damage' | 'healing' | 'shielding' | 'mitigated'
                       | 'gold' | 'time' | 'stacks' | 'other' }[];   // what participant.perks var1..3 report
  }
  interface RuneTree { id: number; name: string; icon: string; rows: number[][] }   // legal choices per row
  ```
  plus `shardRows` (the three stat-shard rows) and the rules of a legal page (keystone + one per row of the
  primary tree, two runes from different rows of the secondary tree, three shards).
- Default pages: if the game data carries recommended rune pages per champion (research it; e.g. champion
  bins or the client's recommended-perks data), emit `data/generated/rune-pages.json` = `{ championId:
  RunePage }` with the source; otherwise document that none exists.
- Self-host rune and tree icons (`apps/web/public/img/rune/`).
- Research doc `packages/runes/RESEARCH.md`: what `participant.perks.styles[].selections[].var1..3` mean per rune
  (from `perks.json` end-of-game stat descriptions; verified on the match fixtures), and every rune whose
  numbers differ between bin, tooltip and wiki.

## 2. Engine support (engine agent)

```ts
interface RunePage { primaryStyle: number; subStyle: number; perks: number[] /* 6: keystone, 3 primary, 2 secondary */;
                     shards: number[] /* 3 */ }

interface RuneModel {            // packages/models/src/runes/<id>-<kebab-name>.ts — one per rune and shard
  runeId: number; name: string; reviewedPatch: string; textHash: string;
  tunables?: Record<string, Tunable>;
  effects: Effect[];             // the SAME Effect union as item passives (stat, adaptiveForce, damage, damageAmp,
                                 // heal, shield, damageReduction, penetration, cooldownRefund, utility, gold, ignored …)
  modelNotes?: string;
}
```
- `EvalContext.runes?: RunePage | 'default' | 'none'`; `DamageCalcRequest.runes?` likewise;
  `analyzeMatch` reads the participant's real page from `match.info.participants[i].perks`.
- **Generic mode stays rune-less** (wiki-compatible numbers unchanged). Champion mode default: the champion's
  default page if `rune-pages.json` provides one, else `'none'` — decided by data availability, documented.
- Stat shards and stat runes enter the stat sheet (adaptive force resolves to AD or AP by the champion's
  `adaptive`); damage runes and amplifiers enter the rotation like item passives; level-scaled values use the
  holder's level.
- Valuation: runes are free. `BuildValuation.runes: { runeId, name, gold, lines: EffectValuation[] }[]` — each
  rune's gold-equivalent value in this build, shown separately; build `totals.efficiency` stays items ÷ item
  cost, but item values are computed WITH the rune page (runes change what items are worth, e.g. adaptive force
  feeding Rabadon's). `totals.runeGold` additive.
- Damage calculator: rune damage lines (`DamageReport.runeProcs`, same shape as `itemProcs`), rune amplifiers on
  covered lines, shard stats in the sheet; the combo applies keystones where their trigger fits (Electrocute
  after three hits, First Strike on the first hit, Press the Attack after three attacks, Dark Harvest below 50 %,
  Conqueror at full stacks …) — documented per rune.
- Match analysis: the real page; rune stat and shard contributions come out of the "base & kit" residual;
  rune damage / healing / shielding use the **measured** `var` values where `endOfGameStats` says what they mean
  (labelled measured), otherwise the model (labelled estimate). Output `MatchAnalysis.runes:
  { runeId, name, measured?: {...}, damage, healing, shielding, mitigated, steps }[]`.
- Tests: every rune model evaluates without NaN or negatives; shards change the sheet exactly; adaptive force
  resolves correctly; generic table unchanged; rune page legality validation; damage-calc keystone procs
  hand-computed for Electrocute, Conqueror, Press the Attack, First Strike, Dark Harvest, Grasp, Aery, Comet,
  Lethal Tempo / Fleet (whichever exist on 16.23); match fixtures: rune var values parsed and reconciled.

### 2.1 As shipped (engine, 2026-12-05)

- **Types** (`packages/engine/src/rune-types.ts`, exported from `@lolgv/engine`): `RuneRecord`, `RuneTree`, `RuneData`
  (`{ runes, trees, shardRows }` read from runes.json; other top-level fields ignored), `RunePage`, `RunePageSpec`
  (`RunePage | 'default' | 'none'`), `RuneModel`, `RunePages`, `RiotPerks`; `runePageProblems(page, data)` (player-
  language reasons, empty = legal) and `runePageFromPerks(perks)` (page + var1..3 per rune). `AppData.runes`,
  `.runeModels`, `.runePages` are optional; `node/load-data.ts` loads them when the files exist.
- **Requests**: `EvalContext.runes` / `.runeTunables` (by rune id: rune and item ids overlap, Conqueror and an item
  are both 8010), `DamageCalcRequest.runes` / `.runeTunables`. Omitted = `'default'`: the champion's page from
  rune-pages.json when it has one (it does since packages/runes emits the client's recommended pages), else none.
  `engine.defaultRunePage(championId)`, `engine.runePageProblems(page)`. An illegal page is still counted, with a
  warning per problem (`BuildValuation.runePage.problems`); runes without a model count nothing (warned).
- **How a rune is evaluated**: each rune and shard of the page becomes a free stand-in entry (no stats, no cost, no
  slot) whose one passive `rune:<id>` holds the rune's effects, placed on the sheet BEFORE the items. So the three
  stat passes, every effect evaluator, the cap allocation (a capped stat's excess belongs to the items that push the
  sheet over it), the damage calculator and the match analysis treat a rune exactly like an item passive. Runes take
  no playstyle weights (they have no reference users). Generic mode never builds rune entries: verified with the
  15,036-value snapshot (0 values differ) and the test "generic table identical with and without rune data".
- **Valuation**: `BuildValuation.runes[]` = `{ runeId, name, gold, lines: EffectValuation[] }` (lines: genericGold 0,
  fit 1 unless gated), `totals.runeGold` = their sum; `totalGold` / `efficiency` are items only, valued with the page.
  `valueItem` in champion mode is the one-item build, so it also uses the page.
- **Schema additions for runes** (all optional, `model-types.ts`): `damage.damageType: 'adaptive'` (physical or magic
  like adaptive force: the larger of bonus AD and AP, the champion's adaptive type on a tie); trigger
  `{ kind: 'afterHits', hits, from: 'attacks' | 'attacksOrAbilities', cooldown? }` (fight model: qualifying hits ÷ hits,
  limited by the cooldown); `damage.onlyBelow/AboveTargetHealthPercent` (fight model: the fights whose health
  window - health spread evenly around the scenario average - reaches it, i.e. all or none); `damageAmp.activation`
  (combo only); ramp `hits: 'attacksOrAbilities'`.
- **Damage calculator**: `DamageReport.runeProcs` (same shape as `itemProcs`), `DamageReport.runePage`; rune
  penetration and amplifiers apply to every line like items'; shard and rune stats are on the sheet. Combo handling,
  per encoding (ENCODING-GUIDE "Encoding runes"): `afterHits` procs fire on the step that lands the Nth hit (attacks
  count 1, a damaging ability cast 1), once per combo with a cooldown - Electrocute (3 attacks or abilities), Press
  the Attack (3 attacks), Grasp / Aery (1); a health window delays a due proc to the first hit that STARTS inside it -
  Dark Harvest (below 50 %); `activation` amplifiers switch on with their hit - First Strike (first hit, included),
  Press the Attack's 8 % (after the third attack); health-window amplifiers - Cut Down (above 60 %) - follow the
  dummy's health step by step; ramped rune stats - Conqueror - are re-read at the stacks reached before each step
  (`sheetAt`), while the static lines show the fight model's average (warned). `onAbilityHit` procs (Comet) use the
  existing once-per-combo rule. Rune heals are not shown (the calculator lists damage).
- **Match analysis**: the page from `participants[i].perks` (`MatchAnalysis.runePage`); the runes' stat grants are on
  the engine's sheet, so they leave the "runes, levels, buffs" residual and are credited to the rune (stat
  attribution, like an item's stats) together with its effects' modelled damage, healing, shielding and mitigation.
  `MatchAnalysis.runes[]` = `{ runeId, name, slot, measured?: { vars, values[] }, damage, healing, shielding,
  mitigated, basis, confidence, steps }`; `MatchMinute.runeDamage`; reconciliation lines carry `runes`. Where
  runes.json gives a var a `meaning`, the first var of each meaning replaces the estimate (`basis: 'measured'`):
  damage moves between the rune and base & kit minute by minute in proportion to what is left in base & kit (or to
  the rune's own estimate when the measured value is lower), so every share stays ≥ 0 and every minute still sums to
  the measured damage; measured healing is taken off the healing pool before the items' modelled healing is scaled.
  Item gold values use the player's page (`goldValue` with the page; 'none' without perks). Without runes.json the
  page is listed and its runes count nothing.
- **Models, stubs, validation**: rune models in `packages/models/src/runes/` with a generated `runes/index.ts`
  (`runeModels`, `runeModelsById`); `npm run models:stubs` creates TODO stubs for every rune of runes.json;
  `export-models.ts` writes `data/generated/rune-models.json` (separate from models.json, same `{ meta, models }`
  shape); `npm run data:validate` checks rune models against runes.json (missing file, changed text hash, unknown
  runes in trees, structural checks shared with items) and reports `runes todo`. CLI: `cli.ts rune <rune> --champion
  <id> [items]`, `--runes default|none|id,id,…` on build / next / item / damage.

### 2.2 Rune round 2 (engine, 2026-12-05; docs/rune-backlog.md "Orchestrator decisions")

- **Fit references with runes** (decision 1): with a page (default or requested), champion mode uses scenario caches
  whose standard loadouts carry every champion's own default page (`scenarioCache(S, runed)`): exchange rates, model
  prices, references and "fit 1" are those of champions with their usual runes. A stat's buyers are read from the
  loadout's items (`templateBag`), so a shard does not make everyone a buyer of attack speed. Generic values shown next
  to champion values (`genericGold`) and the playstyle reference users stay generic. `runes: 'none'` reproduces the
  rune-less engine exactly (tested). `championProfile(id, S, runes?)`; `debug.exchangeRates / statUsers / loadout`
  take `runed`. Generic: 4,668 values (loadouts and generic tables, 12 presets) unchanged.
- **Schema** (additive): `BasicNum` may be 18 values by level (every `Num`: trigger cooldowns now take `Num`,
  `Amount.cap` too); `Tunable.byStage` with `Scenario.stage` (presets: the id's prefix; the calculator and the match
  analysis: the preset nearest the level); `onlyBelow/AboveHolderHealthPercent` on any effect and ratio
  `holderMissingHealth` (`Scenario.holderAvgHealthPercent`, default `CONSTANTS.HOLDER_AVG_HEALTH_PERCENT` = 50;
  `DamageCalcRequest.holderHealthPercent`, default 100); triggers `firstAttacksAfterCooldown` and `atFullStacks`;
  `afterHits.chargeUp`; ramp `perAttack` / `perAbility`; `damageAmp.duration`; `requires.hasImmobilize /
  hasSelfShield / hasDash` (kit flags; unknown = met with a note; self-shield falls back to the kit's shield parts).
- **Combo**: a clock (attack 1 ÷ attack speed, cast `MIN_CAST_INTERVAL`; `ComboStep.time`) runs charge-ups, proc
  cooldowns (an `afterHits` proc fires again after its cooldown and `hits` more hits) and amplifier durations;
  `onImmobilize` fires on casts whose ability's `cc` immobilises (first cast as fallback for kits without flags, warned).
- **Round 3** (after the migrations): an `afterHits` proc carried by attacks fires on an attack step only; procs with
  a cooldown (`onAbilityHit`, `spellblade`, `onUltimate`, `periodic`, …) re-arm on the combo clock, per their per-level
  cooldown (Comet 8 s at level 18 fires again; Spellblade procs again after its 1.5 s); per-level cooldowns print the
  value at the level; the holder's average health depends on the role (`CONSTANTS.HOLDER_AVG_HEALTH_BY_ROLE`,
  `holderHealthPercent(S, kit)`; a scenario's `holderAvgHealthPercent` overrides it).
- **Not changed**: the fight model's `onImmobilize` count (archetype estimate) - Fimbulwinter and Solstice Sleigh use it
  and generic numbers must not move.

## 3. Rune encodings (encoding agents)

One `RuneModel` per rune and shard, following `packages/models/ENCODING-GUIDE.md` (same rules: numbers from the
bin values, assumptions as tunables with help text, utility as grade C with a rationale, every sentence covered
or `ignored`).

## 4. Web

- A **rune page editor** component: primary/secondary tree, keystone, rows, shards, legality enforced, icons,
  tooltips with the player-language text; "default page" and "no runes" buttons; URL-synced (compact encoding).
- Build tester: rune editor in the setup column; a "Runes" section in the results showing each rune's gold
  equivalent (free), and item values computed with the page. Damage view: rune editor in the caster panel,
  rune proc cards, rune amplifiers marked on lines. Champion page: the default page. Match view: the player's
  real page with per-rune measured/estimated contributions.
