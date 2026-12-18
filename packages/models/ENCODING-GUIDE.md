# Encoding an item passive

One file per item in `packages/models/src/items/<itemId>-<kebab-name>.ts`, default-exporting an `ItemModel`
(types in `packages/engine/src/model-types.ts`, re-exported from `../types.ts`). 216 files exist and all are
encoded. A new item starts as a stub whose passives hold `{ type: 'ignored', reason: 'TODO: not yet encoded' }`
(`npm run models:stubs`); encoding it means replacing the TODO effects. Do not rename files, change `itemId`, `name`,
`textHash` or the `ref` / `name` / `kind` of a passive.

**Read the "Conventions" section before you encode or change anything.** The recurring questions (temporary move
speed, Lifeline, buffs to allies, Grievous Wounds, the Tear family, vision, grades, who buys the item) each have one
answer, and `npm run data:validate` rejects the encodings that a machine can catch.

How the engine turns each effect type into gold is in `packages/engine/docs/model.md` (section 8). Read that once.

## Step by step

1. **Open the stub.** The header comment has the passive texts and every bin constant (`values`) from
   `data/research/sr-items.json`, plus hidden values and item limit groups.
2. **Read the text sentence by sentence.** Every sentence becomes one effect, or an `ignored` effect with a reason
   (minion / monster / structure only, quest text, already in the stat block, cosmetic).
3. **Pick the effect type** from the table below. Prefer several simple effects over one clever one.
4. **Take numbers from the bin values**, not from memory and not from the wiki. Level curves are `byLevel` arrays
   (18 values); melee / ranged splits go in `base` / `ranged` (or `coeff` / `rangedCoeff`). If the bin and the wiki
   text disagree, use the bin and say so in `notes`. List the keys you used in `sourceKeys`.
5. **Everything that is not a game constant is a tunable**: uptime, average stacks, a utility estimate. Give it a
   label, a default you can defend, `min`, `max`, `step`, a `unit` and one line of `help`. Reference it with
   `{ $t: 'name' }`. Every tunable must be referenced, and every reference must exist (`data:validate` checks both).
6. **Grade it.** `A` = arithmetic (a stat that is always on, gold). `B` = modelled in the scenario (damage,
   shields, shred, and every stat with an assumed uptime or stack count). `C` = judgment (utility estimates).
7. **Unique groups.** If the same passive exists on several items and does not stack (Spellblade, Lifeline,
   Immolate, Annul, Glory…), give every copy the same `uniqueGroup` string on the passive. If only one effect of the
   passive is unique (Grievous Wounds next to Thornmail's reflect), put `uniqueGroup` on that effect. Check the
   item limit groups in the stub header first: items that cannot be owned together (`TearItems`, `LifelineItems`,
   `Boots`) are already handled by the engine and need no unique group for that.
8. **No double counting.** Never repeat a stat that is in the item's stat block (Boots of Swiftness' slow resist,
   Doran's Shield's regeneration): encode that sentence as `ignored` with the reason.
9. **Run it** (next section), read the steps, and do the sanity checks at the end of this guide.
10. **Who buys it?** Run `cli.ts refs --class <class>` and read the reference users of your item as a player. If the
    stat block picks implausible buyers, add `referenceUsers: HINT.<preset>` (see "Reference users").
11. `npm run data:validate` must report no errors; `npm test` must pass.

Effect ids must be unique within the item. Keep `label` short and user-facing; put caveats in `notes`.

## Running one item

```
node packages/engine/cli.ts item "Kraken Slayer"                          # generic: mean over the item's reference users
node packages/engine/cli.ts item 6672 --champion Jinx                     # one champion
node packages/engine/cli.ts item 3068 --scenario late-tank                # another preset (early|mid|late-squishy|bruiser|tank)
node packages/engine/cli.ts item 3071 --set carveShred=30                 # override a tunable
node packages/engine/cli.ts item 3118 --champion Karthus --json           # the raw ItemValuation
node packages/engine/cli.ts build "Trinity Force" Sheen --champion Riven  # unique groups / item limits in a build
node packages/engine/cli.ts champion Karthus                              # stat fit and the kit breakdown behind it
node packages/engine/cli.ts rates                                         # GPO, GPE, prices, reference elasticities
node packages/engine/cli.ts refs --class legendary                        # reference users of every item of a class
```

`npm run item -- "Kraken Slayer" --champion Jinx` is the same thing. `--kits fixture` uses the seven hand-built
test champions instead of the generated kits (stable numbers, tiny reference sets).

The output lists every effect with its generic gold, the champion fit and the derivation. Example (fixture kits):

```
[B] Bring It Down / Every third attack: bonus physical damage  (damage)   generic 1451 g, fit 1 → 1451 g
    Reference users: 2   [the 2 champions who get the most from this item's stat block (Jinx, Riven)]
    Example: Jinx: 1563.44 g
    · Triggers: 3.53 per fight   [10.6 on-hit attacks per fight ÷ 3]
    · Missing-health scaling: 1.38 ×   [1 + 0.75 × 50% average missing health]
    · Damage per trigger before mitigation: 181.5   [flat and ratio part at level 11 (ranged)]
    · Mitigation (physical): 0.52 ×
    · Damage added per fight: 333.43
    · Offense gain: 17.47 %   [333.4 ÷ 1909 (reference offense) → × 89.5 g per 1% = 1563 g]
```

## Building blocks

**Amount** (`Amount`): `{ base?, ranged?, ratios?, cap? }`.
`base` is a number or 18 values by holder level; `ranged` replaces `base` for ranged holders; `ratios` are on the
**holder's** stats (`ap`, `ad`, `bonusAd`, `baseAd`, `maxHealth`, `bonusHealth`, `armor`, `bonusArmor`, `mr`,
`bonusMr`, `maxMana`, `bonusMana`, `lethality`, `critChance`, `attackSpeed`, `moveSpeed`), coefficients as fractions
(`0.015` = 1.5%). Target-health damage goes in the `damage` effect's `targetHealth` field, not in `ratios`.

`scale` multiplies the whole amount by a `Num` (so an amount can depend on a tunable: Malignance's "share of the
burning ground the target stands in").

**Num**: a literal, `{ $t: 'tunable' }`, or a melee / ranged split of either: `{ melee: 0.6, ranged: 0.4 }`. Every
field typed `Num` (uptimes, percents, stack averages, estimates) accepts the split.

**Triggers** and what the engine counts per fight:

| Trigger | Use for | Count |
|---|---|---|
| `{ kind: 'onHit', everyN? }` | on-hit effects | attacks ÷ N |
| `{ kind: 'onAbilityHit', cooldown?, perTarget?, perCast? }` | "damaging abilities…" | damaging ability hits (a damage-over-time ability ticks once per second), per enemy hit if `perTarget`, limited by `cooldown`. `perCast: true` counts casts instead: use it for anything that procs once per cast (Muramana's Shock, "per mana spent") and leave it off for burns that every tick refreshes |
| `{ kind: 'spellblade', cooldown }` | ability-then-attack procs | attacks × casts ÷ (attacks + casts), limited by the cooldown |
| `{ kind: 'energized', extraStacksPerAttack? }` | Energized attacks | from attack rate and movement |
| `{ kind: 'onUltimate', requiresDamage?, cooldown? }` | "after casting your ultimate…" | ultimate casts incl. availability, damaging or not. `requiresDamage: true` when the text needs the ultimate's damage (Malignance); `cooldown` = the effect's own cooldown |
| `{ kind: 'onImmobilize', cooldown? }` | "immobilising an enemy…" | archetype estimate (the kit data has no crowd-control flags) |
| `{ kind: 'onTakeDamage', cooldown? }` | reflects, short-cooldown shields | hits taken, or the cooldown limit. **Not for Lifeline** |
| `{ kind: 'lifeline', cooldown, chance }` | Lifeline and other "below 30% health" emergencies | `chance × 90 ÷ (90 + chance × cd)` (see Conventions) |
| `{ kind: 'periodic', cooldown }` | item actives and plain cooldowns | `90 ÷ (90 + cd) × max(1, 10/cd)` at the defaults: ready in half of the fights at 90 s, 43% at 120 s, 90% at 10 s |
| `{ kind: 'perSecond', uptime }` | auras, burns while in combat | fight seconds × uptime (the amount is **per second**) |
| `{ kind: 'oncePerFight', times? }` | once per fight, or a tunable number of times (takedowns) | 1 or `times` |
| `{ kind: 'always' }` | with `percentOfDamageDealt` heals | 1 |

**beneficiary**: `'self'` (default), `'ally'` (allies only), `'team'` (holder + allies) or `'oneAlly'` (exactly one
ally, whatever the scenario says). `ally` and `team` are multiplied by the scenario's `alliesAffected` (default 2).
Allies are valued on a typical ally: stats at the stat price × how much of the stat a typical ally can use (the
roster mean of its fit, about one half for offensive stats), heals and shields in full against a typical ally's
health, damage amplification on the matching share of a typical ally's damage.

**Fields every effect can carry**

| Field | Meaning |
|---|---|
| `requires: { usesMana?, attackType?, allyHealOrShield? }` | champion conditions; a champion who does not meet them gets nothing (Actualizer needs mana, Ardent Censer an ally heal or shield in the kit) |
| `uniqueGroup: '…'` | this one effect is unique across items (Grievous Wounds) |
| `isCost: true` | the effect is a genuine cost and its value is negative; only `manaCost` effects |

## One worked example per effect type (all from the seed files)

### `stat` - conditional, stacking or pseudo-stat grants

Malignance, Scorn (`3118-malignance.ts`): a flat pseudo-stat, grade A.

```ts
{ id: 'ult-haste', label: '20 ultimate haste', grade: 'A', type: 'stat', stats: { ultimateHaste: 20 }, uptime: 1, sourceKeys: ['UltimateHaste'] }
```

Mejai's Soulstealer (`3041-…`): per-stack amount × a tunable average.

```ts
{ id: 'ap-stacks', label: '5 ability power per Glory', grade: 'B', type: 'stat', stats: { abilityPower: 5 }, uptime: 1,
  stacks: { max: 25, average: { $t: 'averageGlory' } } }
```

Sterak's Gage: a ratio amount (`attackDamage: { ratios: [{ stat: 'baseAd', coeff: 0.5 }] }`). Black Cleaver's
Fervor: melee / ranged (`moveSpeedFlat: { base: 20, ranged: 10 }`) with a tunable uptime. Ardent Censer:
`beneficiary: 'team'` grants 25% attack speed and 20 on-hit (`onHitDamage`) to the holder and each ally.

Value = amount × stacks × uptime, priced as that stat for the champion (wiki price × fit). `stacks.max` may be
omitted for uncapped stacks.

`adaptiveForce` (Swiftmarch): one line that becomes ability power, or 0.6 attack damage per point, whichever the
holder has more of. Never enter adaptive force as an AD line and an AP line.

```ts
{ id: 'adaptive', label: 'Adaptive force: 5% of move speed', grade: 'B', type: 'stat',
  stats: {}, adaptiveForce: { ratios: [{ stat: 'moveSpeed', coeff: 0.05 }] }, uptime: 1 }
```

`combatOnly: true` marks a buff that only exists inside a fight; its move speed is then priced at half (Conventions).

A grant that is a ratio of the holder's sheet (Awe: 2% of maximum mana as attack damage) is applied after the flat
grants of the same item or build, so it sees Manaflow's mana. Do not repeat that share by hand on the flat grant.

### `statAmp` - percent of a stat on the sheet

Rabadon's Deathcap (`3089-…`):

```ts
{ id: 'ap-amp', label: '+30% total ability power', grade: 'A', type: 'statAmp', stat: 'abilityPower', percent: 30, scope: 'total' }
```

`scope: 'bonus'` excludes base stats. In a build the amplifier sees everything the build owns. `uptime` (optional)
for amplifiers that are only on part of the time (Immortal Path: 12% more omnivamp below half health).

### `damage` - procs, burns, auras

Kraken Slayer (`6672-…`): level curve, ranged values, every third attack, missing-health scaling.

```ts
{ id: 'proc', label: 'Every third attack: bonus physical damage', grade: 'B', type: 'damage', damageType: 'physical',
  amount: { base: [150, …, 200], ranged: [120, …, 160] },
  trigger: { kind: 'onHit', everyN: 3 },
  missingHealthAmp: 0.75 }          // MaximumDamage ÷ DamageAmount − 1
```

Sunfire Aegis (`3068-…`): an aura, per second, area, ratio on bonus health, tunable uptime.

```ts
{ id: 'aura', label: 'Burn aura', grade: 'B', type: 'damage', damageType: 'magic', aoe: true,
  amount: { base: 20, ratios: [{ stat: 'bonusHealth', coeff: 0.015 }] },
  trigger: { kind: 'perSecond', uptime: { $t: 'auraUptime' } } }
```

Liandry's Torment (`6653-…`): a max-health burn. With `duration`, the amount is the **total over the duration**
(2% per second × 3 s = 6%); the engine caps re-applications at the fight length.

```ts
{ id: 'burn', label: 'Burn: 2% of max health per second for 3 s', grade: 'B', type: 'damage', damageType: 'magic',
  amount: {}, targetHealth: { stat: 'targetMaxHealth', coeff: 0.06 }, duration: 3,
  trigger: { kind: 'onAbilityHit', perTarget: true } }
```

Trinity Force: `trigger: { kind: 'spellblade', cooldown: 1.5 }` with `amount: { ratios: [{ stat: 'baseAd', coeff: 2 }] }`.
Statikk Shiv: `trigger: { kind: 'energized', extraStacksPerAttack: 9 }`, `aoe: true`.
Malignance's burning ground: `trigger: { kind: 'onUltimate' }`, `duration: 3`.
`aoe: true` multiplies by the scenario's enemies hit; `canCrit: true` applies expected crit.

Damage that never hits the attacked target (Cleave, Runaan's bolts) uses `secondaryTargetsOnly: true`: it counts the
scenario's enemies in an area minus one (0.5 by default, 0 in a duel), at most `maxTargets`:

```ts
{ id: 'cleave', …, type: 'damage', damageType: 'physical',
  amount: { ratios: [{ stat: 'ad', coeff: 0.4, rangedCoeff: 0.2 }] },
  trigger: { kind: 'onHit' }, secondaryTargetsOnly: true }
```

### `damageAmp` - percent more damage

Liandry's Torment, Suffering: the ramp's average is the tunable.

```ts
{ id: 'amp', label: 'Bonus damage while in combat (up to 6%)', grade: 'B', type: 'damageAmp',
  percent: { $t: 'sufferingAverage' }, appliesTo: 'all', uptime: 1 }
```

`appliesTo`: `all | attacks | abilities | physical | magic | crits | ultimate`. Execute-style and "above X% health"
amplifiers use `onlyBelowTargetHealthPercent` / `onlyAboveTargetHealthPercent`. `percent` may be an `Amount`
(ratio-based amplifiers). It only amplifies the champion's own damage, not other items' procs.

### `penetration` - penetration and shred

Black Cleaver, Carve (`3071-…`): percent armor reduction at full stacks, ramping with the holder's physical hits,
shared with allies.

```ts
{ id: 'shred', label: 'Armor reduction, 6% per stack up to 30%', grade: 'B', type: 'penetration', kind: 'armorShredPercent',
  amount: { $t: 'carveShred' }, uptime: 1, sharedWithAllies: true, ramp: { stacks: 5, hits: 'physicalHits' } }
```

**Stacks that build with hits: `ramp`, not an assumed average.** `amount` is the value at full stacks;
`ramp: { stacks, hitsPerStack?, hits }` makes the engine average it over the holder's own hits in the fight
(`'attacks'`: basic attacks; `'physicalHits'`: attacks plus the physical share of damaging casts). With `n` hits ÷
`hitsPerStack` and `H` stacks the share of full stacks is `n ÷ 2H` up to `H`, then `(n − H ÷ 2) ÷ n`. The same
field exists on `stat.stacks` (`stacks: { max: 3, ramp: { stacks: 3, hitsPerStack: 2, hits: 'attacks' } }`,
Terminus). Use an average in a tunable only for stacks that do not come from the holder's hits (Dark Seal's glory,
Heartsteel's procs over the game).

Kinds: `armorShredPercent | armorShredFlat | mrShredPercent | mrShredFlat | armorPenPercent | magicPenPercent |
lethality | magicPenFlat`. `uptime` is a 0..1 share of the fight (Malignance's 10 MR shred uses a 0.15 tunable: 3 s of a 10 s fight, in the half of the fights where the ultimate is ready). Do
not put a stack count in `uptime`.

### `heal`

Doran's Shield (`1054-…`):

```ts
{ id: 'recovery', label: 'Regenerate up to 40 / 30 health after champion damage', grade: 'B', type: 'heal',
  amount: { base: 40, ranged: 30 }, trigger: { kind: 'onTakeDamage', cooldown: 8 } }
```

Cull: `amount: { base: 3 }, trigger: { kind: 'onHit' }`. Healing as a share of damage dealt:
`amount: {}, trigger: { kind: 'always' }, percentOfDamageDealt: 12`. `effectiveness` (0..1) for overheal.

### `shield`

Sterak's Gage, Lifeline (`3053-…`):

```ts
{ id: 'shield', label: 'Lifeline shield: 60% of bonus health', grade: 'B', type: 'shield',
  amount: { ratios: [{ stat: 'bonusHealth', coeff: 0.6 }] },
  trigger: { kind: 'onTakeDamage', cooldown: 90 }, duration: 4.5, effectiveness: { $t: 'shieldUsed' } }
```

A `duration` under 2 s scales the shield down; `effectiveness` is for decaying shields. For a shield on allies use
`beneficiary: 'ally'` or `'team'`.

### `damageReduction`

Plated Steelcaps (`3047-…`):

```ts
{ id: 'plating', label: '10% less damage from basic attacks', grade: 'B', type: 'damageReduction', percent: 10, appliesTo: 'attacks', uptime: 1 }
```

`appliesTo`: `all | physical | magic | attacks | abilities`. Flat per-hit blocks use `flatPerHit: { base: … }`.
`uptime` is the share of the incoming damage that arrives while the reduction is on; the engine lowers the damage
taken by percent × uptime. A melee / ranged split goes in the percent:
`percent: { melee: 35, ranged: 25 }, uptime: { $t: 'blessedUptime' }` (Celestial Opposition).

### `healingReceived`

Spirit Visage (`3065-…`): healing and shielding **received**. This is not heal and shield power (which enlarges what
the holder gives).

```ts
{ id: 'heal-amp', label: 'Heals and shields on you are 25% larger', grade: 'B', type: 'healingReceived',
  percent: 25, externalHealing: { $t: 'healingFromOthers' } }
```

It enlarges what the holder's own abilities, vamp and regeneration give in the fight, plus the tunable amount from
sources the model cannot see (allies, runes).

### `healingGiven`

Moonstone Renewer (`6617-…`): an amplifier of the healing and shielding the holder's **kit gives to allies** (heals
on the holder itself are excluded, as the item's text says).

```ts
{ id: 'chain', label: 'Heals and shields on allies chain for 30% / 35%', grade: 'B', type: 'healingGiven',
  percent: 30, uptime: { $t: 'chainUseful' }, requires: { allyHealOrShield: true } }
```

The extra health is priced at the health price, like every point of health an ally receives (model.md section 8,
"Allies"). Do not encode such an item as a flat heal per trigger: it would not follow how much the champion heals.

### `manaCost`

Actualizer (`2522-…`): a genuine cost.

```ts
{ id: 'mana-cost', label: 'Empowered: abilities cost 100% more mana', grade: 'B', type: 'manaCost', isCost: true,
  percentMore: 100, uptime: { $t: 'empoweredUptime' }, requires: { usesMana: true } }
```

The engine re-runs the rotation with the higher costs; the value is zero for a champion with mana to spare and
negative for one who runs dry. Use it only for real costs the text states. Everything else is non-negative: the
engine floors every effect that is not declared a cost at zero, and `npm test` checks every effect on every item.
The costs of an active (`kind: 'active'`) are counted at no more than half of what the active gives the champion.

### `cooldownRefund`

Axiom Arc (`6696-…`): the refund scales with lethality; takedowns per fight is the tunable.

```ts
{ id: 'refund', label: 'Takedowns refund 10% (+0.25% per lethality) of the ultimate cooldown', grade: 'B', type: 'cooldownRefund',
  ability: 'ultimate', percent: { base: 10, ratios: [{ stat: 'lethality', coeff: 0.25 }] },
  trigger: { kind: 'oncePerFight', times: { $t: 'takedownsPerFight' } } }
```

`ability`: `ultimate | basic | all`; `percent` of the total cooldown per trigger, or `seconds` per trigger.

### `resource`

Doran's Ring, Drain (`1056-…`):

```ts
{ id: 'mana', label: '1 mana per second (2 for 5 s after damaging a champion)', grade: 'B', type: 'resource',
  manaRestore: { base: 1.1 }, trigger: { kind: 'perSecond', uptime: 1 } }
```

With `perSecond`, the restore runs for the whole time between fights. Worth nothing to champions without mana.
`effectiveness` (0..1) for restores that are partly wasted.

### `gold`

Cull (`1083-…`): `{ id: 'gold', …, grade: 'A', type: 'gold', flat: { $t: 'questGold' } }`. Income over time:
`perMinute` (multiplied by the scenario's minutes held). Stat-block `goldPer10` is handled by the engine; do not
repeat it.

### `utility`

Zhonya's Hourglass (`3157-…`):

```ts
{ id: 'stasis', label: 'Stasis for 2.5 s', grade: 'C', type: 'utility', kind: 'stasis', estimateGold: { $t: 'stasisGold' },
  rationale: 'Stasis denies about 2.5 s of focused damage once per fight. … about 650 health, or 1700 g at the health price … counted at about 35% …' }
```

The rationale must tie the number to something priced (health, a stat, a comparable item's residual) and say what
discount you applied and why. Always a tunable, always grade C. `appliesTo: 'melee' | 'ranged'` restricts it.
Kinds: `slow | cc | stasis | revive | spellShield | cleanse | antiHeal | antiShield | vision | range | mobility | other`.

### `ignored`

```ts
{ id: 'minions', label: 'Bonus damage to minions', grade: 'C', type: 'ignored', reason: 'Minion-only: no value in a champion fight.' }
{ id: 'slow-resist', label: '25% slow resist', grade: 'C', type: 'ignored', reason: 'Already in the stat block as slowResistPercent 25; …' }
{ id: 'stacks', label: 'Faster Energized charging', grade: 'B', type: 'ignored', reason: 'Counted inside Electrospark: its trigger charges with 15 stacks per attack instead of 6.' }
```

A reason starting with `TODO` marks the passive as not yet encoded.

## Conventions

One answer per recurring question. They are applied to every item, seeds included; `npm run data:validate` enforces
the ones marked ✔.

### Temporary move speed

- **Only inside a fight** (a burst after an active, a buff that attacking or casting keeps up): `combatOnly: true`,
  and `uptime` is the share of the *fight* it is up. The engine prices it at the permanent move speed price ×
  uptime × 0.5: the permanent price pays for map movement too, a burst in a fight gives none. It is the same 0.5 as
  in the slow yardstick below, so a 30% slow on the enemy and 30% speed on you for the same time are worth about the
  same.
  - an active with a cooldown: `uptime = duration ÷ 10 s × 90 ÷ (90 + cooldown)`, the share of fights in which it
    is ready (Mercurial Scimitar 2 s, 90 s cooldown → 0.2 × 0.5 = 0.1; Shurelya's 4 s, 75 s → 0.2; Youmuu's 6 s / 4 s,
    45 s → `{ melee: 0.4, ranged: 0.27 }`); a decaying burst counts at half its duration (Solstice Sleigh 2.5 s, 30 s
    cooldown → 0.1). A buff that follows the ultimate uses the ultimate's availability the same way (Experimental
    Hexplate: 0.8 × 0.5);
  - kept up by attacking or casting: a tunable, 0.7 by default (Black Cleaver, Trinity Force, Phage, Crimson
    Lucidity), 0.8 for mages casting constantly (Cosmic Drive);
  - tied to a Lifeline trigger: duration share × one third (Protoplasm Harness: 0.15).
- **Outside fights or permanent while a condition holds** (Youmuu's out-of-combat speed, Dead Man's Plate, Mejai's,
  jungle companions): no flag; the full price × the share of the game it is up.
- Other stats in the same effect (attack speed, magic resist, tenacity) are not touched by `combatOnly`.

Slow yardstick (utility estimates of kind `slow`): slow % × the target's move speed (about 390) × 12 g × share of
the fight × 0.5.

### Lifeline and other emergency effects ✔

Every passive in the `Lifeline` unique group uses

```ts
trigger: { kind: 'lifeline', cooldown: 90, chance: { $t: 'lifelineChance' } }, effectiveness: { $t: 'shieldUsed' }
```

with the same two tunables: `lifelineChance` 0.5 (the share of fights in which you drop below the threshold while
the fight is undecided) and the share absorbed, 0.8 (0.6 for shields that only stop magic damage: Maw, Hexdrinker).
The engine counts `chance × 90 ÷ (90 + chance × cooldown)` uses per fight (used in the first fight in which it is
ready and you drop low): one third of the fights at the 90 s Lifeline cooldown. Buffs that start when Lifeline
triggers use uptime = (their share of the remaining fight) × one third. Never "every fight, fully used".

Shields that are simply up at the start of every fight (Kaenic Rookern, Mosstomper, Bloodthirster's overheal) are
not Lifeline: `oncePerFight` with a share used.

### Buffs, heals and shields for allies

- how many: `ally` / `team` = the scenario's allies in range (2) for auras and area effects; `oneAlly` for anything
  that picks one target (Mikael's, Solstice Sleigh, Diadem of Songs). Never correct the count with an
  `effectiveness` of 0.5;
- stat buffs are priced by the engine at the stat price × the roster-mean fit of that stat (about one half for
  offensive stats, 1 for move speed). Do not add a discount of your own for "allies who do not use it";
- heals and shields count in full; put overheal and wasted shields in `effectiveness`;
- a damage amplifier for allies: give the real `appliesTo` (`magic` for Abyssal Mask) and the real uptime; the engine
  applies it to the matching share of a typical ally's damage;
- an effect that needs a heal or shield for an ally in the holder's kit carries `requires: { allyHealOrShield: true }`
  (Ardent Censer, Staff of Flowing Water, Moonstone Renewer, Echoes of Helia);
- **a buff "to you and the ally you heal or shield" is two effects**: `buff` with `beneficiary: 'self'` and
  `buff-ally` with `beneficiary: 'oneAlly'` (Ardent Censer, Staff of Flowing Water). Not `team`: the text is
  pairwise and most enchanters shield one target at a time;
- heals and shields for allies are priced at the health price per point delivered, whatever the ally. One price for
  healing: an item's heal, the holder's kit and heal and shield power all pay the same per point.

### Effects shared between items ✔

An effect that several items carry and that does not stack gets the same effect-level `uniqueGroup` on each:
`'Grievous Wounds'`, and `'Stasis'` on Zhonya's Hourglass and Seeker's Armguard. The build then counts it once and
says so in the game's words.

### Item cooldowns

A cooldown on a trigger (`periodic`, `onAbilityHit.cooldown`, `spellblade.cooldown`, `onTakeDamage.cooldown`,
`onUltimate.cooldown`) is counted like an ability cooldown: ready in `interval ÷ (interval + cooldown)` of the
fights and then used `1 + 1 ÷ (e^(cooldown ÷ fight) − 1)` times. Enter the cooldown from the bin; never correct the
count by hand. An uptime entered as a share of the fight for something behind a long cooldown must carry the
availability in its default (Actualizer, Fiendhunter Bolts, Malignance's shred) and say so in `help`.

### Stack defaults

For stacks that grow over the game, the default is the average over the scenario's 15 minutes of holding the item,
not the end state: Dark Seal 3 of 10 glory, Heartsteel 7.5 procs, Mosstomper's shield at half of its grown value.

### Grievous Wounds ✔

Kind `antiHeal`, **275 g** on every item (tunable `woundsGold`), `uniqueGroup: 'Grievous Wounds'` on the effect. 275 g
is what Executioner's Calling charges for it (800 g − 15 AD); Oblivion Orb charges 300 g, Bramble Vest 200 g. One
value, whoever applies it and however.

### Tear of the Goddess family ✔

Follow the game's item limits (stub header, `items.json` `limits`): the Tear-stage items (Tear, Manamune, Archangel's
Staff, Winter's Approach, Whispering Circlet) share the `TearItems` limit and the `Manaflow` passive group. The
transformed items are not in that limit and stack with each other, so **Awe is not a unique group**. Manaflow's
mana is a flat `stat` grant with a tunable average; Awe is a ratio grant and reads it.

### Vision

Control Ward = 75 g (its shop price) is the anchor. A Stealth Ward placed = 30 g (40% of it: it expires and disables
nothing). An enemy Stealth Ward cleared = 30 g. Count wards over the scenario's 15 minutes held and say how many in
the rationale. Short reveals of champions are fractions of a Stealth Ward.

### Grades ✔

A stat with a tunable uptime or a tunable stack count is grade **B**. Grade A is for stats that are always on and
for gold.

### Free upgrades, transformations, free items

Nothing to encode: the pipeline sets `freeUpgradeOf` / `transformOf`, `rankable: false` and a `costNote` on tier-3
boots, the support quest upgrades, the seven transform-only items and items that cost nothing. Encode what the item
does; say in `modelNotes` that the listed cost is not a purchase price.

### Reference users

The generic row of a passive is its mean over the item's reference users: the top quarter, by stat block value, of
the eligible champions. Without a hint every champion is eligible, which is wrong surprisingly often (lethality
items valued on crit marksmen, enchanter items on mid-lane mages, Cleave on ranged champions). Give the item one of
the presets in `src/hints.ts`:

```ts
import { HINT } from '../hints.ts';
…
  referenceUsers: HINT.fighterMelee,
```

`fighter`, `fighterMelee`, `adAssassin`, `mage`, `manaMage`, `apBruiser`, `apAttacker`, `tank`, `tankMelee`,
`manaTank`, `enchanter`, `support`, `manaAttacker`, `mana`. Each preset says why in one line. The presets match on
the champion's **build style** (`buildStyles`; the class in `archetypes` is only used for a kit without one).
Two more fields, to be used sparingly:

```ts
referenceUsers: { ...HINT.manaAttacker, include: ['Ezreal', 'Jayce', 'Smolder'] },   // champions always counted
referenceUsers: HINT.enchanter,                                                      // carries everyone: true
```

`include` names champions the item is known for when the stat-block ranking misses them (Muramana, Nashor's Tooth,
Frozen Heart, Liandry's Torment, Trinity Force). `everyone: true` values the item on all eligible champions instead
of the top quarter; the enchanter preset has it, so enchanter items are valued on every enchanter. The mean default
playstyle of the reference users also sets how the item's damage and survivability are weighted for other champions
(model.md section 7a), which is one more reason to get them right. Items whose stat
block already picks the right buyers (crit marksman items, on-hit items) need none. Items with no stat block, or
only move speed, are ranked by what their passives are worth to each champion. A hint only narrows who the item is
valued on; it never adds value, and it changes nothing once a champion is selected.

## Things the schema cannot say (and what to do)

- **A number that is the product of two bin values and an assumption** (stacks × per-stack): put the product in a
  tunable and explain it in `help` (Black Cleaver), or use `amount.scale` with a tunable.
- **A count per fight that is not once**: `{ kind: 'oncePerFight', times: { $t: … } }`.
- **Effects that modify another passive of the same item**: encode them inside the other effect and mark this one
  `ignored` with the reason (Statikk Shiv).
- **Stat conversions** ("gain AD equal to 2.5% of bonus health"): a `stat` effect with a ratio amount.
- **Conditional penetration / lethality** ("gain 15 lethality for 4 s"): `penetration` with `kind: 'lethality'` and an
  uptime, or a `stat` effect on `lethality`.
- **Anything about minions, monsters, structures, wards, quests**: `ignored` (vision actives may be `utility`).
- **Transform items** (Muramana, Seraph's Embrace, Fimbulwinter, …) are separate rows: encode what the transformed
  item does; the stacking journey belongs on the item it transforms from.
- **Still not expressible** (use a tunable and say so in `notes`): a heal that is a share of another effect's damage (Unending Despair), an Energized proc delivered
  by an ability (Voltaic Cyclosword), stack averages of *attack speed or on-hit* effects that follow the holder's
  attack count (Guinsoo's; resistances, penetration and shred can use `ramp`),
  a shield that only absorbs one damage type (use the 0.6 absorbed share), "has hard crowd control" or ability range
  as champion conditions (the kit data cannot answer them), enemy healing and shielding (Grievous Wounds and
  Serpent's Fang are estimates), a target's bonus health (Lord Dominik's uses a base-health curve).

Additions to the frozen schema, all optional: `damage.missingHealthAmp`, `heal.effectiveness`, `shield.effectiveness`,
`trigger energized.extraStacksPerAttack`, `trigger oncePerFight.times`, `cooldownRefund.percent` accepts an `Amount`
(seeds); `requires`, effect-level `uniqueGroup`, `isCost`, `beneficiary: 'oneAlly'`, `stat.adaptiveForce`,
`stat.combatOnly`, optional `stacks.max`, `statAmp.uptime`, `damage.secondaryTargetsOnly` / `maxTargets`,
`resource.effectiveness`, `Amount.scale`, the melee / ranged split of `Num`, triggers `lifeline`,
`onAbilityHit.perCast`, `onUltimate.requiresDamage` / `cooldown`, effect types `healingReceived` and `manaCost`,
`ItemModel.referenceUsers` (calibration pass); `ramp` on `stat.stacks` and `penetration`, effect type
`healingGiven`, hint fields `buildStyles` / `include` / `everyone` (fix round 2); for runes `damageType: 'adaptive'`,
trigger `afterHits`, target-health windows on `damage`, `damageAmp.activation`, ramp `hits: 'attacksOrAbilities'`
(rune round 1); level curves for every `Num` and `Amount.cap`, `Tunable.byStage`, holder-health windows and the
`holderMissingHealth` ratio, triggers `firstAttacksAfterCooldown` / `atFullStacks`, `afterHits.chargeUp`, ramp
`perAttack` / `perAbility`, `damageAmp.duration`, `requires.hasImmobilize` / `hasSelfShield` / `hasDash` (rune round 2;
a ratio on the holder's own missing health such as Sundered Sky's is now `holderMissingHealth`). If you need another
one, ask; do not bend an existing field.

## Sanity checks before you call an item done

1. **Read the steps** in the CLI output for the generic row and two champions who would and would not buy the item.
   Do the trigger counts look like a real fight? (Ten seconds, about 5 to 11 attacks, 2 to 10 ability casts.)
2. **Order of magnitude.** A passive on a legendary is typically worth a few hundred to about 2500 gold. Compare
   with the item's "deficit" (cost − stat gold). A passive worth several times the deficit, or more than the item
   costs, needs a second look (uptime too high, per-second amount entered as a total, a percent entered as a fraction).
3. **Units.** Ratio coefficients are fractions (`0.06`), percents in `percent` / `amount` of amplifiers and shred are
   percentage points (`6`), uptimes are 0..1.
4. **Wrong users get little.** Kraken Slayer on Karthus, Rabadon's on Riven, a mana restore on Zed should be near
   zero. If they are not, an amount is missing its ratio or its trigger.
5. **Scenario sensitivity.** `--scenario early-squishy` and `--scenario late-tank`: percent-health damage should
   grow against tanks, flat damage should matter more early.
6. **Tunables.** `--set name=min` and `--set name=max`: only the effects that reference it change, and the value at
   both ends still makes sense.
7. **Builds.** `cli.ts build <item> <another item of the same family>`: the second copy of a unique passive is
   listed under `suppressed`.
8. **No double counting** with the stat block or with another effect of the same item.
9. **Reference users.** `cli.ts refs`: would these champions buy the item?
10. `npm run data:validate` (no errors, your item gone from `--list-todo`) and `npm test`.

## Encoding runes

One file per rune and stat shard in `packages/models/src/runes/<runeId>-<kebab-name>.ts`, default-exporting a
`RuneModel` (`import type { RuneModel } from '../types.ts'`; type in `packages/engine/src/rune-types.ts`):
`{ runeId, name, reviewedPatch, textHash, tunables?, effects, modelNotes? }`. `effects` is the **same Effect union**
as item passives, so everything above applies: one effect per sentence or an `ignored` with the reason, numbers
from the bin values only, assumptions as tunables with `help`, grades, `sourceKeys`. `npm run models:stubs` creates
a stub for every rune of `data/generated/runes.json` that has no file (header: the rune's text, its bin `values` -
constants and per-level calculations, ratios, melee / ranged - and what its end-of-game `var1..3` report) holding
one `{ type: 'ignored', reason: 'TODO: not yet encoded' }`; encoding means replacing it. Do not change `runeId`,
`name` or `textHash`. `npm run data:validate` lists unencoded runes as `runes todo` (`--list-todo` names them), a
changed rune text as an error. The models are exported to `data/generated/rune-models.json` (a separate file, so
`models.json` keeps its shape). Try one: `node packages/engine/cli.ts rune Electrocute --champion Ahri [items…]
[--set tunable=value]` (the rune on its own page next to the items), `cli.ts damage Ahri --runes 8112,5008,5008,5011`.

How the engine uses them (docs/SPEC-runes.md §2): runes are free. A rune is valued like an item passive on the
champion's sheet, shown as its own gold equivalent, never added to the build's value or efficiency; generic mode
(no champion) ignores runes entirely. The page's stats are on the sheet before the items, so items are valued WITH
them (adaptive force feeding Rabadon's), and the damage calculator and the match analysis read the same encoding.

- **Stat shards and stat runes**: a `stat` effect, `uptime: 1`, grade A. Flat: `stats: { attackSpeedPercent: 10 }`,
  `stats: { health: 65 }`. Level-scaled (Health Scaling, Conqueror's adaptive force per stack): an `Amount` with
  `base` = the 18 values of the calculation's `perLevel` (index 0 = level 1); the engine reads the holder's level.
  Do not interpolate yourself: copy `perLevel`.
- **Adaptive force**: `stat` with `stats: {}` and `adaptiveForce: 9` (or an `Amount`). The engine gives ability power
  1:1 or attack damage at 0.6 per point, to whichever of bonus attack damage and ability power the holder has more
  of, the champion's adaptive type on a tie (a champion with neither: Ahri gets ability power, Zed attack damage).
  Never encode the shard's `StatGain1` (5.4 AD) and `StatGain2` (9 AP) as two stats.
- **Adaptive damage** (Electrocute, Press the Attack, Dark Harvest, Aery, Comet …): `damage` with
  `damageType: 'adaptive'` - physical or magic by the same rule as adaptive force.
- **Keystone triggers**:
  - "the Nth separate hit on a champion" - `trigger: { kind: 'afterHits', hits: N, from: 'attacksOrAbilities' | 'attacks',
    cooldown }`. Electrocute: `hits: 3, from: 'attacksOrAbilities', cooldown: 20`; Press the Attack's proc: `hits: 3,
    from: 'attacks', cooldown: 6`; Grasp of the Undying (next attack every 4 s in combat): `hits: 1, from: 'attacks',
    cooldown: 4`; Aery / Comet-like procs on any hit: `hits: 1, from: 'attacksOrAbilities'` (Comet only on abilities:
    `onAbilityHit` with its cooldown). Fight model: qualifying hits ÷ N, limited by the cooldown. Damage calculator:
    fires on the step that lands the Nth hit, once per combo with a cooldown.
  - a health window - `damage.onlyBelowTargetHealthPercent` / `onlyAboveTargetHealthPercent` (Dark Harvest: below 50,
    with `afterHits` 1 and its 35 s cooldown) and the same fields on `damageAmp` (Cut Down: above 60; Coup de Grace:
    below 40). The holder's OWN health has its own fields (below).
  - an amplifier that starts with a hit - `damageAmp` with `uptime` (the fight model's share of the fight, a tunable)
    and `activation: { afterHits, from, includesTrigger? }` for the damage calculator's combo: First Strike
    `afterHits: 1, from: 'attacksOrAbilities', includesTrigger: true`; Press the Attack's 8% `afterHits: 3, from:
    'attacks'` (after that hit). Outside the combo the calculator shows the amplifier at its `uptime` average.
  - stats that stack with hits - `stat` with `stacks: { max, ramp: { stacks, hitsPerStack, hits } }`; `hits:
    'attacksOrAbilities'` counts attacks and damaging ability casts (Conqueror: 12 stacks, 2 per hit →
    `hitsPerStack: 0.5`; its "ranged: 1 stack per attack, 2 per ability" is a second effect with `requires: { attackType:
    'ranged' }` and per-source rates `ramp: { stacks: 12, perAttack: 1, perAbility: 2, hits: 'attacksOrAbilities' }`,
    the first one `requires: { attackType: 'melee' }`). The fight model uses the average stacks over the fight; the
    damage calculator's combo stacks them hit by hit.
  - a heal "at full stacks": `heal` with `percentOfDamageDealt` and `trigger: { kind: 'atFullStacks', ramp, on }` (the
    same ramp as the stacking stat): only the damage dealt once the stacks are full counts. A heal "of damage dealt"
    with no stack condition keeps `trigger: { kind: 'always' }`.
- **Rune round 2 fields** (all optional, all also usable by items):
  - **Level curves wherever a number goes**: any `Num` may be 18 values by the holder's level (index 0 = level 1) -
    trigger cooldowns (`cooldown: [75, 72.94, …, 40]`, Guardian; Comet; First Strike's proc cooldown), `Amount.cap`
    (Aftershock's 80-150 `MaxResistCalc`), uptimes, `scale`. Copy the bin's `perLevel`; never interpolate yourself.
  - **Stage-dependent defaults**: a tunable may carry `byStage: { early, mid, late, full }` next to `default` (keep
    `default` = the mid value: UIs show it). The engine uses the preset's stage (early / mid / late / full; other
    scenarios: the preset nearest their level). Use it for counts earned over the game (souls, Legend and bounty
    stacks, Overgrowth's threshold, Conditioning's 12-minute gate, Manaflow's full band) instead of one mid-game value.
  - **The holder's own health**: `onlyBelowHolderHealthPercent` / `onlyAboveHolderHealthPercent` on any effect (Last
    Stand below 60, Absolute Focus above 70) and the ratio stat `holderMissingHealth` (Second Wind 4%, Triumph 5%).
    Fight model: the holder's health spread evenly around the role's average (CONSTANTS.HOLDER_AVG_HEALTH_BY_ROLE:
    melee fighters / tanks 45%, ranged marksmen / enchanters 75%, …; an assumption, not a tunable);
    damage calculator: all or nothing at the request's `holderHealthPercent` (default 100). No tunable needed.
  - **`trigger: { kind: 'firstAttacksAfterCooldown', attacks, cooldown }`**: the first N attacks after a cooldown (Hail of
    Blades' damage: 3 attacks, 10 s). Per fight attacks × cooldownCount, at most the fight's attacks; combo: the first N.
  - **`trigger: { kind: 'atFullStacks', ramp, on: 'attacks' | 'attacksOrAbilities' }`**: every hit once the ramp is full
    (Lethal Tempo's bolt; Conqueror's heal with `percentOfDamageDealt`).
  - **`afterHits.chargeUp`** (seconds in combat before the first proc): Grasp `{ kind: 'afterHits', hits: 1, from:
    'attacks', cooldown: 4, chargeUp: 4 }` - 2 procs in a 10 s fight, not 2.9; combo: at 4 s and 8 s.
  - **`damageAmp.duration`** (seconds once switched on, combo only): First Strike `duration: 3`.
  - **`requires: { hasImmobilize, hasSelfShield, hasDash }`**: read from the kits (`ChampionKit.hasImmobilize` …).
    Aftershock, Glacial Augment need an immobilising ability; Shield Bash a shield of the champion's own; Sudden Impact
    a dash or blink (stealth is not covered: say so). Slows are not immobilising: effects that a slow also triggers
    (Font of Life, Approach Velocity) keep their counts. The damage calculator's combo fires `onImmobilize` on the cast
    whose ability immobilises (the kit's `cc`); the fight model still counts immobilising effects by archetype.
  - **Combo clock**: the damage calculator times the combo (an attack 1 ÷ attack speed, a cast 1 s); charge-ups,
    proc cooldowns and amplifier durations run on it. A proc with a cooldown fires again once it has passed (per level
    when the cooldown is a curve); a proc carried by attacks (`from: 'attacks'`) waits for an attack.
- **Things a rune does that the model has no field for** (gold from First Strike, Treasure Hunter / bounties,
  takedown resets, souls collected over a game, ward and vision runes, out-of-combat movement): `gold` where it is
  plain income, `utility` (grade C, rationale) where it has a defensible price, else `ignored` with the reason.
  A stacking value earned over the game (Dark Harvest souls, Gathering Storm, Legend stacks) is an `Amount` with a
  tunable count (`scale` or a stack tunable), default chosen for the scenario's `minutesHeld`, documented in `help`.
- **End-of-game values**: the match analysis uses a rune's `var1..3` when `runes.json` gives the var a `meaning`
  (damage, healing, shielding, mitigated) and shows the model only where it does not. Your encoding is still the
  estimate everywhere else (the build tester, the calculator, and runes whose vars mean nothing usable), so it must
  stand on its own.
- **Sanity**: `cli.ts rune <rune> --champion <user>` and `--champion <non-user>`, and `--scenario early-bruiser` /
  `late-squishy` (level-scaled values must grow); a shard must come out at about its stats at their prices, and a
  damage keystone should be in the range of an item passive that deals similar damage per fight.
  The test "every rune model evaluates without NaN or negative values" runs every model on every champion.
