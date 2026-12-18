# How Gold Value prices items

This page explains every number the tool shows: the formulas as they are implemented in `packages/engine/src`,
every constant that had to be chosen by judgment, and what the model does not capture. It is written for a League
player who is comfortable with a little algebra. Patch 16.23.1.

Each section names the source file that implements it. You can reproduce any number from the command line:

```
node packages/engine/cli.ts item "Kraken Slayer"                      # generic row with the full derivation
node packages/engine/cli.ts item "Kraken Slayer" --champion Jinx      # the same item for one champion
node packages/engine/cli.ts champion Karthus                          # stat fit and why
node packages/engine/cli.ts rates --scenario late-tank                # exchange rates and reference elasticities
node packages/engine/cli.ts refs                                      # who each legendary's generic row is valued on
```

---

## 1. The idea in one paragraph

Gold is the unit. The wiki's gold efficiency prices an item's stat block at what the cheapest basic item charges
for each stat (10 AD costs 350 g as a Long Sword, so 1 AD = 35 g). We reproduce that number exactly and add two
things the wiki cannot do. First, every passive and active is converted to gold by asking **what it does in a
defined fight** (how much damage it adds, how much effective health it adds) and pricing that outcome at the rate
at which the typical buyers of attack damage, ability power and health get the same outcome from those stats.
Second, every value can be re-evaluated **for one champion**: a stat or passive is worth as much as that champion
can actually use it, and as much as it matters for the way that champion is played.

Three layers, never blended silently:

| Layer | What it is | Where you see it |
|---|---|---|
| 1. Stats | `Σ amount × wiki price` | "stats-only" column; identical to the wiki table |
| 2. Passives | each effect valued in the scenario | effect lines with a grade (A, B, C) and a step-by-step derivation |
| 3. Champion fit | the same values for a chosen champion | `fit` on every line (1 = what the stat or passive gives its typical buyer) |

## How to read an efficiency number

**100% is not a fair-price line.** The gold anchors are the prices of *basic* items: 1 AD is worth 35 g because a
Long Sword sells 10 AD for 350 g. Basic items are the most expensive way to buy a stat. A completed item combines
several stats, usually at a discount on those prices, and then adds a passive on top, so:

- the wiki's stats-only number is already 90 to 125% for most legendary items;
- with the passive valued, the median legendary lands near **130%** in every preset (125 to 136%; at the default
  preset the range is 83% to 184%), the median epic near 104%, boots at 100%, starter items near 160% (they are
  deliberately strong for their price and cannot be stacked).

So read an efficiency **against the item's class**, with the class median as par: a legendary at 115% is below
average for a legendary, an epic at 115% is a good component. Comparing a starter with a legendary by percentage says
nothing.

Three more things to keep in mind:

- **Items that are not bought are not ranked.** Tier-3 boots and the upgrades of the support quest item are free
  upgrades, and seven items only exist as transformations of another item (Muramana, Seraph's Embrace, Fimbulwinter,
  Diadem of Songs, Shattered Armguard, Runic Compass, Bounty of Worlds). Their listed cost is the price of the item
  they came from, so their percentage (often 150 to 800%) is not a purchase decision. They carry a note and are
  flagged `rankable: false`. An item that costs nothing (trinkets) has no efficiency at all.
- **Team effects count for every champion they reach.** A heal, shield or aura for the holder and two allies is worth
  about three times what it is worth to one champion. That is why support items sit at the top of the legendary
  range.
- **The generic row is for the item's typical buyers.** With no champion selected, a passive is valued on the
  champions who would realistically buy the item (section 8, "Reference users"). Pick a champion to see what it is
  worth to them: often very different.
- **With a champion selected, 1.0 is the typical buyer of each stat, not the best one.** A champion who uses a stat
  better than its median buyer reads above the generic number (Jinx: attack damage × 1.38), one who uses it worse
  below. For the reference users of the 107 purchasable legendaries, the champion number is 1.06 × the generic
  number at the median (0.78 to 1.21 for the middle 80%); enchanter items are the exception at about 0.75, because
  heal and shield power and mana regeneration are worth less in the fight model than their wiki prices (section 7).
- **A champion's number also depends on the playstyle setting** (section 7a): by default a marksman's survivability
  stats and a tank's damage stats on off-role items are discounted. Set it to neutral to see the numbers without.

## 2. Layer 1: stat prices (`data/model/stat-values.json`)

Prices are re-derived from current item costs by `packages/pipeline/src/derive-stat-values.ts` and checked against
the wiki's constants (a drift above 0.05 g fails the pipeline).

| Stat | Gold per point | From |
|---|---|---|
| Attack damage | 35 | Long Sword 350 ÷ 10 |
| Ability power | 20 | Amplifying Tome 400 ÷ 20 |
| Ability haste | 50 | Glowing Mote 250 ÷ 5 |
| Attack speed (per 1%) | 25 | Dagger 250 ÷ 10 |
| Critical strike chance (per 1%) | 40 | Cloak of Agility 600 ÷ 15 |
| Health | 2.666667 | Ruby Crystal 400 ÷ 150 |
| Armor / magic resist | 20 / 20 | Cloth Armor 300 ÷ 15, Null-Magic Mantle 400 ÷ 20 |
| Mana | 1 | Sapphire Crystal 300 ÷ 300 |
| Base mana regen / base health regen (per 1%) | 4 / 3 | Faerie Charm, Rejuvenation Bead |
| Move speed, flat / per 1% | 12 / 65.105 | Boots; mean residual of Aether Wisp, Rectrix, Winged Moonplate, Zeal |
| Lethality | 30 | Serrated Dirk (1000 − 20 × 35) ÷ 10 |
| Armor penetration (per 1%) | 41.666667 | Last Whisper (1450 − 20 × 35) ÷ 18 |
| Magic penetration, flat / per 1% | 46.666667 / 46.15 | Sorcerer's Shoes; Blighting Jewel (exact 46.1538) |
| Life steal / omnivamp (per 1%) | 53.55 / 56 | Vampiric Scepter (exact 53.5714); Gluttonous Greaves at full stacks |
| Heal and shield power (per 1%) | 50 | Forbidden Idol (600 − 50 × 4) ÷ 8 |
| Tenacity (per 1%) | 10.333334 | Mercury's Treads residual |
| Health regen (per 1 health per second) | 180 | the wiki's historical 36 g per health per 5 s |
| On-hit damage | 21.666666 | Recurve Bow (700 − 15 × 25) ÷ 15 (prices on-hit damage that passives grant) |
| Critical strike damage | **0** | the wiki's deliberate placeholder |

Where the wiki hand-rounds (53.55, 46.15, 65.105) we use the wiki's constant so totals match its table, and store the
exact value next to it.

**Stats the wiki does not price** never enter the stats-only number. The model values them on a separate line:

| Stat | How | Grade |
|---|---|---|
| Critical strike damage | model price = what one more point gives its median user, in gold (section 7): about 21 g per 1% at mid game, so Infinity Edge's 30% is 629 g in the generic row; with a champion selected it is that price × the champion's fit | B |
| Gold per 10 seconds | the gold it pays: 6 per minute × minutes held | A |
| Slow resist | market comparable: Boots of Swiftness (1000 − 55 × 12) ÷ 25 = 13.6 g per 1% | C |
| Ultimate haste, basic ability haste, physical vamp (only passives grant them) | model price, section 7 | per effect |
| Summoner spell haste | 15 g per point, an estimate | C |

Test: the stats-only value matches the wiki table within 1 gold for all 210 Summoner's Rift items that have a wiki
row. One documented exception in efficiency: Redemption costs 2300 g in the game data; the wiki says 2250.

## 3. The fight every number is evaluated in (`Scenario`)

Passives and champion fit need a fight. A scenario fixes:

- the holder's **level** (6, 11, 16 or 18; ability ranks follow from it),
- a **target**: max health, armor, magic resist, and its average health during the fight (50%),
- **fight length** (10 s of sustained combat) and **time between fights** (90 s, which decides how often long
  cooldowns are available),
- how many enemies an area effect hits (1.5) and how many allies an aura reaches (2),
- the damage mix the holder takes (50% physical, 45% magic, 5% true),
- how long an item is held (15 minutes, for stacking and gold income),
- `baselineGold`: the gold a champion has in combat stats at that stage (1850 / 6350 / 12150 / 15050).

There are twelve presets: four stages × squishy / bruiser / tank target. The stages are early (level 6: a starter
item, a basic item, an epic item and Boots), mid (level 11: two legendaries and boots), late (level 16: four
legendaries and boots) and **full** (level 18: five legendaries and boots, a finished six-item build; added in fix
round 3 so that a finished build has a reference of its own size, section 9). How the target numbers and budgets
were derived from champion base stats and item costs is in [`scenarios.md`](scenarios.md). Every field is a plain
number the UI can expose.

## 4. What a champion does in that fight (`rotation.ts`)

For a champion with a given stat sheet the model computes two numbers.

### 4.1 Offense O: damage dealt in one fight

`O = damage to enemies after mitigation + w × healing and shielding given to allies (+ the utility of the ultimate)`.

`w`, the **ally-heal weight**, is what one point of health given to an ally counts for, in points of damage. It is
set so that such a point is worth exactly the price of a point of health: `w = health price ÷ gold per point of
damage` (section 6). At the default preset w = 0.50; it runs from 0.38 (late game against a tank, where a point of
damage is worth most) to 0.74 (late game against a squishy target). (Until fix round 2 a healed point counted as
one point of damage. Damage is cut by the target's resistances and healing is not, so healers looked better the
tankier the target: Soraka's "offense" was 4862 against the late-game tank next to a roster median of 2254.)

**Stats at a level.** `stat = base + growth × (L − 1) × (0.7025 + 0.0175 × (L − 1))`. Attack speed is
`base + ratio × (level growth % + bonus %) ÷ 100`, capped at 2.5. Crit chance is capped at 100%; a crit deals
200% (+ bonus crit damage).

**Basic attacks.** `attacks = attack speed × (autoUptime × fight length − 0.5 s for every cast beyond the free casting time)`. `autoUptime` is the share of the fight the
champion spends attacking (from the kit data: 0.85 for marksmen down to 0.25 for mages). Each attack deals
`AD × (1 + crit chance × (crit multiplier − 1))` physical damage plus any flat on-hit damage.

**Ability casts.** Ranks: one point in each basic ability, R at 6 / 11 / 16, then the basic abilities are maxed in
the order a player would choose: of the six possible orders, the one that gives the largest `O × E` for the
champion's standard loadout in the preset (`bestSkillOrder`; ties go to "largest growth of base damage per second
of cooldown", which was the only rule before and levelled ratio-only abilities such as Jinx's Q last. 62 of the 173
champions changed order.) An ability the kit gives no effect at all (a passive that sits in an ability slot, a form
swap) is never cast and gains nothing from haste; the exception is an ultimate whose value is its utility. For a
basic ability

```
cooldown     = base cooldown × 100 ÷ (100 + ability haste + basic ability haste)
casts wanted = 1 + 1 ÷ (e^(interval ÷ fight length) − 1),      interval = max(cooldown, 1 s)
```

That is the expected number of casts of something used at the start of the fight and again whenever it comes off
cooldown, when the fight lasts *about* ten seconds (lengths spread exponentially around the fight length). For
short cooldowns it is close to `fight length ÷ cooldown + 0.5`; for long ones it tends to 1, because the second cast
rarely comes. A 5 s cooldown gives 2.54 casts, a 1 s cooldown 10.5, a 20 s cooldown 1.16. The count is continuous,
so a little haste always moves the result a little. (An earlier version used `1 + fight length ÷ cooldown`, which
counted a cast that lands exactly as the fight ends: half a cast too many per ability.)

Abilities with charges start with their charges and gain `1 ÷ (e^(recharge ÷ fight length) − 1)` more; a toggle is
switched on for 70% of the fight (and pays its per-second cost for that time); an ability whose cooldown starts when
its effect ends adds the effect's duration to the interval. A damage-over-time part cannot run longer than the fight:
casts beyond that only deliver the instant parts of the ability.

**Abilities that empower the next attack(s)** (`attackModifier` in the kit data: Cho'Gath's E, Camille's Q, Jax's
W; 46 abilities) are delivered by basic attacks, so they cannot be used more often than attacks are landed: uses ≤
attacks ÷ attacks per use. Several such abilities share the attacks, the one worth most per attack first. They take
no casting time of their own and add no attacks.

**Which casts are actually made.** A champion cannot do everything it wants: casting takes time and mana. The model
lets the champion choose, cast by cast, what gives the most:

```
maximise   Σ value × casts  −  (value of the attacks given up)
subject to casts ≤ casts wanted                              (per ability)
           time:  casts ≤ free cast slots + casts taken out of attack time
           mana:  Σ mana cost × casts ≤ mana available
```

- **Value of a cast** = the damage it deals after mitigation + healing and shielding for allies × w + the champion's own
  healing and shielding at 0.4 damage per point of effective health (the gold ratio of the two, section 11) + what
  the damage heals through vamp at the same rate. An ability with no modelled output (a wall, a dash) has value zero:
  it is cast when time and mana are free and is the first thing dropped when they are not.
- **Time.** Time not spent attacking is free casting time: `(1 − autoUptime) × fight length ÷ 0.5 s` cast slots. A
  champion may cast more than that, but every further cast takes 0.5 s away from attacking, so it only happens when
  the cast is worth more than half a second of attacks. This is why a marksman who attacks 85% of the time uses the
  two or three best spells and gets little from ability haste, while a mage casts everything.
- **Mana.** For champions that use mana, see the next paragraph. Champions without a resource have no such
  constraint. **Energy** users (Akali, Zed, Lee Sin, Shen, Kennen, Ambessa) are limited by the pool in their kit
  data (`resourcePool`: maximum and income per second in a fight, including the kit's own refunds) in exactly the
  same way; at the default preset the pool binds for Akali (400 of the 636 energy her rotation wants) and barely
  for Zed. Mana stats do nothing for them and there is no out-of-fight floor.

This is a small linear programme and it is solved exactly (`allocateCasts`). The point of doing it properly is one
property: **a shorter cooldown can never make a champion worse.** A shorter cooldown only raises "casts wanted",
which only enlarges the set of things the champion may do; the champion simply does not cast more of something that
is not worth it. (The earlier model scaled all casts down together when time or mana ran short. Cooldown reduction
then *lowered* the output of 209 champion and preset combinations, because it shifted casts and mana towards cheap
or useless spells: Karthus cast more Walls of Pain.)

**Mana.** A fight does not always start on a full bar. The previous fight (or the wave before it) left the champion
with 20%, 40%, 60% or 80% of the mana pool, each equally likely; then mana regenerates for the time between
fights, up to a full pool, and for the ten seconds of the fight itself. In each of the four states the champion
keeps the casts that give the most output per mana, and the result is the average of the four.

So inside the fight mana has value exactly for champions whose rotation costs more than they have in some of those
states, and the first thing they lose is the least efficient spell, not a share of everything. At the default preset
19 of the 145 mana users gain anything from more mana in a ten-second fight, and nine of them enough to rise above
the floor described next (Cassiopeia 1.50, Ryze 1.46, Karthus 1.23, Kassadin 1.00, Xerath 0.72, Anivia 0.69,
Lissandra 0.69, Kog'Maw 0.64, Annie 0.63). Mana is priced through what it adds (section 7): the fit is the gold
value of the casts one more point of mana pays for, divided by the wiki price of a point of mana. No champion's
mana fit reaches the 2.5 clamp at the early and mid presets; late in the game Kassadin's does (see section 12).

**Mana outside the fight (an assumption).** One fight is not what mana is mostly spent on: waves, poke and trades
between fights are, and the fight model cannot see them. Leaving that at zero would say mana is worthless to three
quarters of the champions who use it. So for every champion that uses mana, the fit of mana and of mana
regeneration is

```
fit = max(fit from the fight model, 0.5)          (MANA_OUT_OF_FIGHT_FLOOR; champions without mana: exactly 0)
```

The 0.5 is a stated floor, not a result, and wherever it decides a number the tool says so (the stat line's note,
the reason on the champion page, the step of a passive that grants mana). Where it comes from: the median mana
user's most efficient basic ability deals 3.2 / 5.0 / 6.3 damage per mana (early / mid / late), while a point of
maximum mana gives the stat's best in-fight users 0.20 / 0.30 / 0.44 damage per fight. If the pool is spent on such
casts once every four to six fight intervals and damage dealt outside fights is worth 15% of damage dealt in them, a
point of mana is worth 0.36 to 0.63 of what it is worth to those best users. (Since fix round 2 the mana fit is
the gold value of what a point adds ÷ its wiki price of 1 g, and the best in-fight users, Cassiopeia and Ryze, are
at about 1.5; the floor of 0.5 is therefore a third of the best users' value, the cautious end of that range.) And 84% of the mana
users would spend more than they regenerate if they cast their basic abilities at a quarter of the cooldown rate
between fights, so the floor is applied to all of them rather than to a few. With it, 136 of 145 mana users sit at
exactly 0.5 for mana at the default preset and nine above it; the model's own answer stays visible as the unclamped
value.

**Health costs** (fix round 3). Some abilities are paid for with the caster's own health: Soraka's Astral Infusion
(10% of maximum health), Vladimir's Sanguine Pool and Tides of Blood, Dr. Mundo's, Zac's and Briar's abilities, Olaf's
Reckless Swing. The kit data carries the cost per cast (`healthCost`: a flat amount, a share of maximum health, a
share of *current* health, which is counted as half the pool: the same half-health convention as the target's). The
model does three things with it:

- a cast is worth that much less when the champion chooses its casts, at the rate own healing is counted at (0.4
  damage per point of effective health): a cast that costs more health than it gives is not made;
- the health spent is missing from the champion's effective health E;
- the health spent on costs in one fight is at most **a quarter of the pool** (`HEALTH_COST_POOL_SHARE`: half of the
  health the champion has on average during the fight; the other half is what enemies take), shared between the
  abilities by what a cast gives per point of health.

The limit is what binds for Soraka: Astral Infusion has a two-second cooldown at rank 5 and the model used to let
her cast it 7.7 times in ten seconds, each for a mana cost only. Now it is 4.2 times late in the game, ability haste
no longer multiplies her healing (fit 1.94 → 1.05), and her builds read like other enchanters' (206-223% → 148-154%;
the other ten: 85 to 157%). Where the game reduces or refunds a cost the kit carries an average with the assumption
written next to it (Soraka: 40% of casts under Starcall's Rejuvenation; Dr. Mundo's Bonesaw: refunded on a hit).

**The ultimate.**

```
cooldown_R   = base × 100 ÷ (100 + ability haste + ultimate haste)
availability = time between fights ÷ (time between fights + cooldown_R)
casts wanted = availability × (1 + 1 ÷ (e^(cooldown_R ÷ fight length) − 1))
```

Fights do not come on a schedule. They arrive at random, on average every 90 s, and the ultimate is used in the
first fight in which it is ready. One use therefore takes `cooldown + the wait for the next fight` seconds, and the
long-run share of fights that have the ultimate is `90 ÷ (90 + cooldown)`: 33% for a 180 s ultimate, 50% for 90 s,
60% for 60 s, 98% for a 2 s one. It is smooth and rises with haste at every cooldown, so ultimate haste and
ultimate cooldown refunds are worth something to every champion with a real ultimate cooldown, most to those with
long cooldowns and a large share of their output in the ultimate. (The earlier rule, `min(1, 90 ÷ cooldown)`, said an
80 s ultimate is up for every fight: ultimate haste on Experimental Hexplate was worth 1 g and Axiom Arc's refund
2 g.) A toggle is never waiting on its cooldown at all (availability 1), so ultimate haste does nothing for it. That
is the difference between Karthus (fit 0.98) and Anivia (0). Several casts of a short-cooldown ultimate inside one
fight are counted by the cast formula, as for any ability. The ultimate competes for casting time and mana like
every other ability (it used to be subtracted from the cast budget first, which left Corki, Teemo and Kog'Maw with
no basic abilities at all).

**Ultimates whose value is not a number.** Destiny, Unstoppable Force, Cosmic Radiance: for 86 champions the kit
data carries a `utilityShare` on the ultimate (0.1 minor, 0.2 significant, 0.3 defining; a judgment value with a
one-line reason per champion, shown on the champion page). The model treats it as output:

```
utility = utilityShare ÷ (1 − utilityShare) × (the champion's output at its standard loadout without it) × availability
```

If the ultimate were ready for every fight the utility would be exactly `utilityShare` of the champion's output;
with Destiny ready in 43% of fights it is 43% of that. It moves with availability, so ultimate haste is worth as
much to Twisted Fate (fit 1.09) as to a damage ultimate on the same cooldown; it does not move with other stats (Malphite's knock-up is not worth more because he bought ability power),
which is why it is measured against the standard loadout and not against the stat sheet at hand.

**Damage per cast.** Each ability is a list of parts: `base[rank] + Σ ratio × stat`, per second × duration where
the part is a damage-over-time, × the share that realistically lands. Area abilities reach
`min(enemies hit, max targets)` enemies; an ability flagged as hitting the whole enemy team (global with five
targets, like Requiem) reaches `min(5, 2 × enemies hit)`. **The enemy aimed at counts in full, every further enemy
at one half** (`SECONDARY_TARGET_WEIGHT` = 0.5): with the default 1.5 enemies in an area an area ability counts
× 1.25, not × 1.5. Splash damage is real but is not worth what damage on the chosen target is; counted in full, an
area mage outranked a single-target mage by the factor alone. (This weight applies to champion abilities. Area
effects of *items* still count every enemy in full: see section 12.)

**Mitigation**, in the game's order (wiki "Armor penetration"): flat reduction, percent reduction, percent
penetration, flat penetration (lethality). Penetration cannot push a resistance below zero; flat reduction can.
`damage multiplier = 100 ÷ (100 + resistance)`.

### 4.2 Defense E: effective health in one fight

```
intake = physical share × 100 ÷ (100 + armor) + magic share × 100 ÷ (100 + MR) + true share
E = (health + self heals and shields from the kit + health regen × fight length
     + life steal × attack damage dealt + omnivamp × all damage dealt + physical vamp × physical damage dealt) ÷ intake
```

E is the raw damage enemies must deal to kill the champion over the fight.

## 5. Standard loadouts (`loadout.ts`)

A champion's standard loadout is its base stats plus `baselineGold` spent on a stat template. The template is
chosen by the **build style** in the champion's kit data (`buildStyle`, set per champion by the kit review with the
evidence in `packages/kits/build-style-evidence.json`): what the champion actually builds, which is not always what
its class suggests. Tryndamere, Yasuo, Yone and Master Yi are crit builders, not fighters with no crit; Kayle and
Kai'Sa build on-hit; Akali is an ability power champion whatever the count of her ratios says.

| Build style (champions) | Template (percent of `baselineGold`, converted to stats at the wiki prices) |
|---|---|
| crit (31) | AD 45, crit 25, attack speed 20, armor pen 5, life steal 5 |
| on-hit (5) | physical: AD 33, attack speed 40, health 10, MR 7, life steal 5, armor pen 5 · magic: AP 50, attack speed 25, haste 10, magic pen 10, health 5 |
| lethality (8) | AD 60, lethality 18, haste 15, health 7 |
| bruiser (34) | AD 38, health 32, haste 10, attack speed 6, armor 8, MR 6 |
| AP bruiser (8) | AP 40, health 32, haste 14, armor 8, MR 6 |
| mage (49) | AP 55, haste 15, health 10, magic pen 15, mana 5 (physical: AD 55, haste 15, lethality 15, health 10, mana 5) |
| tank (27) | health 35, armor 25, MR 20, haste 15, and 5 of AD or AP |
| enchanter (11) | AP 30, heal and shield power 22, haste 18, mana regen 15, health 12, mana 3 |

The shares are rounded from the gold composition of the matching legendary item pools (measured from
`items.json`: the crit / attack-speed AD items are 54% AD, 22% crit, 12% attack speed, 7% armor penetration; pure-AP
items are 53% AP, 19% haste, 12% health, 6% magic penetration, 4% mana; tank items are 35% health, 26% armor, 20% MR,
15% haste), with boots stats folded in. Where a style exists in both damage types the champion's adaptive damage
type decides. A kit without a build style falls back to the template of its class (marksman, mage, assassin,
fighter, tank, enchanter) with the damage type read from its ratios, which is what every champion used before.

The loadout matters in three places: it is the sheet a champion's stat fits are read on (the champion page), it is
the filler next to an item or a small build (section 9), and it decides who the buyers of a stat are (section 6).

## 6. From outcomes to gold: attribution, references, exchange rates (`engine.ts`)

**Gains are measured against the roster, not against the champion's own output.** Ō and Ē are the roster medians of
O and E at the standard loadouts ("a typical champion at this level"), and every gain is a percentage of them. A
point of damage is therefore worth the same gold whoever deals it; armor gives more effective health to the
champion with more health, AP more damage to the champion with more ratios and more casts. (Dividing by the
champion's own output makes every stat look best on whoever has the least of it. The switch is one constant,
`NORMALISATION`.)

**Two ways to ask what a stat gives.**

- The **marginal gain** `m_c(s)`: add the amount the cheapest basic item sells (10 AD, 20 AP, 150 health, …) to the
  sheet and see how far O and E move, per point. This is what one more Long Sword does.
- The **attributed gain** `a_c(s)`: what the sheet owes to *all* of the stat it holds. Remove all of it and see what
  is lost, per point (a secant). Stats that multiply each other (AD, attack speed and crit; health and resistances)
  would each claim the whole shared gain this way, so the claims of all stats on the sheet are scaled by one factor
  per channel, the **synergy share** `k ≤ 1`, until together they claim exactly what the sheet's stats give together
  over the bare champion. At the standard loadouts `k` for offense is 0.86 at the median (0.74 to 0.96 for the
  middle 80%; Jinx 0.72, Darius 0.92).

**One rule for crediting stats (fix round 2, D1).** Wherever a stat is credited to a champion — on the champion
page, on an item page, in a build — it is the attributed gain on the sheet in question. And the reference it is
compared with is the *same* attributed gain on the reference champions' own standard loadouts. (Before, a build's
stats were attributed gains but the reference was a marginal gain: for three stats that multiply, that alone is a
factor of about 0.6, and a marksman's core build showed attack damage at × 0.63.)

**Users of a stat = its buyers (D2).** A champion is a user of a stat when its standard loadout contains the stat
and its gain is at least 20% of the 90th percentile of all champions' gains (so a template entry the champion
barely uses does not count). 89 champions are users of attack damage, 83 of ability power, 142 of health, 31 of crit
chance, 8 of lethality. For a stat that fewer than five templates contain (ultimate haste, on-hit damage) the
threshold alone decides. *(Decision D2 defined users by the threshold alone. With that definition the median is
taken over many champions who would never buy the stat — every champion with an attack is a "user" of attack
damage — the reference drops, and a champion's own standard loadout reads 1.2 to 1.6 instead of about 1. Buyers
are the population "the typical buyer" refers to.)*

**The reference: fit 1 is the typical buyer.** `ref(s)` = the **median** over the stat's users of the attributed
gain in gold per point, both channels together (`a_O × GPO + a_E × GPE`). Half of a stat's buyers read above 1 and
half below. (Until fix round 2 the reference was the mean of the best quarter of users, so choosing a champion
lowered nearly every number.) At the default preset the references are 32.0 g per point of attack damage (wiki
price 35), 16.8 g per ability power (20), 2.51 g per health (2.67), 15.1 g per armor (20), 34.4 g per ability haste
(50). They are below the wiki prices because of the synergy share: the sum of what a typical champion's stats are
credited with is what they give *together*, which is less than the sum of what each would give alone.

**Exchange rates (D4).** For a wiki-priced stat, `rate(s) = price(s) ÷ median marginal gain of its users` is what
its typical buyer pays for 1% of typical offense (or effective health) at the margin. A damage passive competes
with attack damage and ability power, a shield or heal with health, so the two rates are anchored there:

- **GPO** (gold per 1% of typical offense) = the price of 1% for a basket that spends the same gold on attack
  damage and ability power: `2 ÷ (1 ÷ rate(AD) + 1 ÷ rate(AP))`.
- **GPE** (gold per 1% of typical effective health) = `rate(health)`.

| Preset | rate(AD) | rate(AP) | GPO | GPO ÷ AD | GPO ÷ AP | GPE = rate(health) | gold per point of damage |
|---|---|---|---|---|---|---|---|
| early vs squishy | 45.5 | 57.7 | 50.9 | 1.12 | 0.88 | 30.1 | 5.47 |
| early vs bruiser | 47.0 | 57.0 | 51.5 | 1.10 | 0.90 | 30.1 | 5.94 |
| early vs tank | 47.6 | 56.9 | 51.8 | 1.09 | 0.91 | 30.0 | 6.52 |
| mid vs squishy | 81.7 | 98.0 | 89.1 | 1.09 | 0.91 | 47.2 | 4.47 |
| mid vs bruiser (default) | 83.7 | 100.0 | 91.1 | 1.09 | 0.91 | 47.2 | 5.31 |
| mid vs tank | 84.6 | 99.7 | 91.5 | 1.08 | 0.92 | 47.2 | 6.74 |
| late vs squishy | 107.9 | 142.9 | 123.0 | 1.14 | 0.86 | 68.3 | 3.59 |
| late vs bruiser | 115.6 | 144.8 | 128.6 | 1.11 | 0.89 | 68.3 | 4.76 |
| late vs tank | 121.1 | 144.5 | 131.8 | 1.09 | 0.91 | 67.1 | 7.01 |
| full vs squishy | 125.9 | 159.9 | 140.9 | 1.12 | 0.88 | 78.8 | 3.31 |
| full vs bruiser | 132.9 | 164.2 | 146.9 | 1.11 | 0.89 | 78.7 | 4.60 |
| full vs tank | 145.5 | 167.8 | 155.9 | 1.07 | 0.93 | 75.8 | 7.30 |

**What the rates mean for a passive.** A passive that adds as much damage as 350 g of attack damage adds for a
typical attack damage buyer is worth 350 × GPO ÷ rate(AD) = 380 g at the default preset, and one that matches 350 g
of ability power 320 g: within 9% of the stat it competes with, and within 14% at every preset. A shield or heal on
the holder is priced at exactly the health rate. (Before fix round 2 GPO was the median of nine stats and GPE the
magic resist rate: at the early presets a damage passive was priced 1.6 to 1.7 times the attack damage or ability
power that adds the same damage, and a shield 1.95 times the same health.) The other stats of the old basket are
still printed by `cli.ts rates`: at the default preset attack speed 83, crit 70, haste 128, lethality 49, armor
penetration 72, magic penetration 67 / 99; armor 64 and magic resist 51 on the defensive side. A passive is
therefore cheap next to ability haste and dear next to lethality; that spread is in the wiki's prices, not in the
model.

Gold per point of damage is `GPO × 100 ÷ Ō`; the ally-heal weight of section 4.1 is `health price ÷` that number,
which makes a point of health given to an ally by a kit worth the health price exactly (2.67 g) at every preset.

## 7. Stat value for a champion

No champion selected: `gold = wiki price × amount`, for the stat block and for every stat a passive grants its
holder alike (fix round 2: granted stats used to be priced at the reference users' fit, which made Sterak's base
attack damage 1113 g instead of 1726 g and Dark Seal's stacks 446 g instead of 240 g). The amount of a granted stat
can carry an assumption (uptime, average stacks: grade B); its price does not.

Champion selected:

```
fit_c(s)  = [ a_c(s)_O × GPO + a_c(s)_E × GPE ] ÷ ref(s)          clamped to [0, 2.5]
gold_c(s) = price(s) × amount × fit_c(s)                           (× the playstyle weights, section 7a)
```

- One number for both channels: armor on a champion with armor ratios, ability power on a champion who shields
  itself, life steal. The reason on the champion page and the note on the stat line say how much comes through
  damage and how much through survivability.
- `a_c(s)` is taken on the sheet the stat is on: the champion's standard loadout on the champion page, the build's
  sheet for an item or a build (section 9). So crit chance past 100% is worth nothing, penetration against a
  low-resistance target and haste on a cast-time-limited champion flatten.
- Utility stats (move speed, tenacity, slow resist, health regen, gold income, summoner haste) have fit 1.
- The unclamped fit is shown on the champion page with the reason in words.

**Three stats are priced through what they add**, not against a median user: `fit = marginal gain in gold ÷ wiki
price`.

- **Heal and shield power** (D5: one price for healing). One percent of it adds 1% to what the champion's kit heals
  and shields; on allies that health is worth the health price, on the champion itself it is effective health at
  GPE. For Soraka at the default preset 1% adds 17.8 health for allies per fight (47 g) and 7.5 g of her own
  survival: 55 g against the wiki price of 50 g, fit 1.10. For the median enchanter it is 0.37 (0.25 to 0.47; 0.5 to
  0.7 late in the game): **the wiki price of heal and shield power is two to three times what it adds in a
  ten-second fight at the health price.** That is why enchanter items read lower for a typical enchanter than their
  generic row, where the stat block is at the wiki price by definition. Spirit Visage is **not** heal and shield
  power; see `healingReceived` in section 8.
- **Mana and mana regeneration**: the gold value of the casts one more point pays for (section 4.1), with the floor
  of 0.5 for champions that use mana. Their value in one fight is zero for most users and large for a few, so "the
  median user" of the fight model would be the floor anyway.

**Stats without a wiki price** are priced by the model at what one more point gives their median user, in gold. At
mid game vs bruiser that is about 5.5 g per ultimate haste, 29 g per basic ability haste, 21 g per 1% crit damage,
37 g per 1% physical vamp. These prices depend on the scenario. (Ultimate haste at 5.5 g next to ability haste at
50 g is what one would expect: it speeds up one ability of four, typically a fifth of a champion's output, and only
through how often that ability is ready.) In the generic row Infinity Edge's 30% crit damage is therefore 629 g;
for Jinx, late in the game with a full crit build, it is 2800 g.

What comes out, on the real kit data (mid game vs bruiser): Jinx AD 1.38, attack speed 1.08, crit 1.25, AP 0.01,
health 0.44, armor 0.32, ultimate haste 0.53, mana 0.5 (the floor); Karthus AP 1.01, magic pen 1.19, mana 1.23,
attack speed 0.11, ability haste 0.15 (his Lay Waste is already at the one-second casting floor and he is short of
mana), ultimate haste 0.98; Anivia AP 1.33, ability haste 1.18, ultimate haste 0, mana 0.69; Zed AD 1.11, lethality
1.35, haste 1.35, ultimate haste 0.85, AP 0, mana 0; Darius AD 1.17, health 1.04, armor 0.94; Ornn health 1.11,
armor 1.04, AD 0.50; Malphite health 1.10, armor 1.28, AP 0.94, ultimate haste 1.04; Riven AD 1.12, mana 0; Soraka
heal and shield power 1.10, haste 1.48, AP 1.07, ultimate haste 0.82; Twisted Fate ultimate haste 1.09 (most of it
from Destiny's utility).

### 7a. Playstyle (fix round 2, D3)

Gold is the same for a point of damage and a point of effective health whoever holds it; but a marksman who buys a
tank item has not bought something a marksman is played for. The **playstyle** setting says how much of the
champion's job is output (damage, or healing and shielding for an enchanter) as opposed to staying alive:

| Build style or class | Offense share σ |
|---|---|
| crit, lethality · marksman, assassin | 0.85 |
| on-hit, mage · mage | 0.80 |
| enchanter · enchanter | 0.75 |
| AP bruiser | 0.60 |
| bruiser · fighter | 0.55 |
| tank · tank | 0.30 |

**The default is the larger of the two: what the champion's class says and what its build style says** (fix round
3). The build style is the stat template a champion buys; the class is what it is played for; they are different
things. Ezreal buys an AD caster's stats with some health (style bruiser, 0.55) and is still a marksman (0.85): with
the style alone Infinity Edge's damage counted at 70% for him. If either says "this champion is there for its
output", the output counts in full. 36 champions have a class and a style that disagree; the default is 0.85 for
Akali, Ekko, Elise, Evelynn, Fizz, Kassadin, Katarina, LeBlanc, Locke, Nidalee, Teemo (mage-style assassins and
marksmen), Ezreal, Kayle, Kog'Maw, Varus, and the crit fighters Gangplank, Master Yi, Nilah, Tryndamere, Yasuo and
Yone; 0.8 for Bel'Veth, Viego and Seraphine; 0.75 for Taric; 0.6 for Diana, Galio, Gragas, Gwen, Lillia,
Mordekaiser, Rumble and Singed; 0.55 for Nasus, Udyr and Volibear (fighters who build tank). Taric is the one a
player may question: a tank-building enchanter at 0.75 has the survivability of tank items counted at about half
(Sunfire Aegis 47%, Locket of the Iron Solari 53%). And the rule cuts both ways for Ezreal: Infinity Edge's damage
now counts in full, the health on his own Trinity Force at a third. These
are judgment values; the UI shows the setting as a slider with the default marked.

Every item has a reference playstyle `σ_ref`: the mean σ of its reference users (section 8). For a champion with
playstyle σ, everything the item gives through damage is multiplied by `wO`, everything it gives through
survivability by `wE`:

```
wO = min(1, σ ÷ σ_ref)            wE = min(1, (1 − σ) ÷ (1 − σ_ref))
```

An item bought by champions like this one is unchanged. Sunfire Aegis (its reference users are tanks and bruisers:
σ_ref 0.45) on Jinx (0.85) keeps the little damage it gives her and counts its survivability at 0.15 ÷ 0.55 = 27%;
Infinity Edge (σ_ref 0.77) on Ornn (0.3) counts its damage at 0.3 ÷ 0.77 = 39%. The weights are per item, so they
also act inside a role: Ornn counts the damage of Sunfire Aegis at 0.3 ÷ 0.45 = 66% (its survivability in full),
because the item's buyers include bruisers who care more about damage than he does. **The weights only ever
discount.** (The decision wrote them without the cap. Uncapped, a bruiser item's damage would be worth 0.85 ÷ 0.55 =
1.5 times as much on a marksman as on the item's own buyers, which lifts bruiser items on a carry for no reason a
player would accept. Capped, damage is worth the same gold on any item; what changes is how much the channel the
champion cares less about counts.) Stats, effects, heals and shields for allies (output) all carry the weight of
their channel; utility estimates and gold income carry none.

`offenseShare: 'neutral'` switches the weights off and gives the role-agnostic numbers; so does setting the slider
to an item's own `σ_ref` for that item. With no champion selected there is no playstyle. `ItemValuation.role`
reports the four numbers for every item.

## 8. Effect values (`effects.ts`)

Each passive is encoded by hand as one or more typed effects (`packages/models`). An effect is evaluated on the
sheet the item is valued on (section 9: the champion, the item or build, the stats its passives grant, and standard
filler up to the preset's gold) and yields a change in offense ΔO, a change in effective health ΔE, granted stats,
or an estimate:

```
gold_c(effect) = ΔO ÷ Ō × 100 × GPO × wO  +  ΔE ÷ Ē × 100 × GPE × wE  +  granted stats at their champion price
               + health for allies × health price × wO  +  utility estimate
```

(`wO`, `wE`: the playstyle weights of section 7a; 1 with the neutral setting and in the generic row.) **No effect
has a negative value** unless its model declares it a cost: an amount that turns negative in a scenario the model
was not written for (Giant Slayer under a level override that makes the target's bonus health negative) is worth
nothing, not less.

**How often it triggers** (per fight; T = fight length, I = time between fights):

| Trigger | Count |
|---|---|
| on hit (every N) | attacks (+ ability casts that apply on-hit) ÷ N |
| on ability hit | damaging ability hits (a damage-over-time ability counts once per second; with `perCast`, once per cast), × enemies hit when it applies per target, limited by its cooldown |
| spellblade | attacks that follow an ability cast: `attacks × casts ÷ (attacks + casts)`, limited by the cooldown |
| energized | 1 (charged at the start) + T × stacks per second ÷ 100, where stacks per second = attacks per second × 6 (+ item bonus) + move speed × 50% ÷ 24; at most one per attack |
| on ultimate | ultimate casts in the fights where it is ready (availability included); one per fight for a toggle; damaging or not, unless the effect needs the ultimate's damage; limited by the effect's own cooldown |
| on immobilise | an estimate by archetype (tank 2, mage / enchanter 1.5, fighter 1, assassin / marksman 0.5) |
| on taking damage | 1.5 hits per second, limited by its cooldown |
| lifeline | `p × I ÷ (I + p × cooldown)`, p = the share of fights in which the holder drops low (see the conventions below) |
| item cooldown | `I ÷ (I + cooldown) × (1 + 1 ÷ (e^(cooldown ÷ T) − 1))`: ready, and then used like an ability on that cooldown |
| per second | T × uptime |
| once per fight | 1 (or a stated number of times) |

**Availability of anything on a cooldown** follows the same renewal rule as the ultimate: fights arrive at random,
on average every `I` = 90 s, the effect is used in the first fight in which it is ready, so it is ready in
`I ÷ (I + cooldown)` of the fights. A 90 s item active is there for half of the fights, a 120 s one for 43%, a 10 s
one for 90%. **Inside the fight an item cooldown is counted exactly like an ability cooldown** (fix round 2): used at
once and again whenever it comes back, `1 + 1 ÷ (e^(cooldown ÷ T) − 1)` times. A 12 s proc (Luden's Echo) fires
1.26 times per fight, a 10 s one 1.42 times, a 6 s one 2.08 times. (The earlier count, `max(1, T ÷ cooldown)`, gave
0.88, 0.90 and 1.56: procs on 4 to 15 s cooldowns were underpriced by 18 to 37% next to abilities.) An emergency effect is only spent in a fight that calls for
it: with probability `p` per fight, one use takes `cooldown + I ÷ p` seconds, which gives `p × I ÷ (I + p ×
cooldown)` uses per fight. Every cooldown limit in the table (item actives, on-ability-hit cooldowns, shields on
taking damage, the spellblade cooldown, an on-ultimate effect's own cooldown) uses this form. Uptimes of actives
that are entered as a share of the fight (Mercurial Scimitar's move speed, Shurelya's, Youmuu's, Experimental
Hexplate's Overdrive, Actualizer's empowered state, Fiendhunter Bolts' barrage, Malignance's shred) carry the same
factor in their default. Grade C utility estimates of actives (stasis,
cleanse, spell shields) are not rescaled: their rationale already discounts them.

The spellblade rule replaces `min(casts, attacks)`. An ability cast empowers the next attack; if casts and attacks
come in no particular order, an attack follows a cast (rather than another attack) with probability
`casts ÷ (casts + attacks)`. A fighter with 6 attacks and 5 casts gets 2.7 procs, not 5. Players weave on purpose
and do better than chance, so this is a floor rather than an average; `min` was a ceiling.

**Per effect type**

| Type | Value |
|---|---|
| `stat` | amount × uptime × average stacks, priced as a stat for this champion (section 7; at the plain price in the generic row). Stacks that build up with hits can use a **ramp** instead of an assumed average (below). `adaptiveForce` becomes ability power, or 0.6 attack damage per point, whichever the champion has more of. With `combatOnly`, move speed is priced at half (conventions below) |
| `statAmp` | percent × (total or bonus stat on the sheet, including the item itself) × uptime, priced as that stat. Rabadon's on its own 130 AP is 39 AP; on a mage's sheet it is 30% of everything |
| `damage` | `ΔO = amount per trigger × triggers × enemies hit × mitigation`. Amount = level curve (melee or ranged) + ratios on the holder's stats + a share of the target's max / current / missing health. `aoe` hits the scenario's enemies in an area (1.5); `secondaryTargetsOnly` hits those enemies minus the one attacked (0.5: Cleave, Runaan's bolts) |
| `damageAmp` | `ΔO = the matching part of the champion's damage × percent × uptime` (all, attacks, abilities, physical, magic, crits only, ultimate only), optionally only inside a target-health window |
| `penetration` | re-run the fight with the extra penetration or shred: `ΔO = (O_with − O_without) × uptime`. A shred shared with allies adds their gain. With a **ramp**, the amount is the full-stack value × the average share of full stacks over the holder's hits (below) |
| `heal`, `shield` | `ΔE = amount × triggers × (1 + heal/shield power) × effective health per health`, priced at GPE, which is the health rate. A shield shorter than 2 s counts proportionally less; an optional "share actually used" covers decaying shields. For allies: the health delivered × the health price |
| `healingGiven` | `ΔO = what the holder's kit heals and shields on allies per fight × percent × uptime × w`: an amplifier of healing given to allies, heals on the holder excluded. Moonstone Renewer (its chain heals 30% of the heal or shield again on another ally). Worth nothing to a champion who heals only itself |
| `damageReduction` | re-run the defense with the incoming damage of that kind lowered by `percent × uptime`: `ΔE = E_with − E_without`; flat reduction: amount × hits taken |
| `healingReceived` | `ΔE = percent × (own ability heals and shields + vamp + regeneration in the fight + a stated amount from allies) × effective health per health`. Spirit Visage. Not heal and shield power: it does nothing for heals given to allies |
| `cooldownRefund` | each trigger removes a share of the cooldown, so `cooldown' = cooldown ÷ (1 + triggers per second × share × cooldown)`; then the rotation is run again. Valued by the rotation's own measure (damage + own healing at 0.4), so it is never negative. For the ultimate, triggers are spread over the time between fights |
| `resource` | mana restored per fight cycle ÷ 50% = the maximum mana that would supply it, priced as mana for this champion (zero without mana). Per-second restores run for the whole time between fights |
| `manaCost` | the rotation is run again with mana costs raised by the percentage for the stated share of the fight: `ΔO = O_with − O_without ≤ 0`. A genuine **cost**: the only effect type whose value is negative (Actualizer). An active is optional and a player presses it when it pays, and the cost model (the mana a fight starts with) is the least certain part of it, so the declared costs of an active are counted at no more than **half** of what the active gives the champion (`ACTIVE_COST_CAP_SHARE`). On Karthus Actualizer's amplifier is worth 906 g and its mana cost −453 g; before the cap was a full 100% the two cancelled to exactly zero on the mana champions the item is built for |
| `gold` | gold per minute × minutes held + flat gold, 1 : 1 |
| `utility` | a stated estimate with a written rationale (stasis, slows, spell shields, vision…); grade C |
| `ignored` | zero, with the reason (minion-only, already in the stat block, quest text) |

A percent reduction with partial uptime lowers the *damage taken* by percent × uptime. (It used to be the effective
health gain of a permanent reduction × uptime, which overstates it: 35% for a fifth of a fight is +7.5% effective
health, not +10.8%.)

**Stacks that build up with hits (`ramp`).** Black Cleaver's shred (5 stacks, one per physical hit) and Terminus's
resistances and penetration (3 stacks, one per two attacks) do not start at an average: the first hit has one
stack. With `n` stack-building hits in the fight and `H` stacks at full, the average share of full stacks over those
hits is `n ÷ (2H)` while `n ≤ H`, and `(n − H ÷ 2) ÷ n` after. A champion with 6 attacks gets 58% of Black Cleaver's
30% shred, one with 15 hits 83%, a mage with one physical hit 10%. (Before, Black Cleaver was a flat 24% from the
second hit on and Terminus paid Akali 1365 g for magic penetration she cannot stack.)

**Effects shared between items.** An effect can carry a unique group of its own: Grievous Wounds on six items, and
the stasis of Zhonya's Hourglass and Seeker's Armguard, count once per build.

**Champion conditions (`requires`).** An effect can require that the champion uses mana, is melee or ranged, or has
a heal or shield for an ally in its kit. A champion who does not meet the condition gets nothing from the effect:
Katarina cannot activate Actualizer, Zed cannot release Echoes of Helia, Jinx gets nothing from Ardent Censer's
buff. Two conditions people ask for are *not* available because the kit data cannot answer them reliably: "has hard
crowd control" (the kits carry no crowd-control flags; `on immobilise` stays an estimate by archetype) and ability
range (Horizon Focus uses ranged / melee as a stand-in). The fit shown on such a line is 1 where the champion meets
the condition and 0 where not (it used to be the ratio to a generic value averaged over champions most of whom did
not meet it: "fit 99").

**Target health in the scenario.** Max-health damage uses the target's max health; current-health damage uses max
health × the average health (50%); missing-health damage uses the rest. Effects that only work below or above a
health threshold are counted for the share of the fight spent there, with the target's health spread evenly around
its average (at 50%: evenly from 0 to 100%, so "below 40%" is 40% of the fight).

**Damage over time.** The encoded amount is the total over the burn's duration. Re-applying a burn cannot make it
burn longer than the fight: full burns per fight are capped at `T ÷ duration`.

**Allies.** An effect marked for allies is valued on a *typical ally*, the median champion of the roster, times the
scenario's "allies affected" (default 2), or exactly one for effects that pick a single ally (`oneAlly`):

- **stats** granted to allies: the stat price × how much of that stat a typical ally can use, which is the roster
  mean of the stat's fit, each capped at 1. At mid game that is 0.56 for attack speed, 0.58 for attack damage and
  for ability power, 0.77 for ability haste, 0.81 for on-hit damage, 0.88 for health, 0.76 for armor, 0.74 for
  magic resist, 0.44 for mana (the floor applies to mana users) and 1 for move speed. Buffing a random ally with attack speed is worth half of what it is worth to a
  marksman; if the buff always lands on the carry it is worth more than this says;
- **heals and shields**: the health delivered (after heal and shield power and the stated share that is used) × the
  **health price**, 2.67 g per point, the same for every ally. One price for healing (D5): a point of health for an
  ally is worth this whether it comes from an item's heal, from the holder's kit (through `w`, section 4.1) or from
  heal and shield power (section 7). On Soraka the three routes give 2.67, 2.67 and 2.67 g per point;
- **damage amplification**: the percent × the share of a typical ally's damage it applies to (roster mean: 47% of a
  champion's damage is physical, 51% magic, 28% basic attacks, 10% the ultimate) × GPO. "12% more magic damage" for
  allies is therefore worth about half of "12% more damage" (it used to be paid in full);
- shared armor or MR shred: the damage gain × 50% (share of allied damage of that type) × 50% (share that lands on
  the debuffed target) × GPO.

`team` = the holder's own share (at the holder's fit) plus the allies' share. A buff "to you and the ally you heal
or shield" (Ardent Censer, Staff of Flowing Water) is two effects, the holder and exactly one ally (it used to be
the holder and two allies).

**Generic value, reference users, effect fit.** With no champion selected an effect's value is the mean of `gold_c`
over the item's reference users `R(item)`, trimmed by 10% at each end, without playstyle weights and with stats
granted to the holder at their plain price (section 7). The steps show one worked example, the
reference user closest to the mean, and `ItemValuation.referenceUsers` lists them. For a chosen champion,
`fit = gold_c ÷ generic gold`.

`R(item)` is meant to be *the champions who buy the item*:

1. **Eligible champions.** The item's purchase restrictions (ranged-only, champion-specific), then the model's
   explicit hint, if it has one: build styles (or classes, for a kit without a build style), Data Dragon class tag
   (Support), melee / ranged, physical / magic damage, uses mana, has an ally heal or shield. 119 item models carry a hint, from fourteen presets listed with
   their reasons in `packages/models/src/hints.ts` ("lethality items are bought by assassins and attack damage
   casters; the stat block alone ranks crit marksmen high"). A hint that would leave fewer than three champions is
   ignored.
2. **Ranking.** Among the eligible champions, the top quarter (at least three) by the champion-adjusted value of the
   stat block. Two refinements (fix round 2): a hint can ask for **every** eligible champion (enchanter items are
   valued on all eleven enchanter-style champions, not the best four: Moonstone's generic passive fell from 1183 g
   to 547 g with that and its re-encoding), and it can **name champions** who are always included, for flagship
   items whose best-known buyers the ranking misses: Ezreal, Jayce and Smolder for Manamune and Muramana; Kayle,
   Kai'Sa, Katarina, Gwen, Teemo and Azir for Nashor's Tooth; Malphite, Rammus, Nautilus, Leona and Ornn for Frozen
   Heart; Brand, Zyra, Malzahar, Rumble, Singed and Teemo for Liandry's Torment; Camille, Jax, Irelia and Nasus for
   Trinity Force. The mean default playstyle of the reference users is the item's reference playstyle (section 7a).
3. **When the stat block cannot tell champions apart** (no stats at all: consumables, jungle companions; or only
   stats everyone uses alike, such as move speed) the ranking is by the champion-adjusted value of what the item's
   passives do. Elixir of Sorcery is valued on champions who use ability power, not on the average of all 173.

Before this, the ranking was the stat block alone over all champions, with an alphabetical tie-break: Muramana was
valued on Zyra, Sion and Ekko, Cleave on ranged marksmen, Bloodsong on Nunu and Dr. Mundo, Swiftmarch on Aatrox,
Ahri, Akali, Akshan and Alistar. `cli.ts refs` prints the current list for every item; it is meant to be read by a
player.

### Conventions shared by all item encodings

These are decisions, written down once (`packages/models/ENCODING-GUIDE.md`) and enforced where a machine can check
them (`npm run data:validate`).

| Question | Convention |
|---|---|
| Move speed that only exists inside a fight (a burst after an active, a buff kept up by attacking) | permanent move speed price × share of the fight it is up × **0.5**. The permanent price pays for map movement too; a burst in a fight gives none. The same 0.5 as the slow yardstick (slow % × move speed × 12 g × share of the fight × 0.5), so slowing an enemy by 30% and speeding yourself up by 30% for the same time are worth about the same. Out-of-combat and permanent conditional move speed keep the full price × their uptime |
| Lifeline (emergency shields and heals below 30% health) | count per fight = `p × I ÷ (I + p × cooldown)` with **p = 0.5** (the share of fights in which you drop that low while the fight is undecided): one third of the fights for the 90 s Lifeline cooldown; **0.8** of the shield absorbs damage (0.6 for shields that only stop magic damage). All Lifeline items use the same two tunables. Before: every fight, 75 to 100% used |
| Buffs to allies | stats × the roster-mean fit of the stat (see "Allies"); heals and shields at full value; the scenario's 2 allies for auras and area effects, exactly one for single-target effects |
| Grievous Wounds | **275 g** on every item (what Executioner's Calling charges for it on top of its attack damage; Oblivion Orb charges 300, Bramble Vest 200), in one unique group on the effect: Thornmail with Morellonomicon counts it once |
| Tear of the Goddess family | unique groups follow the game's item limits: only one Tear-stage item can be owned (the `TearItems` limit), the transformed items (Muramana, Seraph's Embrace, Fimbulwinter) stack with each other, so Awe is not a unique group |
| Vision | Control Ward = 75 g, a Stealth Ward placed = 30 g (40% of it), an enemy Stealth Ward cleared = 30 g |
| Grade of a stat that is only up part of the time | **B** whenever the uptime or the stack count is an assumption; A only for stats that are always on |
| Free upgrades, transformations, free items | `ItemRecord.freeUpgradeOf`, `transformOf`, `rankable: false`, `costNote`: not ranked with shop purchases (see "How to read an efficiency number") |

## 9. Builds, and the item page (one valuation path)

**An item page is a one-item build** (fix round 2, D1): `valueItem(item, champion)` is
`valueBuild([item], champion)`, the same code and the same number to the gold. (Before, the item page valued the
item on top of a full standard loadout and a build did not: the two differed by 9% at the median and by up to 38%.)

`valueBuild` values the items together:

1. **Item limits and unique passives.** An item the build cannot hold contributes **nothing**: not its passives,
   not its stats, and it is left out of the build's cost (the shop would not sell it). That covers an item that
   cannot be owned together with an earlier one (two Lifeline items, two boots, two Tear items, Sheen with Trinity
   Force), a second copy of a legendary, and a seventh item. The valuation says why in the game's words: "cannot be
   owned together with Trinity Force: only one Spellblade (Sheen) item". (Before, such an item kept its stats: six
   Infinity Edges scored 124% on Jinx.) A passive in the same unique group as an earlier one counts once; so does a
   single effect with a unique group of its own (Grievous Wounds, stasis), while the rest of its passive still
   counts: "Stasis does not stack: it is already provided by Zhonya's Hourglass". Everything dropped is listed in
   `suppressed`.
2. **The stat sheet** is champion base stats + item stats + stats granted by passives at their uptime, in three
   passes so that grants feed each other the way they do in the game: flat grants (Manaflow's mana), then grants that
   are a ratio of the sheet (Awe: 2% of maximum mana as attack damage, which therefore sees the Manaflow mana), then
   amplifiers (Rabadon's 30% applies to all the AP in the build).
3. **Filler for unspent gold.** If the items cost less than the preset's `baselineGold`, the rest is assumed to sit
   on the champion's standard template (section 5). Without this a single item would be judged on a naked champion
   and every multiplicative stat (crit without AD, haste without AP) would look bad. The filler is never counted as
   value and is not on the displayed sheet. An item page is the case "one item, the rest filler".
4. **Stat fit on that sheet**, by the one rule of section 6: for each stat, what the sheet would lose without all
   of it, the claims scaled together so that they add up to what the stats give together, divided by the reference.
   This is where diminishing returns appear: crit chance past 100% adds nothing, so 125% crit is worth exactly what
   100% is.
   **Capped stats** (2026-12-05). Crit chance stops at 100%, bonus attack speed at what reaches 2.5 attacks per
   second at the champion's level (Kog'Maw at 18: 231%), percent penetration at 100%. The points over a cap are
   worth exactly nothing and are put on the item that pushed the sheet over it, in slot order: each item's stat
   block followed by what its passives grant. The assumed filler (the stats standing in for gold not spent yet) is
   hypothetical and comes last: it absorbs any excess itself and never makes a real item look wasted - four 25% crit
   items read 100%, not "8% over the cap on the fourth". In Infinity Edge, Phantom Dancer, Lord
   Dominik's Regards, The Collector and Navori Flickerblade on Jinx (full stage, 125% crit) Navori's 25% reads 0 g and
   the other four crit lines read 1181 g each (fit 1.18); before, all five read 945 g (fit 0.95), so no line showed
   the waste and the item that went over the cap looked as good as the rest. The build total is unchanged
   (4 × 1181 = 5 × 945): the points under the cap are credited with the same rule as before, over those points only.
   Passive crit counts in its slot: with Yun Tal Wildarrows as a sixth item (147%), Navori and Practice Makes Lethal
   carry the 47 wasted points and the other four read 1585 g each. The build's warnings and `caps` say who wastes
   what; generic mode keeps the wiki's numbers. An item page is the item on top of the filler, and the filler comes
   last there too: Cloak of Agility on Jinx at the full stage uses all of its 15% (the filler carries another 90%;
   the per-point fit still knows the sheet is at the cap). Because the reference is the same rule on the reference champions' loadouts, a build that looks like
   the champion's standard loadout reads like the champion page: on Jinx's core crit builds in the late-game preset
   attack damage reads 1.36 to 1.78 (her champion page says 1.38; the upper end is a build with 100% crit chance
   and Infinity Edge), where it used to read 0.63.
   A stat has one fit per build; an item's line can differ from it by that item's playstyle weights.
5. **Effects** are evaluated on the build's sheet (ratios, amplifiers, mitigation all use the real stats).
6. **Totals**: cost, value, efficiency, and value per slot (value ÷ items owned).

`rankNextItems` values the build with each candidate added and subtracts the build without it, *both in the context
after the purchase* (same filler on both sides). The difference is the candidate's own contribution plus its
interaction with the build: **gold added for this champion**. Once a build costs at least `baselineGold` this is
exactly `valueBuild(build + item) − valueBuild(build)`. Only items that are a purchase decision are returned
(`rankable`; no free upgrades or transformations), only items the build can hold, and nothing once six slots are
full. The list is sorted by gold added; with `sortBy: 'goldPerGold'` by gold added per gold spent, which does not
favour an item for merely being expensive (a 3500 g item adds more gold than a 2200 g one almost by definition).

With no champion a build is the sum of the generic item rows, with the same suppression rules.

**A build is judged at the stage that matches its cost** (fix round 3; `EvalContext.matchStageToBuild`). The
reference of every fit is what stats give champions who own the preset's gold. A six-item build (15 000 to 17 000 g)
judged in the late preset (12 150 g) is compared with loadouts a quarter smaller than itself, and stats that
multiply each other give more per point the more of them there are. With the option, `valueBuild` uses the preset
with the same kind of target whose gold is nearest the build's cost (`engine.stageForCost`; the valuation says
which in `stage`), and `rankNextItems` and `rankSwaps` judge **both** sides of every comparison at the stage nearest
the cost *after* the purchase, with the same filler, so "gold added" never contains a change of yardstick. The
option is off by default in the engine, because an item page is "this item at the scenario you chose"; the build
page should switch it on.

What it does and does not do: Jinx's finished build (Kraken Slayer, Infinity Edge, Phantom Dancer, Lord Dominik's
Regards, Bloodthirster, Berserker's Greaves; 16 950 g) reads 214% at the full stage against 237% at the late one
(generic 163%: × 1.31). It does not make a carry's next item cheap. A sixth crit item on that build still "adds"
13 000 to 17 000 g for 3 000 g, because **gold added is the candidate's own line plus what it adds to the items
already owned**: Yun Tal Wildarrows' own line is 7 500 g (250%), and the other five items gain 10 000 g because
attack speed, crit chance and attack damage multiply everything that is already there (the plain stats of the six
items deal 27% more than those of the five, before its stacked crit chance and Flurry are counted).
That is not a stage effect (it is the same at the late stage) and no factor was added to hide it; section 12.

**How builds read** (four legendaries and boots, from the audit's fixtures, at the matched stage; generic in
brackets): Jinx's three crit builds 231 / 268 / 164% (177 / 173 / 142%), a full AP build on her 29%, a tank build
50%. Karthus 147 / 119 / 146% (139 / 145 / 136%), a crit build 47%. Darius 126 / 145 / 135% (130 / 150 / 151%),
full AP 13%. Zed 141 / 152 / 152% (121 / 142 / 130%), tank 56%, enchanter items 39%. Soraka 154 / 148 / 149% (150 /
160 / 149%), crit 47%, full AP 117%. Ornn 126 / 131 / 106% (127 / 121 / 137%), crit 51%, AP 19%. Enchanter builds on
the eleven enchanters: 85 to 157%.

## 10. Confidence grades

- **A**: arithmetic. A stat that is always on, gold income.
- **B**: modelled in the scenario. Damage, shields, shred, and every stat with an assumed uptime or stack count.
- **C**: judgment. Utility estimates.

Totals are reported per grade; the grade filter removes grades from the totals only (the lines stay visible).

## 11. Constants chosen by judgment

Everything here is a decision, not data. All of them live in `packages/engine/src/constants.ts` (or in the scenario
presets and loadout templates) and can be changed in one place.

| Constant | Value | Why |
|---|---|---|
| Fight length / time between fights | 10 s / 90 s | a sustained skirmish; long cooldowns matter once per fight |
| Enemies hit by area effects / allies affected | 1.5 / 2 | between a duel and a full team fight |
| Target average health | 50% | the middle of a fight that ends in a kill |
| Incoming damage mix | 50 / 45 / 5 | physical / magic / true |
| Items owned per stage | starter + basic + epic + Boots; 2 legendaries + boots; 4 legendaries + boots | sets `baselineGold` from median item costs |
| Loadout templates | section 5 | rounded from item-pool compositions |
| Minimum time between casts of one ability | 1 s | cast time and animation; stops 0-cooldown spells from running away |
| Time one cast takes | 0.5 s | converts "time not attacking" into cast slots, and prices a cast beyond them in attacks |
| Fight length spread | exponential around the fight length | gives the cast count `1 + 1 ÷ (e^(cooldown ÷ T) − 1)` |
| Mana left by the previous fight | 20 / 40 / 60 / 80% of the pool, equally likely | you rarely enter a fight on a full bar; mean 50% plus regeneration |
| Mana outside the fight (`MANA_OUT_OF_FIGHT_FLOOR`) | fit of mana and mana regeneration ≥ 0.5 for mana users | an assumption for waves, poke and trades; grounding in section 4.1 (0.36 to 0.63) |
| Fight arrivals | random, mean spacing = time between fights | availability of ultimates and item cooldowns = `I ÷ (I + cooldown)` |
| Own healing against damage when choosing casts | 0.4 damage per point of effective health | the gold ratio (GPE ÷ typical effective health) ÷ (GPO ÷ typical offense): 0.26 to 0.48 over the presets, 0.40 at the default |
| Ultimate utility (`utilityShare`) | 0.1 / 0.2 / 0.3 per champion | kit review judgment, one line of reasoning each (86 ultimates) |
| Toggle uptime | 70% of the fight | a toggle is on while enemies are in range, and only pays for that time |
| Default duration of a per-second ability part without one | 2.5 s | only used when the kit data has no duration |
| "Hits the whole team" abilities | min(5, 2 × enemies hit) | global ultimates rarely catch all five in a useful way |
| Hits taken per second | 1.5 | for flat damage reduction and on-take-damage triggers |
| Share of incoming physical damage that is basic attacks | 70% | for "reduce damage from attacks" |
| Shield fully used after | 2 s | shorter shields scale down |
| Allied damage on the debuffed target / of the shredded type | 50% / 50% | shared shred |
| Immobilising effects per fight by archetype | 2 / 1.5 / 1.5 / 1 / 0.5 / 0.5 | the kit data carries no crowd-control flags |
| Share of the fight spent moving (Energized) | 50% | |
| Finite-difference step per stat | the cheapest basic item's amount | |
| Fit clamp | [0, 2.5] | from the specification |
| Reference of a stat | the median over its users | fit 1 = the typical buyer (D2) |
| "User" of a stat | holds the stat in its standard loadout and gains at least 20% of the 90th percentile; the threshold alone for stats fewer than 5 templates hold | the buyers; keeps champions who gain little out of the reference |
| Exchange-rate anchors | attack damage and ability power (equal-gold basket) for GPO, health for GPE | what a damage passive, a shield or a heal competes with (D4) |
| Secondary targets of champion abilities (`SECONDARY_TARGET_WEIGHT`) | 0.5 of the damage on every enemy after the first | splash damage is not worth what damage on the chosen target is (D6) |
| Default playstyle | the larger of the class's and the build style's share: 0.85 / 0.8 / 0.75 / 0.6 / 0.55 / 0.3 | section 7a (D3, fix round 3) |
| Cap on the costs of an active (`ACTIVE_COST_CAP_SHARE`) | 50% of what the active gives | a player presses it when it pays; the cost model is the uncertain part |
| Items in a build | 6 | a seventh is not counted |
| Own health during a fight (`OWN_AVERAGE_HEALTH_SHARE`) | 50% of the pool | for costs that are a share of current health; the same convention as the target's average health |
| Health spent on ability costs per fight (`HEALTH_COST_POOL_SHARE`) | at most 25% of the pool | half of the health the champion has on average; with 50% Soraka's builds read 182 to 205% instead of 148 to 154% |
| The full stage | level 18, five legendaries and tier-2 boots (15 050 g) | a finished six-item build at median item costs |
| Reference users of an item | top 25% of the eligible champions, at least 3; all of them or named additions where the model says so | see section 8 |
| In-combat move speed and slows | × 0.5 of the map-movement price | convention (section 8) |
| Lifeline | drops low in 50% of fights, 80% absorbed (60% magic-only) | convention (section 8) |
| Grievous Wounds / Control Ward / Stealth Ward | 275 g / 75 g / 30 g | conventions (section 8) |
| Adaptive force | 1 AP or 0.6 AD per point | the game's conversion (Swiftmarch: 5% vs 3% of move speed) |
| Summoner spell haste | 15 g per point | a judgment value: summoner spells are worth more than an average ultimate and their cooldowns are longer (the model's price of ultimate haste at mid game is 5.5 g) |

Game rules used that are **not** in the data snapshot: the per-level stat growth curve, the 2.5 attack-speed cap, and
24 units of movement per Energized stack. (The 6 stacks per attack come from Statikk Shiv's text, "9 bonus … for a
total of 15"; the 200% crit multiplier from the wiki's Critical strike page and the champion data.)

## 11a. Runes (docs/SPEC-runes.md)

Champion mode values every build with the champion's rune page (default: its page from rune-pages.json); generic mode
never does. A rune is valued like an item passive on the champion's sheet and shown as its own gold equivalent; runes
are free, so that gold is never part of the build's value or efficiency. Two consequences for the references:

- **Fit references carry rune pages** (rune round 2). With a page, the standard loadouts of section 5 carry each
  champion's own default page, so exchange rates, model prices and "fit 1 = the typical buyer" are those of champions
  who play with their usual runes. A stat's buyers are still read from the loadout's ITEMS: an attack-speed shard does
  not make every champion a buyer of attack speed. With `runes: 'none'` (and in generic mode) everything is rune-less,
  exactly as before.
- **Champion-mode numbers move with the page.** At the presets the median item value in champion mode moved −0.5%
  (10th to 90th percentile −5% to +3%); the largest moves are on champions whose page changes what limits them
  (Soraka: health shards relax the health cost of her heal, so health items drop early and her damage items rise late).

## 12. Known limitations

- **One kind of fight.** Ten seconds of sustained combat. Burst windows, poke, sieges, split-pushing and anything
  outside fights (wave clear, map movement, vision) are not modelled; move speed, tenacity and slow resist are valued
  at their wiki price for everyone.
- **Burst keystones are valued in the same ten-second sustained fight** (rune round 2: no burst-window model this
  round). Everybody lands Electrocute's three separate hits in that fight, so it is worth about the same to a tank as
  to an assassin (Malphite 472 g, Zed 519 g at the mid-game preset): the model does not know that an assassin's whole fight is
  the burst and a tank's is not. First Strike, Dark Harvest and Press the Attack have the same blind spot; the damage
  calculator's combo shows the burst itself.
- **Poke between fights is not valued.** Arcane Comet (318 g on Ahri) and other poke runes are valued only for their
  procs inside the fight; the trading and wave-phase damage they exist for happens between fights, which the model
  does not see (the same as poke abilities and items).
- **Ability haste is priced like every stat, so a haste rune reads high.** Transcendence's 10 ability haste is valued
  at the haste price × the champion's haste fit (1197 g on Ahri, more than any keystone): that is the same price an
  item's haste gets, and Ahri's abilities are most of her output. It is consistent with how items are valued; it is
  large because haste is expensive gold-for-gold, not because the rune is modelled differently.
- **Holder health is an assumption by role.** Effects that depend on the holder's own health (Last Stand, Absolute
  Focus, Second Wind's missing-health heal) see the holder's health spread evenly around an average that depends on
  the champion's archetype and attack type (CONSTANTS.HOLDER_AVG_HEALTH_BY_ROLE, judgment: melee fighters and tanks
  45%, melee assassins 50%, ranged mages 70%, ranged marksmen and enchanters 75%; 50% when the champion is unknown).
  So a melee fighter is below 60% for two thirds of a fight and a ranged marksman for a fifth; above 70%: a ranged
  marksman 60% of the fight, a melee fighter 22%. Mid-game preset, before (an even 50% for everyone) → after: Last
  Stand Riven 372 → 413 g, Jinx 598 → 199 g, Ornn 401 → 446 g; Absolute Focus Caitlyn 145 → 289 g, Malphite 105 → 78 g,
  Xerath 112 → 186 g. The damage calculator uses the health the request gives (default 100%).
- **Item `onImmobilize` counts are unchanged.** The kits now say which abilities immobilise; the damage calculator's
  combo uses that, but the fight model still counts immobilising effects by archetype for every effect, because
  switching items (Fimbulwinter, Solstice Sleigh) to the kit flags would move generic numbers. Rune effects can be
  gated with `requires: { hasImmobilize: true }`.
- **Fit 1 is the median buyer of a stat across all build styles.** Attack damage is bought by crit carries, bruisers
  and assassins alike, and a point of it does more damage on a crit carry. So whole classes sit above or below 1:
  at the default preset a champion's own standard loadout reads 1.13 for the median crit champion, 1.09 for mages,
  1.06 for tanks, 0.97 for bruisers and 0.65 for enchanters (roster median 1.04; 87% of champions between 0.75 and
  1.33). This is what "the typical buyer" means when buyers differ; it is not a statement that bruisers build
  wrongly.
- **Carries read high, and their next item reads higher still.** Gold per point of damage is one number for
  everybody, and the model lets a marksman attack for 85% of a ten-second fight without dying. Jinx's builds come
  out at 164 to 268% where a bruiser's are 126 to 145%. Percentage effects are worth most to whoever deals the most
  damage: Lord Dominik's Regards reads 310% inside her finished build (Giant Slayer is 15% more of everything). And
  because attack damage, attack speed, crit chance and crit damage multiply, a further crit item on a finished
  build "adds" up to 6.4 times its cost in build value (Zed's lethality build: up to 3.8 times; mages, bruisers,
  tanks and enchanters: at most 2.6 times). Matching the stage to the build's cost takes about a tenth off these
  numbers, not more: they are the model's arithmetic, not a mismatch of yardsticks. Measuring every champion against
  its own output instead (the `NORMALISATION` switch) would bring Jinx's build to 159% and the sixth item to 4.5
  times its cost, and puts Yun Tal Wildarrows back among Darius's best items and Ornn's tank build at 87%. Read a
  champion's efficiency against that champion's other options, and a suggestion's own line next to its "gold added".
- **Enchanter items read lower for an enchanter than their generic row** (about × 0.75 at the median), because heal
  and shield power and mana regeneration are worth less in a ten-second fight than their wiki prices (section 7),
  and the generic row prices the stat block at the wiki price by definition. The same holds for the holder's half of
  Ardent Censer's buff: attack speed at its plain price in the generic row, at an enchanter's fit for an enchanter.
- **Health costs are averages and the cap is a judgment.** A champion spends at most a quarter of its health pool on
  ability costs per fight; with a half, Soraka's builds would read 182 to 205%. Refunds and reductions the game
  ties to a condition (Soraka's Rejuvenation, Dr. Mundo's Bonesaw hit, Olaf's kill, Zac's blobs) are averages or left
  out. Champions who pay with health show lower fits for health and resistances than before (Vladimir late in the
  game: health 1.30 → 0.91, armor 0.91 → 0.55), because their items let them spend more of it.
- **A full ability-power build is not a wrong build for Soraka in the model** (117% against 148 to 154% for her
  enchanter builds): her heals scale with ability power, and with the health cost limiting how often she casts
  them, what each cast heals is what is left to buy.
- **A build is only matched to the nearest of four stages.** With `matchStageToBuild` a build is judged at the stage
  whose gold is nearest its cost; without it (the engine's default, and always on an item page) a build far above
  the preset's gold is overstated: a six-item build on Jinx judged in the mid-game preset reads attack damage at 2.0
  and crit chance at the 2.5 clamp, where her standard loadout reads 1.38 and 1.25. Even matched, a 13 550 g build is
  judged at the late stage (12 150 g) and a 19 000 g build at the full stage (15 050 g). Matching replaces the whole
  scenario by the preset, so a customised scenario keeps its changes only when it is itself the nearest stage.
- **Mana outside the fight is an assumption.** Inside a fight mana only matters when the fight runs dry, which is
  true for 19 of 145 mana users at the default preset. Everything else mana pays for (waves, poke, long sieges) is
  one constant: a fit floor of 0.5 for every mana user, the same for Lux and for Garen's lane opponent. It is
  labelled wherever it decides a number; read mana-item rows as "half the wiki price unless the champion runs dry".
- **Abilities whose cost grows with every cast** (Kassadin's Riftwalk, Kog'Maw's Living Artillery) carry one
  average cost per rank in the kit data. The first extra cast is then too cheap and the last too dear: Kassadin's
  ultimate-haste fit is at the 2.5 clamp (4.5 before the clamp) and his mana fit reaches the clamp late in the game.
  The direction is right (a 3 s ultimate that is 39% of his damage does scale with ultimate haste), the size is not
  to be trusted.
- **Fights are evenly likely, not planned.** Availability assumes fights arrive at random and the ultimate (or an
  item active) is used in the first fight in which it is ready. Holding an ultimate for the fight that matters, or
  fighting only when it is up, is not in the model; both make long cooldowns look a little worse than they are.
- **Cast counts are still on the generous side.** Every ability is used on cooldown from the first second and lands
  as often as the kit data says. Karthus casts Lay Waste 10.5 times in ten seconds (so ability haste does almost
  nothing for him: the one-second casting floor and his mana are the limits, fit 0.15). Burns are assumed to stay on
  a target for as long as the champion keeps hitting it. An ability without any modelled effect (a dash, a wall, a
  stealth) is not cast at all, so items that trigger on ability casts (Sheen) miss those casts.
- **Passives do not amplify each other.** A damage amplifier applies to the champion's own damage, not to another
  item's proc; an item's burn is mitigated with the holder's penetration but is not increased by other items; a
  healing-received amplifier does not see other items' heals; Moonstone amplifies the kit's heals, not other items'.
- **Area damage of items counts in full, of champions at half.** A champion's own area abilities count every enemy
  after the first at one half. An item's area effect (Cleave, Runaan's bolts, Sunfire) still counts the scenario's
  0.5 extra enemies in full: the audit reviewed that convention and left it. With the champions' weight Runaan's
  Hurricane's bolts would be worth 815 g instead of 1630 g (119% instead of 149% generic) and the cleave of the
  Tiamat family half. In a duel (`targetsHit` = 1) both are worth nothing.
- **Champion kits are data-driven and imperfect.** Stat fit is only as good as `champion-kits.json`: abilities the
  parser could not read contribute nothing, forms and stances are approximated, crowd control is not in the data at
  all. A champion whose kit is flagged partial shows that on its page. References and the "typical champion" are
  medians, so a few bad kits do not move the generic numbers, but a bad kit does produce bad numbers for that
  champion (rows a player will question at the default preset: Akali attack damage 1.10, Cho'Gath attack speed
  1.12, Tryndamere attack damage 0.85, Urgot above 250% on several attack-damage items).
- **The skill order is the model's, not the meta's.** It is the order that maximises output × effective health in
  the model's fight; for most champions that is the order players use, for some it is not.
- **Utility is an estimate, twice.** Item utility (stasis, slows, spell shields, cleanses, vision, range, anti-heal)
  is a grade C number with a written rationale and a slider. The utility of ultimates is a three-step judgment per
  champion; it decides what ultimate haste is worth to Twisted Fate, Malphite or Taric.
- **Who buys an item is partly hand-set.** The reference-user hints (fourteen presets, plus named champions for
  five flagship items) move generic passive values by tens of percent for items whose stat block attracts the wrong
  champions. The build style of each champion is a kit-review judgment too.
- **Playstyle is one number per champion and a default by class and build style.** It discounts the channel a champion cares
  less about than an item's buyers; it does not know that a particular marksman is built as a bruiser this game
  (move the slider) and it never rewards an off-role item. A tank on an item that bruisers also buy has that item's
  damage counted at about two thirds.
- **Defense ignores the enemy's penetration** and treats all healing as fully useful; omnivamp heals for all damage,
  including area damage.
- **Health thresholds** assume the target's health is spread evenly around the scenario average.
- **Penetration in a stat block and in a passive are priced differently with no champion selected.** A stat block is
  always the wiki price (41.67 g per 1% armor penetration); a passive is what it does in the scenario. Black
  Cleaver's shred is the largest single passive among the legendaries (1812 g, 184% generic at the default preset,
  more against a tank late in the game) although it now ramps with hits.
- **The `next` list is sorted by gold added**, which favours expensive items; sorted by gold added per gold spent it
  reads more like a shopping decision (for Soraka after Moonstone Renewer: Staff of Flowing Water, Redemption,
  Dawncore, Echoes of Helia). Sterak's Gage is not in Darius's top ten by either order: the model prefers damage
  items with durability (Black Cleaver, the Hydras, Death's Dance) to its Lifeline.
- **Synergy is shared in proportion.** When the stats of a build multiply each other, the shared gain is split in
  proportion to each stat's stand-alone claim. That is a convention; other fair splits exist.
- **Consumables are spread over the time an item is held.** An elixir is up for 3 of the scenario's 15 minutes, so
  its stats count at 20%: consumables look inefficient next to permanent items by construction.
- **Levels 1 to 18, Summoner's Rift only.**
