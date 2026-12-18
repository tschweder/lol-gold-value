import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Zaz'Zak's Realmspike (3871) - support-quest, 400 g
// Stats: health 200, baseHealthRegenPercent 75, baseManaRegenPercent 75, goldPer10 9
// Item limit groups: GoldItems (with Scorchclaw Pup, Celestial Opposition, Solstice Sleigh, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, Dream Maker, Runic Compass, …); DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3871#0 Void Explosion (cooldown 10 s): Dealing Ability damage to a champion causes an explosion that deals 10 + 0.15 x abilityPower:total + 3% max Health magic damage.
//       Cooldown (calculation) flat: 10
//       TooltipDamage (calculation) flat: 10, ratios: [{"per":"abilityPower:total","coefficient":0.15}]
//       PercentHPDamage (constant) value: 3, raw: 0.03, displayMultiplier: 100
//   3871#1 [active] Active: Places an Invisible Stealth Ward that grants vision.
//       StealthWardCap (constant) value: 4
//   hidden values: {"IncreasedWardRange":300,"GP10":9,"MonsterDamageCap":300}

const model: ItemModel = {
  itemId: 3871,
  name: "Zaz'Zak's Realmspike",
  reviewedPatch: '16.23.1',
  textHash: '1c7278e82f0c',
  tunables: {
    wardGold: { label: 'Value of the wards placed', default: 360, min: 0, max: 900, step: 30, unit: 'g', help: 'Judgment call. About 12 Stealth Wards placed over 15 minutes (4 charges per shop visit) at 30 g each, which is 40% of a 75 g Control Ward.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '3871#0', name: 'Void Explosion', kind: 'passive',
      effects: [
        {
          id: 'explosion', label: 'Explosion: 10 + 15% AP + 3% max health magic damage every 10 s', grade: 'B', type: 'damage', damageType: 'magic', aoe: true,
          amount: { base: 10, ratios: [{ stat: 'ap', coeff: 0.15 }] },
          targetHealth: { stat: 'targetMaxHealth', coeff: 0.03 },
          trigger: { kind: 'onAbilityHit', cooldown: 10 },
          notes: 'The explosion hits every enemy in its area, each for 3% of its own max health. With a 10 s cooldown it fires once in a 10 s fight. The 300 damage cap applies to monsters only.',
          sourceKeys: ['TooltipDamage', 'PercentHPDamage', 'Cooldown'],
        },
      ],
    },
    {
      ref: '3871#1', name: 'Active', kind: 'active',
      effects: [
        {
          id: 'wards', label: 'Stealth Wards (4 charges, refilled at the shop)', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'wardGold' },
          rationale: 'Vision is outside the fight the model evaluates, so this is a market comparable. The only ward the shop sells is the Control Ward at 75 g. A Stealth Ward is invisible, but it expires and does not disable enemy wards, so it is counted at 40% of that: 30 g. The item holds 4 charges that refill at the shop; with a visit every 4 to 5 minutes and not every charge used, about 12 wards are placed in the 15 minutes the scenario holds an item: 12 × 30 g = 360 g.',
          sourceKeys: ['StealthWardCap'],
        },
      ],
    },
  ],
  modelNotes: "A free upgrade of the finished support quest item: the 400 g shown is the price of the World Atlas, so the efficiency is not a purchase decision; compare the five upgrades with each other. The gold-per-10 line and the stats are the same on all five.",
};

export default model;
