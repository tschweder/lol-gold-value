import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Celestial Opposition (3869) - support-quest, 400 g
// Stats: health 200, baseHealthRegenPercent 75, baseManaRegenPercent 75, goldPer10 9
// Item limit groups: GoldItems (with Scorchclaw Pup, Solstice Sleigh, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, Dream Maker, Zaz'Zak's Realmspike, Runic Compass, …); DoransItems (with Scorchclaw Pup, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3869#0 Blessing of the Mountain (cooldown 18 s): Reduce incoming champion damage by 35% / 25% for 2 seconds after taking damage from a champion. When the effect ends, slow nearby enemies by 50% for 1.5 seconds.
//       Cooldown (constant) value: 18
//       MeleeShieldDRPercentage (constant) value: 35, raw: 0.35, displayMultiplier: 100
//       RangedShieldDRPercentage (constant) value: 25, raw: 0.25, displayMultiplier: 100
//       ShieldLingerAfterInitiallyPopped (constant) value: 2
//       SlowAmount (constant) value: 50, raw: 0.5, displayMultiplier: 100
//       SlowDuration (constant) value: 1.5
//   3869#1 [active] Active: Places an Invisible Stealth Ward that grants vision.
//       StealthWardCap (constant) value: 4
//   hidden values: {"IncreasedWardRange":300,"GP10":9,"Radius":500}

const model: ItemModel = {
  itemId: 3869,
  name: 'Celestial Opposition',
  reviewedPatch: '16.23.1',
  textHash: '952e640fcca8',
  tunables: {
    slowGold: { label: 'Value of the shockwave slow', default: 200, min: 0, max: 600, step: 10, unit: 'g', help: 'Judgment call. A 50% slow for 1.5 s on enemies within 500 units, once per fight; see the rationale on the effect.' },
    wardGold: { label: 'Value of the wards placed', default: 360, min: 0, max: 900, step: 30, unit: 'g', help: 'Judgment call. About 12 Stealth Wards placed over 15 minutes (4 charges per shop visit) at 30 g each, which is 40% of a 75 g Control Ward.' },
    blessedUptime: { label: 'Share of the incoming damage that arrives while Blessed', default: 0.2, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: '2 s of a 10 s fight. Higher if you are hit hardest in the first seconds (burst), lower if you are poked first.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '3869#0', name: 'Blessing of the Mountain', kind: 'passive',
      effects: [
        {
          id: 'blessed', label: '35% / 25% less champion damage for 2 s after being hit', grade: 'B', type: 'damageReduction',
          percent: { melee: 35, ranged: 25 }, appliesTo: 'all', uptime: { $t: 'blessedUptime' },
          notes: 'Once per fight: the 18 s cooldown restarts whenever a champion damages you (wiki), so it only returns between fights. 35% (melee) / 25% (ranged) for 2 s of a 10 s fight; the engine lowers the damage taken by percent x uptime.',
          sourceKeys: ['MeleeShieldDRPercentage', 'RangedShieldDRPercentage', 'ShieldLingerAfterInitiallyPopped', 'Cooldown'],
        },
        {
          id: 'slow', label: 'When it ends: 50% slow for 1.5 s around you', grade: 'C', type: 'utility', kind: 'slow', estimateGold: { $t: 'slowGold' },
          rationale: 'Priced against move speed, the only priced stat a slow trades in. A 50% slow for 1.5 s is 50% for 15% of a 10 s fight: a 7.5% average move speed edge, about 490 g at the move speed price (65 g per 1%). Counted at 40% of that, 200 g: it only works during fights and against the enemies it reaches, it fires 2 s after you are first hit rather than when you choose, and it only reaches 500 units around you (which can still be more than one enemy).',
          sourceKeys: ['SlowAmount', 'SlowDuration', 'Radius'],
        },
      ],
    },
    {
      ref: '3869#1', name: 'Active', kind: 'active',
      effects: [
        {
          id: 'wards', label: 'Stealth Wards (4 charges, refilled at the shop)', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'wardGold' },
          rationale: 'Vision is outside the fight the model evaluates, so this is a market comparable. The only ward the shop sells is the Control Ward at 75 g. A Stealth Ward is invisible, but it expires and does not disable enemy wards, so it is counted at 40% of that: 30 g. The item holds 4 charges that refill at the shop; with a visit every 4 to 5 minutes and not every charge used, about 12 wards are placed in the 15 minutes the scenario holds an item: 12 × 30 g = 360 g.',
          sourceKeys: ['StealthWardCap'],
        },
      ],
    },
  ],
  modelNotes: 'A free upgrade of the finished support quest item: the 400 g shown is the price of the World Atlas, so the efficiency is not a purchase decision; compare the five upgrades with each other. The gold-per-10 line and the stats are the same on all five.',
};

export default model;
