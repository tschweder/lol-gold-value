# Gold efficiency: the wiki's method, its limits, and how to extend it

Research date: 2026-12-04. Live patch: 26.23 (wiki name `V26.23`, Data Dragon `16.23.1`, released 2026-11-18).

Everything below was taken from pages fetched on the research date. Raw downloads are in
`data/raw/wiki/`, parsing scripts in `scripts/recon-wiki/`, machine-readable results in `data/reference/`.
Statements are marked **[verified]** (reproduced from fetched data), **[wiki]** (quoted or paraphrased from a
fetched wiki page) or **[ours]** (our own inference, illustration or proposal).

## 1. Summary

- The wiki's gold efficiency is a pure stat-price index: `efficiency = sum(stat amount x gold per point) / item price`.
  28 stat keys have a price; 22 are live, 5 are historical leftovers and 1 is a zero placeholder.
- The per-stat prices are hard-coded constants in `Module:Gold value/data`, not computed from item data.
  We re-derived all 22 live constants from 16.23.1 costs: 19 match to six decimals, 3 are hand-rounded
  (life steal 53.55 vs 53.5714, percent magic pen 46.15 vs 46.1538, percent movement speed 65.105 vs 65.1042). **[verified]**
- The wiki's 222-row item table is reproduced exactly (all 222 rows, value and percentage) from the wiki's own
  two data modules with the rules in section 2. **[verified]**
- Recomputing from Data Dragon 16.23.1 matches 216 of 222 rows within 1 gold. The 6 differences are data-source
  issues, not arithmetic (section 4). **[verified]**
- Passives are only ever valued when they can be rewritten as ordinary stats, always at full uptime and at the same
  linear price. Damage procs, shields, heals, amplification, shred, crowd control and actives get no number.
  The "missing" value is only visible as a negative gold tooltip on the efficiency percentage (section 5).

## 2. The wiki method, step by step

Source: `Gold_efficiency` article (revision 4014965), `Module:Gold value`, `Module:Gold value/data`
(revision 4089674, 2026-10-23), `Module:Item stat table`, `Module:ItemData/data` (revision 4095269, 2026-11-17),
`Module:ItemData/getter`, `Template:Gold efficiency calculation`, `Template:Item info/var`.

### 2.1 Price each stat from a reference item

**[wiki]** "A stat's gold value is derived from the least expensive basic item that provides only that stat."

1. Basic stats: `gold per point = item cost / stat amount` for the cheapest single-stat basic item
   (Long Sword 350/10 = 35 per AD, Ruby Crystal 400/150 = 2.666667 per HP, and so on).
2. Secondary stats that no basic item sells alone: take a composite item, subtract the stats already priced, divide
   the residual by the amount of the new stat. Example: Last Whisper `(1450 - 20 x 35) / 18 = 41.666667` per 1% armor pen.
3. Percent movement speed has no single anchor. It is the mean residual of four epic items (Aether Wisp, Rectrix,
   Winged Moonplate, Zeal) divided by their mean % MS: `((300 + 250 + 266.67 + 225) / 4) / 4 = 65.104`, stored as 65.105.
4. Omnivamp is anchored on Gluttonous Greaves **at full passive stacks** (4% + 6% = 10%), so the anchor already
   contains a conditional passive. **[verified]** from the module comment and edit history.
5. Constants are typed by hand into `Module:Gold value/data` ("Recurring numbers should be expressed with six
   decimals (rounded)"). The file header still says "Last checked: V14.21"; the last edit is tagged `[[V26.21]]`.

The full table with arithmetic is in `data/reference/wiki-stat-gold-values.json`. Compact view:

| Stat (wiki key) | Gold per point | Reference | Arithmetic at 16.23.1 |
|---|---|---|---|
| Attack damage (`ad`) | 35 | Long Sword | 350 / 10 |
| Ability haste (`ah`) | 50 | Glowing Mote | 250 / 5 |
| Ability power (`ap`) | 20 | Amplifying Tome | 400 / 20 |
| Armor (`armor`) | 20 | Cloth Armor | 300 / 15 |
| Magic resistance (`mr`) | 20 | Null-Magic Mantle | 400 / 20 |
| Health (`hp`) | 2.666667 | Ruby Crystal | 400 / 150 |
| Mana (`mana`) | 1 | Sapphire Crystal | 300 / 300 |
| Base health regen, per 1% (`hp5`) | 3 | Rejuvenation Bead | 300 / 100 |
| Base mana regen, per 1% (`mp5`) | 4 | Faerie Charm | 200 / 50 |
| Critical strike chance, per 1% (`crit`) | 40 | Cloak of Agility | 600 / 15 |
| Attack speed, per 1% (`as`) | 25 | Dagger | 250 / 10 |
| Flat movement speed (`msflat`) | 12 | Boots | 300 / 25 |
| Percent movement speed, per 1% (`ms`) | 65.105 | 4 epic items | mean residual / mean %; exact 65.1042 |
| Percent armor pen, per 1% (`armpen`) | 41.666667 | Last Whisper | (1450 - 20x35) / 18 |
| Heal and shield power, per 1% (`hsp`) | 50 | Forbidden Idol | (600 - 50x4) / 8 |
| Lethality (`lethality`) | 30 | Serrated Dirk | (1000 - 20x35) / 10 |
| Life steal, per 1% (`lifesteal`) | 53.55 | Vampiric Scepter | (900 - 15x35) / 7 = 53.5714 (wiki rounds) |
| Flat magic pen (`mpenflat`) | 46.666667 | Sorcerer's Shoes | (1100 - 45x12) / 12 |
| Percent magic pen, per 1% (`mpen`) | 46.15 | Blighting Jewel | (1100 - 25x20) / 13 = 46.1538 (wiki rounds) |
| Omnivamp, per 1% (`omnivamp`) | 56 | Gluttonous Greaves, full stacks | (1100 - 45x12) / (4 + 6) |
| On-hit damage (`ohdmg`) | 21.666666 | Recurve Bow | (700 - 15x25) / 15 |
| Tenacity, per 1% (`tenacity`) | 10.333334 | Mercury's Treads | (1250 - 45x12 - 20x20) / 30 |
| Flat HP per 5s (`hp5flat`) | 36 | historical | old Rejuvenation Bead 180 / 5 |
| Flat mana per 5s (`mp5flat`) | 60 | historical | old Faerie Charm 180 / 3 |
| Cooldown reduction, per 1% (`cdr`) | 26.666667 | historical | "from Kindlegem" |
| Physical vamp, per 1% (`pvamp`) | 38.583333 | historical | "estimated" |
| Spell vamp, per 1% (`spellvamp`) | 27.5 | historical | until V6.9 |
| Critical strike damage (`critdamage`) | 0 | placeholder | deliberately zero |

Not priced at all **[verified]**: gold per 10 seconds (`gp10`, explicitly skipped), free-text `spec` stats such as
adaptive force, ultimate haste, basic-ability haste, summoner-spell haste, armor or magic-resistance reduction, and
every non-stat effect.

### 2.2 Value an item

`Module:Item stat table`, function `f.baseefficiency` **[verified]**:

```
for each stat key k in ItemData[item].stats:
    base = k with "unique" removed
    if GoldValueData[base] exists:  total += GoldValueData[base].val * value(item, k)
efficiency % = floor((total / buy * 100) * 100 + 0.5) / 100
tooltip g    = floor((total - buy) * 100 + 0.5) / 100
```

Details needed for an exact reproduction:

- A stat value written as `"=>Other Item"` is inherited from that item (Muramana from Manamune, Fimbulwinter from
  Winter's Approach, Immortal Path from Gluttonous Greaves, Chainlaced Crushers from Mercury's Treads).
- `gp10` and `spec` have no price entry and are skipped. `critdamage` has an entry worth 0.
- `ohdmg` has a price but is never a key in `ItemData`, so on-hit never enters the automatic table.
- `hp5flat` (36g) is historical but still applied to Doran's Shield and Guardian's Horn.
- Row set: every key of `ItemData/data` except types Minion, Turret, Basic Trinket and champion-specific items;
  Arena-only items are dropped; `buy` must be greater than 0. Result: 222 rows, of which 210 are available on
  Summoner's Rift; the rest are ARAM, Nexus Blitz or shared Arena items.
- Rounding differs between the table and item pages. The table divides the unrounded total; item pages
  (`Template:Gold efficiency calculation`) divide the total already rounded to two decimals. Doran's Shield is
  97.19% in the table and 97.18% on its own page. **[verified]**

### 2.3 Read the result

**[wiki]** "An item is said to be gold efficient if its gold efficiency is at least 100%. Generally, items with less
than 100% gold efficient have passive or active effects that are not taken into account ... This then results in a
theoretical gold deficit in the item's value; in those cases that is compensated for by the item's passive or
active effects."

Of the 222 rows, 122 are at or above 100% and 100 are below. **[verified]**

## 3. Reference numbers and how far they can be trusted

| Check | Result |
|---|---|
| Stat constants re-derived from Data Dragon 16.23.1 costs | 22 derived, 19 exact, 3 hand-rounded (see section 1) |
| Same derivation from the wiki's own item data | identical to Data Dragon for all 22 |
| Wiki item table reproduced from wiki modules | 222 of 222 exact (value to 0.01g and percentage) |
| Wiki item table recomputed from Data Dragon | 216 of 222 within 1g (largest difference among matches 0.01g) |

To reproduce the wiki exactly, use the stored constants (53.55, 46.15, 65.105, 21.666666, 10.333334), not the
exact fractions.

## 4. Data sources: what we learned

### 4.1 Data Dragon `item.json`

- The machine-readable `stats` object covers only 12 stat types. It has no ability haste, lethality, penetration,
  base-regen percentages, heal and shield power, omnivamp or tenacity. Using it alone gets 116 of 222 items wrong
  by more than 1 gold. **[verified]**
- The `<stats>` block inside `description` has the full visible stat list and reproduces the wiki for 216 rows.
- Flat regeneration that the tooltip words as a passive (Doran's Shield "Restore 4 Health every 5 seconds") is only
  in the `stats` object (`FlatHPRegenMod`, per second). Use the union of both.
- The same item name appears under several ids for other modes (`22xxxx` Arena, `77xxxx` and `32xxxx` variants).
  Filter on `maps["11"]` for Summoner's Rift.
- World Atlas (3865) has an empty description in 16.23.1.

### 4.2 The six mismatches

| Item | Wiki | Data Dragon | Cause |
|---|---|---|---|
| Doran's Shield | 437.33g | 293.33g | 4 HP per 5s is in the passive text and `stats` object, not the `<stats>` block |
| Guardian's Horn | 1120g | 400g | same, 20 HP per 5s (ARAM and Arena item) |
| Redemption | 2250g cost | 2300g cost | wiki price is wrong: its own recipe sums to 2300 (850 + 600 + 850); Data Dragon has 2300 since 16.1.1 |
| Spectral Cutlass | 2460.42g at 2800g | 2730g at 2500g | wiki id 224004 is the Arena variant; the ARAM item is id 4004 and matches |
| World Atlas | 250g | 0g | Data Dragon description is empty |
| Veigar's Talisman of Ascension | 0g at 900g | no entry | wiki uses placeholder id 999999; by name (663064) it matches |

None of the six is a current Summoner's Rift legendary with a real stat disagreement. Only Redemption is a genuine
wiki error that changes a Summoner's Rift efficiency figure (100% on the wiki, 97.83% at the real price).

### 4.3 The wiki Lua module as a source for passives

`Module:ItemData/data` is real, is the single source behind item pages and the table, is updated every patch
(last edit summary `[[V26.23]]`), and parses cleanly with a small literal-only Lua parser (334 items, no code
executed). Converted copy: `data/reference/wiki-itemdata.json`.

What is structured: id, tier, type, modes, shop menu, stats (numeric), recipe, buy price, item limits, and per
effect a slot (`pass`, `pass2` to `pass4`, `act`, `consume`), `name`, `unique`, `description`, and optionally `cd`,
`range`, `charges`, `recharge`.

What is not structured: the numbers of an effect. They sit inside wikitext prose with nested templates, for example
Kraken Slayer: `{{rd|150 + 5*(x-1) for 13|0.8*(150 + 5*(x-1)) for 13|levels=1;9 to 20|pp=true}}`. Among the 239
effects of the 212 purchasable Summoner's Rift items: 46 have a `cd` field, about 40 more mention a cooldown or
interval only in prose, 38 use melee and ranged splits, 27 use level-scaling templates and 10 use inline
expressions. Damage type, ratios, scaling stat, duration, stack counts, targets and conditions are never fields.
Some `cd` values are themselves wikitext (`{{fd|0.5}}`, `{{pp|198 to 99|type=average champion level}}`, `10 per target`).

Verdict **[ours]**: a very good source for stats, prices, recipes, effect names, uniqueness and accurate
human-written effect text with correct numbers, and the best cross-check for Data Dragon. It is not a
machine-readable effect model. Each passive still has to be hand-modelled (or template-parsed with review) into a
typed effect. The text is the right raw material for that, and the `=>` inheritance and `{{rd}}`/`{{pp}}` templates
are regular enough to parse.

Meraki Analytics' `lolstaticdata` re-publishes this wiki data as JSON, but the copy on its CDN was a patch 16.3
snapshot on the research date (73 of 319 shared item prices differ from Data Dragon 16.23.1) and its passive
`stats` are almost all zero (29 of 307 passives carry any structured number). **[verified]** Not usable as a
current source.

## 5. How the wiki talks about passives

Source: the hand-written `goldvalue` and `goldefficiency` parameters of all 222 item pages (59 pages have one) and
the rendered "Cost Analysis" section of 42 sampled pages. Data: `data/reference/wiki-cost-analysis-samples.json`.

The current wiki never writes "the passive must be worth at least X gold". That phrasing was used around 2014 and is
described in the wiki's own policy discussion ("This/these stat(s) and/or effect(s) must be worth at least X gold
for item Y to be gold efficient"). Today the deficit is a hover tooltip on the percentage, for example
"Liandry's Torment's base stats are 66.67% [-1000g] gold efficient". **[verified]**

Patterns, with rendered numbers:

1. **Deficit as tooltip.** Thornmail 77.55% [-550g], Sunfire Aegis 86.9% [-366.67g], Kraken Slayer 94.51% [-164.58g].
   Reading: the unvalued effect must be worth at least that much. This is the only statement made about damage
   procs, burns, shields and auras.
2. **Reference-item line.** "Although not a basic item, Serrated Dirk is the item from which the gold value for the
   stat lethality is derived (approximately 30 per point of lethality)."
3. **Conditional stats at full value.** "While Fervor is active, Black Cleaver becomes 129.39% [+881.67g] gold
   efficient" (20 movement speed = 240g). Force of Nature fully stacked: 6% MS + 70 MR = 1790.63g, 150.63%.
   No uptime weighting anywhere.
4. **Stacking items.** Per-stack value, full-stack value and sometimes break-even: Mejai's +100g per stack, "100%
   gold efficient at 9 stacks", 254.51% at 25 stacks. Rod of Ages +116.67g per stack, 134.62% at 10.
5. **Stat-conversion passives.** Valued from the item's own stats plus a marginal rate per 100 of the source stat:
   Rabadon's 30% of its own 130 AP = 39 AP = 780g, then +600g per 100 AP from elsewhere. Overlord's Bloodmail
   +87.5g per 100 bonus health. Dawncore +400g per 100% base mana regen.
6. **On-hit damage as a stat.** 21.67g per point of flat on-hit damage, any damage type: Wit's End 45 on-hit = 975g,
   Guinsoo's 30 = 650g, Nashor's 15 + 15% AP.
7. **Ally buffs multiplied by targets.** Ardent Censer 1058.33g per buffed champion: 146.31% on the caster,
   194.41% to 338.73% with two to five champions. Staff of Flowing Water up to 442.22%.
8. **Break-even statements.** "Sterak's Gage is 100% gold efficient at 110.1 base attack damage."
9. **Champion-dependent ranges.** Sterak's Gage: 63.85% on a level 1 Orianna, 137.19% on a level 20 Mega Gnar.
   This is the only per-champion reasoning on the wiki and it reports extremes rather than choosing a champion.
10. **Melee and ranged pairs.** Hubris 15 / 10 AD, Crimson Lucidity 10% / 8% movement speed.
11. **Regeneration and gold.** Flat regen at the historical 36g per HP5: Doran's Shield Endure 25 HP5 = 900g
    (297.18%); Warmog's Heart 300 HP5 = 10800g ("at least 454.41%"). Cull counts generated gold 1:1.
12. **Not valued.** Kraken Slayer proc, Sunfire Immolate, Liandry's burn and amplification, Thornmail, Black
    Cleaver's armor shred, Sterak's and Locket shields, Zhonya's stasis, Ionian Boots' summoner-spell haste,
    Infinity Edge's critical strike damage.

Two traps for anyone using wiki numbers as test data **[verified]**:

- On nine of the sampled pages the hand-written section overwrites the page-level total, so the item page's
  "base stats are N%" already includes a passive and disagrees with the main table: Rabadon's 96.57% vs 74.29%,
  Wit's End 118.99% vs 84.17%, Nashor's Tooth 144.31% vs 124.14%, Guinsoo's 97.5% vs 75.83%, Terminus 85.83% vs
  64.17%, Overlord's Bloodmail 101.45% vs 86.87%, Warmog's 106.02% vs 95.7%, Spirit Visage 111.73% vs 106.17%,
  Dawncore 100% vs 84%. Use the main table as the stats-only oracle.
- Some rendered lines are template mistakes (Swiftmarch "2% [-980g]", Overlord's Bloodmail "100% gold efficient at
  -55 bonus health").

## 6. Known weaknesses of the wiki method

Numbers in this section marked **[ours]** are our own illustrations using the mechanics formulas on the wiki's
`Armor`, `Armor penetration`, `Critical strike`, `Haste` and `Movement speed` pages (fetched 2026-12-04).

1. **Passives and actives are ignored unless they are stats.** 100 of 222 items are under 100% and the method cannot
   say whether the missing value is there. Liandry's Torment is 1000g short and nothing on the wiki tests whether
   its burn is worth 1000g.
2. **Conditional stats are counted at 100% uptime, or not at all.** Warmog's Heart at 454% and Doran's Shield at 297%
   are artefacts of pricing an out-of-combat or short-lived effect as permanent. The wiki's own discussion page
   notes that a Health Potion would be about 10,286% efficient by this logic.
3. **The anchor is arbitrary.** The price of a stat is whatever the cheapest basic item costs. Bigger basic items
   are cheaper per point (B. F. Sword 32.5 per AD, Needlessly Large Rod 18.46 per AP, Giant's Belt 2.57 per HP),
   so "100%" is a convention. A 2014 wiki editor noted that the community previously anchored on the most efficient
   basic item instead. A single price change to Long Sword would move every AD item's efficiency without any item
   getting stronger. Secondary anchors inherit errors: omnivamp moved from 46 to 56 in October 2026 because one
   pair of boots went from 1000g to 1100g in V26.21, and tenacity's price is whatever is left of Mercury's Treads.
4. **Composite residuals pile unrelated value into one stat.** Last Whisper's whole premium over 20 AD is assigned
   to armor penetration; Recurve Bow's to on-hit; Gluttonous Greaves' to omnivamp at full stacks. Any slot or
   build-path premium in those items is silently priced into the stat.
5. **Linear prices for non-linear stats.**
   - Penetration depends on the target. **[ours]** With 200 total AD, 10 lethality is worth the same damage as
     about 15.4 AD against 40 armor (538g at 35g per AD) but only 6.9 AD against 200 armor (241g). The wiki says
     300g always. 18% armor penetration runs the other way: about 380g of AD against 40 armor, 955g against 200.
   - Critical strike chance multiplies AD and attack speed and caps at 100%. Critical strike damage is priced at 0,
     although with 200% base critical damage Infinity Edge's +30% is about +6% attack damage at 25% crit and +15%
     at 100% crit. **[ours]**
   - Ability haste is linear in cast rate but relative gains fall as haste accumulates: +20 haste is +20% casts
     from 0 and +9.1% from 120. It is worth nothing in a single-rotation burst. **[ours]**
   - Percent movement speed scales with base speed and is cut by soft caps above 415.
   - Armor and magic resistance add 1% effective health per point, so their worth scales with the health pool.
     **[ours]** 50 armor is worth about 625 HP (1667g at the wiki's health price) on a 2000 HP target with 60
     armor, against the wiki's flat 1000g.
6. **No stat synergy.** AD, attack speed and crit multiply; health and resistances multiply; AP and haste multiply.
   A sum of independent prices cannot see that the second stat is worth more once you own the first.
7. **Percent-of-base stats are treated as champion-independent.** 100% base health regen is 300g for a champion
   with high or low base regen alike; base mana regen is counted on manaless champions; attack speed ignores the
   champion's attack-speed ratio.
8. **No slot efficiency.** A champion has six slots. 3000g of stats in one slot is worth more than the same stats
   across three slots, and component items are priced with that in mind. The measure treats gold as the only
   constraint. (Raised in the wiki's own discussion as something "we can't calculate".)
9. **Champion dependence.** The same item is worth different amounts on different champions: scaling ratios, on-hit
   reliance, mana use, range (many effects are halved for ranged users), health stacking. The wiki's only answer is
   the roster-extremes range on Sterak's Gage.
10. **No time dimension.** Stacking and scaling items are reported at zero and at full stacks, with nothing on how
    long the stacks take. Build-path smoothness and power spikes are invisible.
11. **Unvalued stats distort comparisons.** Support quest items show 264.58% because their quest rewards were
    converted into stats while everything else about them is free; consumables show 0%.
12. **Data hygiene.** Constants are hand-typed (three are slightly off), the "Last checked" comment is 2 years
    stale, physical vamp no longer "lies between" life steal and omnivamp, and at least one live price is wrong
    (Redemption).

The wiki is open about this. **[wiki]** "The gold values assigned to stats are not measures of the effectiveness of
those stats. They are simply base values..." and "The 'true' value of an item cannot be easily modeled".

## 7. Principled ways to value what the wiki skips

The common idea **[ours]**: keep the wiki's gold prices for the primary stats as the unit of account, and convert
every other effect into "how much of a priced primary stat would produce the same outcome in a defined scenario".
The effect's gold value is that stat amount times the stat's price. This keeps results comparable with the wiki
table (same currency) while making assumptions explicit and adjustable.

### 7.1 Scenario definition

Every conversion needs a scenario. Minimum fields:

- Attacker: champion, level, base stats, ability ratios and damage types, the rest of the build.
- Target profile: health, armor, magic resistance (for example squishy, bruiser, tank presets at a given level).
- Fight profile: duration, number of ability rotations, number of attacks, share of time in range, number of
  enemies hit.
- Mode of evaluation: burst (one rotation), sustained (damage per second over the window), or a weighted blend.

Report a default scenario and let the user change it. Different scenarios legitimately give different answers; the
tool should show sensitivity rather than hide it.

### 7.2 Damage passives: stat equivalence

1. Compute scenario damage with the item's stats only: `D0`.
2. Add the passive's damage: `D1` (proc damage x expected triggers, after mitigation, including cooldown limits).
3. Find the amount `x` of the champion's primary offensive stat (AD at 35g or AP at 20g) for which
   `D(stats + x) = D1`. Passive value = `x` times the price.

Notes:

- The marginal damage per point of AD or AP is champion-specific (ratios, attack share), which is exactly where
  champion adjustment enters.
- For on-hit and proc effects a cheaper first approximation is the wiki's own on-hit price: convert the proc to
  average flat on-hit damage per attack and multiply by 21.67g. **[ours]** Example: Kraken Slayer's level 1 melee
  proc of 150 on every third attack is 50 per attack, about 1083g, lifting the item from 94.5% to about 131%. This
  ignores the missing-health amplification and the 80% ranged factor, and it inherits the weakness of the Recurve
  Bow anchor, so it is a sanity check rather than the method.
- Percent-health damage needs the target profile. Burns and damage over time need the fight duration.
- Damage amplification ("deal X% more damage") is `x% x D0` and so scales with everything else in the build; it must
  be evaluated last, on the full build.

### 7.3 Penetration, shred and resist reduction

Value as a damage multiplier against the target profile: `(100 + R) / (100 + R')`, where `R'` applies the wiki's
order of operations (percent reduction, percent penetration, flat penetration). Convert the multiplier to equivalent
AD or AP as in 7.2. Team-wide shred (Black Cleaver, Abyssal Mask) additionally multiplies allied damage of that
type; value it for the holder and optionally add a stated share of allied damage.

### 7.4 Crit, attack speed and haste

Use the multiplicative model directly rather than a per-point price: expected attack multiplier
`1 + crit chance x (1 + bonus crit damage)` (wiki `Critical strike` page), attacks per second from the champion's
attack-speed ratio, cast rate `x (1 + haste / 100)` limited by fight duration and cast times. Then convert the
scenario gain to AD or AP equivalents. Ultimate, basic-ability and summoner-spell haste apply only to the relevant
cooldowns; summoner-spell haste needs a utility price (7.7).

### 7.5 Shields, heals, damage reduction, resistances: effective-health equivalence

1. Convert to effective health against the scenario's incoming damage mix: a shield of `S` is `S` raw health for
   its duration; healing `H` during the fight is `H` raw health (reduced by healing reduction if modelled);
   `r%` damage reduction is `HP_effective x r / (1 - r)`; resistances via `1 + R / 100` per damage type.
2. Express as equivalent raw health for this champion (divide by the champion's mitigation multiplier) and price at
   2.667g per HP. Or solve for the equivalent armor or MR when the comparison is against a resistance item.
3. Apply an availability weight (7.6): a 90-second-cooldown shield that triggers below 30% health is not permanent
   health.

Life steal and omnivamp: healing = damage dealt x percentage, which depends on the damage model and on fight
duration; convert to health per fight and price as above, or keep the wiki price for wiki-compatible output and show
the scenario value next to it.

### 7.6 Uptime and availability weighting

`value = full value x expected fraction of the scenario in which the effect is active`.

- Cooldown effects: `min(1, duration / cooldown)` for sustained scenarios, or "available once per fight" with a fight
  frequency assumption for long cooldowns.
- Stacking effects: integrate over the ramp (time to reach each stack) or report at a named stack count.
- Conditional effects (in combat, below a health threshold, versus champions only, melee or ranged): explicit
  condition flags evaluated against the scenario.
- Aura and ally effects: multiply by a stated number of affected allies; default to 1 and expose the parameter.

This single parameter is what separates the wiki's 454% Warmog's from a believable number.

### 7.7 Utility: movement, crowd control, tenacity, vision, mobility

There is no damage or health equivalence. Options, in increasing order of ambition:

1. Leave it unpriced and show the residual explicitly ("needs at least X gold from its slow to break even"), which is
   the honest version of what the wiki does.
2. Price by market comparables: the residual price of items whose only extra is that utility (the wiki's approach for
   tenacity and movement speed), stated as such.
3. Let the user set an exchange rate, as lolmath does with a manual "utility" input.
4. Calibrate against outcome data (7.8).

### 7.8 Empirical calibration

Per-champion item win rates by build slot are published by statistics sites (Lolalytics shows item win rate and
games by item slot per champion for patch 16.23). Such data can sanity-check a model ("items the model calls
inefficient but that win more") or fit per-champion stat weights by regression. Limits: selection effects (items
bought when ahead or behind), small samples for off-meta picks, and no causal isolation. Use it as a check, not as
the definition of value.

### 7.9 Slot and build-path adjustments

- Slot pressure: add an opportunity cost per occupied slot, or evaluate items inside a full six-item build with a
  fixed gold budget instead of in isolation.
- Marginal value in context: value an item as `value(build with item) - value(build without it)`, which captures
  synergy and diminishing returns automatically.

## 8. Existing community work (only sources opened during this research)

| Source | What it does | Passives valued? | Champion-specific? |
|---|---|---|---|
| LoL wiki `Gold_efficiency` and item pages | section 2 and 5 | only when rewritable as stats, full uptime | Sterak's Gage range only |
| LoL wiki `League_of_Legends_Wiki:Discussions/Gold_Efficiency` (2014) | editor debate on the method: anchor choice, whether to print "% efficient", temporary stats, missing stats, slot efficiency | argues both sides; documents the old "must be worth at least X gold" phrasing | no |
| Dignitas, "All That Glitters" (Lucklepto, Nov 2020) | explains the wiki method with worked examples | no: Rylai's passive "incredibly difficult to quantify"; Youmuu's 78.68% base, 122.47% with active and passive counted as stats | no |
| TheKevJames/league (GitHub, archived May 2018) | REST API computing stat-only efficiency | no: "unique abilities will not be taken into account"; ignored effects are listed in the output | no |
| lolmath.pages.dev ("Item OP") | brute-forces item combinations per champion; ranks by cost efficiency on damage (weighted DPS, burst, all-out scenarios), durability (expected survival time versus enemy damage mix) and a user-set utility weight | implied by simulation; the about page does not explain how | yes |
| chaodhib/league-sim (GitHub) | Rust/WASM damage simulator with item and combo optimizers against a dummy target | partial: "Not all items are supported", no item actives | Kha'Zix only |
| Meraki `lolstaticdata` | wiki item and champion data as JSON | data only; passive numbers remain prose; CDN copy was patch 16.3 | not applicable |
| Lolalytics champion build pages | observed item win rates by slot per champion | empirical outcome, not a valuation | yes |
| `Module:OrnnGoldEfficiency` (wiki) | separate per-stat rates for Masterwork upgrades (AH 31.25, AS 30, MR 18) | no | no |

Not accessible from this environment: Reddit (blocked for our fetcher, so no theorycrafting threads were opened),
and the contents of the "@Shakarez Item Efficiency Spreadsheet - Season 6" Google Sheet (only its title loaded).
We found no page for `itemize.lol`. We found no tool or article that publishes a gold value per passive together
with per-champion adjustment; the nearest are simulators that rank whole builds.

## 9. Recommendations

1. **Two layers, both shown.** Layer A reproduces the wiki's stat-only number exactly (stored constants, the row
   and rounding rules of 2.2) so users can reconcile with the wiki. Layer B adds modelled passive and active value
   and champion adjustment. Never blend them silently; the wiki's own item pages do and it causes the
   discrepancies in section 5.
2. **Regression-test Layer A** against `data/reference/wiki-item-efficiency.json` (222 rows), with the six known
   Data Dragon exceptions from `wiki-vs-recomputed.json` listed explicitly. Re-fetch on each patch: the wiki table
   is regenerated from its modules, so the oracle moves with the patch.
3. **Item data:** stats and prices from Data Dragon (`<stats>` block plus the `stats` object for flat regen,
   Summoner's Rift entries only), cross-checked each patch against the wiki module; a diff between the two is a
   useful alert in both directions (it found the Redemption price).
4. **Passive data:** a hand-curated, typed effect file per item (kind, trigger, damage type, base, ratios, scaling
   stat, cooldown, duration, stacks, melee and ranged values, targets, conditions), seeded from the wiki module text
   and re-verified when the wiki text for that effect changes. Do not try to infer effects from prose at runtime.
5. **Valuation:** stat-equivalence for damage (7.2 to 7.4) and effective-health equivalence for defence (7.5), with
   explicit uptime (7.6) and a small set of named scenarios. Show the assumptions next to every number.
6. **Derive, do not type, the stat prices.** Compute them from current item data each patch and show the wiki's
   stored constant alongside where they differ.
7. **Be explicit about what is still unpriced** and show the break-even residual for it, rather than inventing a
   number for crowd control or stasis.
8. **Champion adjustment** through the scenario (ratios, attack share, range, resource type, base stats), starting
   with zeroing stats a champion cannot use (mana on manaless champions) and melee or ranged values.

## 10. Open design questions

1. Unit of account: keep the wiki's cheapest-basic-item anchors for comparability, or re-anchor (for example on the
   most efficient basic item, or on a fitted price) and show wiki-compatible numbers as a secondary view?
2. Omnivamp and on-hit anchors contain passives. Keep the wiki values for Layer A only and model them in Layer B?
3. Default scenario: which target profiles, fight length and rotation count, and is the headline number burst,
   sustained or a blend? One headline number or a range?
4. How is value in a fight weighed against value outside it (regeneration, movement speed, gold generation, wave
   clear)?
5. Item in isolation, or marginal value inside a build? The second is more correct and much harder to present.
6. Which level and game time does the headline use for level-scaling effects and stacking items?
7. Team effects (auras, shred, ally buffs): count allies or only the holder by default?
8. Utility with no stat equivalent: leave as a visible residual, use market comparables, or accept user weights?
9. Should empirical win-rate data be used to calibrate weights, only to validate, or not at all?
10. Scope: Summoner's Rift only (210 rows of the wiki table) or other modes as well, where ids and stats differ?
11. How much per-champion modelling is affordable: generic archetypes first, or full kits for a subset of champions?
12. Maintenance: who re-verifies the curated effect file each patch, and what triggers a review (wiki text diff,
    Data Dragon diff)?

## 11. Files

| File | Content |
|---|---|
| `data/reference/wiki-stat-gold-values.json` | 28 stat prices with reference item, arithmetic from both sources, notes, and the list of unpriced stats |
| `data/reference/wiki-item-efficiency.json` | the wiki's 222-row table: cost, stat gold value, efficiency, availability, wiki stats, our notes |
| `data/reference/wiki-vs-recomputed.json` | Data Dragon recomputation per item, 6 mismatches with causes |
| `data/reference/wiki-itemdata.json` | `Module:ItemData/data` as JSON (334 items) plus best-effort flattened effect text |
| `data/reference/wiki-cost-analysis-samples.json` | 12 patterns, 42 rendered item-page samples, all 59 hand-written sections |
| `data/raw/wiki/` | raw downloads: page HTML and wikitext, Lua modules, templates, revision metadata, Data Dragon item.json, item pages |
| `scripts/recon-wiki/` | `lua_table_parser.py`, `goldcalc.py`, `parse_gold_efficiency_html.py`, `fetch_item_pages.py`, `extract_cost_analysis.py`, `extract_rendered_cost_analysis.py`, `build_reference.py`, `build_cost_analysis_samples.py`, `convert_itemdata.py`, `profile_itemdata.py` |

Rebuild: `python3 -I scripts/recon-wiki/build_reference.py <project root>` then
`python3 -I scripts/recon-wiki/build_cost_analysis_samples.py <project root>`.

## 12. Sources opened

- https://wiki.leagueoflegends.com/en-us/Gold_efficiency (HTML and `?action=raw`)
- https://wiki.leagueoflegends.com/en-us/Module:Gold_value and `/data`
- https://wiki.leagueoflegends.com/en-us/Module:Item_stat_table
- https://wiki.leagueoflegends.com/en-us/Module:ItemData , `/data`, `/data/removed`, `/getter`
- https://wiki.leagueoflegends.com/en-us/Module:OrnnGoldEfficiency , https://wiki.leagueoflegends.com/en-us/Module:Do_for_every_item
- https://wiki.leagueoflegends.com/en-us/Template:Item_info , `/var`, `/doc`; `Template:Gold_efficiency_calculation`; `Template:Base_gold_efficiency`; `Template:Gold_value`
- 222 item pages through `api.php` (wikitext) and 42 item pages as rendered HTML
- https://wiki.leagueoflegends.com/en-us/League_of_Legends_Wiki:Discussions/Gold_Efficiency
- https://wiki.leagueoflegends.com/en-us/V26.23 , `Armor`, `Armor_penetration`, `Critical_strike`, `Haste`, `Movement_speed`, `Tenacity`, `Life_steal`, `Heal_and_shield_power`
- https://ddragon.leagueoflegends.com/api/versions.json and `/cdn/16.23.1/data/en_US/item.json` (also 16.22.1, 16.1.1, 15.24.1 for the Redemption price)
- https://dignitas.gg/articles/all-that-glitters-a-guide-to-gold-and-gold-efficiency-in-league-of-legends
- https://github.com/TheKevJames/league
- https://lolmath.pages.dev/info/about
- https://github.com/chaodhib/league-sim
- https://github.com/meraki-analytics/lolstaticdata and https://cdn.merakianalytics.com/riot/lol/resources/latest/en-US/items.json
- https://lolalytics.com/lol/tierlist/ and https://lolalytics.com/lol/jinx/build/
