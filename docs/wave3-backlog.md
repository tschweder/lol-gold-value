# Wave 3 backlog — issues collected by the orchestrator from agent reports

Input for the calibration, audit and integration agents. Each entry names its source.

## Engine / model

- **Generic reference users are chosen by stat block, not by who buys the item** (ad-a). Skews generic rows:
  Muramana valued on Zyra/Sion/Ekko (170 % generic vs Ezreal 141 %, Jayce 115 %); Ravenous Hydra's Cleave valued
  on ranged Ashe/Twitch; Sundered Sky on Akshan. Needs a better `R(item)` (e.g. include melee/ranged and
  archetype affinity, or the item's tags) — SPEC §6.2.
- **Cast counts are optimistic** (`1 + T ÷ cooldown`) → spellblade and burn passives sit high (engine agent).
  A DoT ability is counted once per second for on-ability-hit procs (ad-a, Muramana).
- **Mana fit**: Karthus mana 1.87 vs AP 0.75; inside a build his only mana item clamps at 2.5 (engine agent).
- **Build efficiency depends on the preset**: UI should choose the preset nearest the build's cost; engine warns
  above 1.5 × baselineGold (engine agent).
- **Utility ultimates**: `AbilityKit.utilityShare` is being added by kit QA; engine must use it for ultimate-haste fit.
- Passives do not amplify each other's procs; crowd control is not in the kit schema (engine agent).
- `data/model/stat-values.json` model-priced display prices must be regenerated once kits are final
  (`data:update --offline`).
- `apps/web` must allow `.ts` import extensions (engine sources import with them).

## Schema gaps reported by encoders (decide: extend schema or accept approximation)

1. Damage to secondary targets only (`targetsHit − 1`): Cleave, Runaan's — approximated as `onHit everyN: 2`,
   which does not follow `scenario.targetsHit`.
2. `damageReduction.percent` cannot take a melee/ranged split; no delayed-damage effect (Death's Dance).
3. No ratio on the holder's own missing health (Sundered Sky).
4. `Amount` cannot reference a tunable.
5. No heal scaling with another effect's damage.
6. `resource` has no effectiveness / availability knob.
7. `stacks.max` required but some stacks are uncapped (Hubris).
8. `energized` capped at one proc per attack (Voltaic Cyclosword's ability-delivered proc).
9. No per-target cooldown; no per-cast lockout on `onAbilityHit`.

## Cross-encoder consistency

- Grievous Wounds utility estimate: 275 g (Mortal Reminder, Executioner's Calling) vs 300 g (Morellonomicon,
  Oblivion Orb). Pick one.
- `uniqueGroup` strings in use: `Grievous Wounds`, `Lifeline`, `Spellblade`, `Awe`, `Cleave`, `Quicksilver`
  (check Quicksilver Sash carries it).
- Move-speed bursts priced at full move-speed price × uptime (Black Cleaver seed convention) look high:
  Mercurial Scimitar's 2 s burst = 651 g, more than its cleanse.
- Lifeline items assume the shield triggers and is fully absorbed every fight (Sterak's seed convention):
  Immortal Shieldbow 1026 g, 149 % in the early preset.

## Data

- `sr-items.json` `wikiText` drops the wiki module's `description2` (second half of some passives: Muramana,
  Runaan's, Shojin). Encoders worked around it from the live wiki.

## Web

- Preset auto-selection by build cost; "best swap" for full builds; touch reorder; methodology page should load
  `packages/engine/docs/model.md`; caveat text for champions whose ultimate value is utility.
- Default table sort puts starters/boots on top (they are the most efficient by design) — consider defaulting
  the class filter to legendary.

## Added from the ad-b encoder report

### Engine
- **`cooldownRefund` on basic abilities returns negative gold** (Navori Flickerblade: −54 g on Karthus, −100 g on
  Gwen; 209 champion × preset combinations negative on real kits). Shorter cooldowns raise "casts wanted", the
  cast-time soft cap scales all casts down, and casts shift to cheap abilities. Makes `npm test` red
  (performance.test.ts "rows are finite numbers and consistent"). Fix the evaluator (a refund must never reduce
  output: the champion would simply not cast more), not the encoding.
  Repro: `node packages/engine/cli.ts item 6675 --champion Karthus`.
- Navori's generic passive is ~16 g because its marksman reference users are cast-time limited; Riven gets 402 g.
- **Penetration inconsistency**: a `penetration` effect is valued at its scenario gain while stat-block
  penetration stays at the wiki price (Terminus 22 % = 2340 g at late-tank vs Lord Dominik's 35 % stat = 1458 g).
  Expected by design in generic mode, but the UI/methodology must explain it, and the audit should check the
  effect path is not over-generous.
- **In-combat move-speed bursts** priced at wiki price × share of fight: Stormrazor 879 g, Hexplate 781 g,
  Stridebreaker 456 g, Youmuu's 533 g, Mercurial 651 g. Decide one convention for temporary move speed
  (share of fight vs share of game time differ 5–10×) and apply it across all items including the seeds.
- Terminus 151.6 % (194.7 % late-tank); stack averages don't follow the holder's attack count.
- Tiamat 143.8 %: passive is 2.6× the item's deficit.

### Schema gaps (additional)
- No "on ultimate cast" trigger for non-damaging ultimates; an amount cannot be scaled by (1 − crit chance);
  scenario has no target bonus health (Lord Dominik's Giant Slayer uses a hard-coded base-health curve — review);
  no refund of *remaining* cooldown; no reference to other on-hit effects (Guinsoo's); stack averages/uptimes
  cannot depend on attack count or split melee/ranged; a shield cannot be restricted to magic damage (Maw);
  no enemy healing/shields in the fight model (Grievous Wounds, Serpent's Fang are flat estimates);
  Manamune's stack AD is credited to manaless champions (~183 g).

### Consistency
- uniqueGroups also in use: `Annul` (Edge of Night, Banshee's Veil), `Manaflow`.
- `sr-items.json` wikiText garbled for Fiendhunter Bolts.

## Added from the AP encoder report

### Engine
- Same `cooldownRefund` negative-value bug, root cause candidate: Karthus's basic-ability-haste elasticity is
  negative (unclamped −0.09) — faster cooldowns make the rotation cast his non-damaging W more, draining mana
  from Q and E. The rotation should never cast more of something that lowers output.
- **No negative effects allowed** by the performance test, so real costs cannot be expressed (Actualizer's doubled
  mana cost, est. −350 to −600 g, is `ignored`). Decide whether to allow signed effects.
- Champion conditions are missing on non-utility effects (uses mana, has an immobilise, can heal/shield allies,
  ability range, melee/ranged for damageAmp): wrong users get value — Jinx 546 g from Imperial Mandate, Darius
  507 g from Horizon Focus, Zed 642 g from Echoes of Helia, Katarina 1755 g from Actualizer (manaless champions
  cannot activate it).
- A ratio stat grant does not see another effect's stat grant (Archangel's Awe misses Manaflow mana).

### Outliers to audit
- Shurelya's Battlesong 194 % (move-speed burst convention, × 3 beneficiaries), Actualizer 177 %,
  Seraph's Embrace 173 % (Lifeline shield counted in full), Bloodletter's Curse 151 % (2314 g at late-tank),
  Blackfire Torch 154 %, Echoes of Helia 155 %, Lost Chapter 153 %, Rod of Ages 149 %.

### Consistency
- `Awe` group: on Manamune/Muramana (AD encoders) but deliberately NOT on Archangel's/Seraph's (AP encoder:
  Muramana and Seraph's can be owned together). Check the real item-limit groups in items.json and make
  the four consistent.
- Rocketbelt cooldown: tooltip/wiki 50 s vs bin activeSpell 40 s (encoder used 50).
- Horizon Focus: wiki says Focus also applies Hypershot's +10 % mark; encoder valued the reveal only.
- Dusk and Dawn's "applies on-hit effects an additional time" is valued at 0.

### Process
- The scratchpad is shared by parallel agents; one overwrote another's helper script. Give each agent its own
  scratch subdirectory.

## Added from the tank encoder report

### Engine
- **`onUltimate` gives 0 triggers when the ultimate deals no damage** (Zeke's Convergence on Alistar, Taric,
  Soraka, Shen, Janna, Lulu). Should trigger on cast, gated by ultimate availability.
  Repro: `node packages/engine/cli.ts item 3050 --champion Alistar`.
- **`damageAmp` for allies ignores `appliesTo`** — allies get the percent on all their damage.
  Repro: `node packages/engine/cli.ts item 8020 --set allyMagicShare=1` → 1793 g for "12 % more magic damage".
- **Heal/shield power stat pricing far above effect pricing**: Moonstone on Soraka = 24 × 50 g × fit 2.5 = 3298 g
  (286 % total); her own elasticity × GPO is ~50 g/pt vs 125 g charged. Spirit Visage encoded as HSP gives
  Soraka 3435 g for a *received*-healing amp. Needs (a) a "healing received" effect distinct from HSP and
  (b) a sanity cap on HSP fit.
- Same-item stat grants do not feed each other when an item is valued alone (Winter's Approach Awe misses the
  Manaflow mana). Shields are multiplied by the holder's own heal/shield power including temporary max health.

### Outliers to audit
- Fimbulwinter 178 % (134 % on stats: carries Winter's Approach's price — transform items need a cost note),
  Protoplasm Harness 165 %, Locket 160 % (two-thirds is the two allies), Kaenic Rookern 149 %, Moonstone 150 %,
  Heartsteel 138 % (912 g rests on a "12 procs so far" bet).

### Schema gaps (additional)
- No amplifier for heals/shields *received*; a heal cannot be a percent of another effect's damage; no
  "basic attacks taken" trigger; no access to an ally's damage / damage taken / mana spent; `beneficiary: 'ally'`
  always means `alliesAffected` allies (no single-ally option, no cost to the holder); `aoe` includes the primary
  target; `statAmp` has no uptime; `uniqueGroup` is per passive, not per effect.

### Consistency
- **Grievous Wounds**: `Thorns` group on Thornmail/Bramble vs `Grievous Wounds` elsewhere → a build with
  Thornmail + Morellonomicon counts Wounds twice. Values in use: 200 (Thorns), 275 (AD), 300 (AP).
- **Awe**: grouped on Manamune/Muramana, ungrouped on Archangel's/Seraph's/Winter's Approach/Fimbulwinter.
- **Lifeline** convention (triggers every fight, 75–90 % used) drives Sterak's, Shieldbow, Protoplasm, Rookern,
  Maw, Hexdrinker, Seraph's — set one availability convention tied to cooldown and fightInterval.
- **Slow yardstick** is consistent across groups (slow % × ~390 MS × 12 g × share of fight × 0.5).
- Grade of uptime-conditional move speed: `A` in seeds, `B` in Phage — pick one.
- Quicksilver cleanse 600 g (QSS, Mercurial) — consistent.

## Added from the support/misc encoder report

### Engine
- **Reference users tie-break alphabetically** when the stat block has only fit-1 stats (`engine.ts` ~line 348):
  Swiftmarch's reference users are Aatrox, Ahri, Akali, Akshan, Alistar… Repro: `cli.ts item 3170`.
- **Support items' reference users are not supports** (Bloodsong valued on Nunu, Skarner, Dr. Mundo, Karthus…).
  Repro: `cli.ts item 3877`. `R(item)` needs role/archetype affinity (see first entry of this file).
- **Stat-less items are averaged over all 173 champions** — halves every consumable's generic row
  (Elixir of Sorcery AP line 99 g generic vs 257 g on Lux).
- **`damageReduction` with uptime < 1 is linear in uptime** (`effects.ts`, `gain = (E_with − E) × uptime`):
  35 % for 20 % of a fight gives +10.8 % EHP instead of +7.5 %.
- **Cost-0 items print "efficiency 0.0 %"** — should be n/a (trinkets, Kalista's spear); UI too.
- No adaptive-force stat (Swiftmarch entered as both AD and AP lines → +10–60 % double count on one champion).

### Outliers to audit / presentation
- Support-quest items are 414–880 % against the 400 g World Atlas price (the upgrades are free). They must not
  top the efficiency table as if comparable: show them in their own class, excluded from default ranking.
- Tier-3 boots are free role-quest upgrades (Crimson Lucidity 225 %, Armored Advance 167 %): same treatment.
- Staff of Flowing Water 220 % (ally share alone 1860 g, allies priced whether or not they use AP — same as the
  Ardent Censer seed at 161 %); Redemption 187 %; Dark Seal 242 %; Mosstomper 173 %.
- Ally stat buffs priced at plain stat prices regardless of who the allies are: set one convention
  (e.g. a default ally-usefulness factor) across Ardent, Staff, Bandlepipes, Shurelya's, Zeke's, Locket.
- Elixirs 30–51 %, Health Potion 64 % — temporary items valued over minutesHeld; check the convention reads
  sensibly in the UI.

### Schema gaps (additional)
- No "exactly one ally" beneficiary (Sleigh, Mikael's, Diadem use a 0.5 share that breaks if alliesAffected
  changes); no way to require an ally heal/shield in the holder's kit; `damage` has no uptime/hit-share field;
  no single-hit flat block; tunables cannot reference scenario fields; no ratio on base mana regen.

### Consistency
- New uniqueGroups: `Glory` (Dark Seal, Mejai's), `Slay` (Gluttonous Greaves, Immortal Path), `Manaflow` on Tear
  and Whispering Circlet.
- Vision anchor: Control Ward = 75 g; a Stealth Ward = 30 g; applied consistently within this group — make
  Umbral Glaive (50 g per ward cleared) and Horizon Focus (40/60 g) consistent with it.
- Mosstomper shield amount is wiki-only (absent from the bin).

## Added from the kit QA report

- `AbilityKit.utilityShare?` / `utilityRationale?` now exist in packages/kits (86 ultimates carry a value;
  meaning documented in packages/kits/REVIEW.md §12). **The engine does not read it yet**: Twisted Fate, Taric,
  Tryndamere, Kayle (invulnerability), Bard, Sivir, etc. show no ultimate value until it does.
  `packages/engine/src/kit-types.ts` and SPEC §4 need the two fields.
- The cast budget subtracts every ultimate cast, so Corki, Teemo and Kog'Maw show Q/W/E at exactly 0.
- One `targeting` per ability cannot express mixed abilities; trap ultimates (Teemo) get almost no
  ultimate-haste fit; Pyke R's execute looks undervalued.
- Ultimate-haste fits to sanity-check after engine support lands: Jhin 2.26, Lucian 1.96, Janna 1.69,
  Annie 1.44, Karthus 1.13, Aphelios 1.01, Shen 0.87, Kayle 0.74, Kassadin 0.48, Malphite 0.45, Jinx 0.07,
  Anivia 0, Udyr 0.
- Judgment values needing a player's eye: all utilityShare values; Samira 15 s / Quinn 30 s modelling cooldowns;
  Kassadin/Kog'Maw chain-average mana costs; pet attack counts; the 0.6 post-mitigation factor on drain heals.

## Orchestrator note on reading the numbers

Most legendaries land at 110–150 % total. That is partly inherent — the gold anchors are basic-item prices and
the wiki's stats-only number is already ~90–125 % for many legendaries — so 100 % is not a "fair price" line for
completed items. The UI and methodology should present efficiency relative to the item class (median as par).
