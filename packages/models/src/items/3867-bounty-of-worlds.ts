import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Bounty of Worlds (3867) - support-quest, 400 g
// Stats: health 200, baseHealthRegenPercent 75, baseManaRegenPercent 75, goldPer10 5
// Item limit groups: GoldItems (with Scorchclaw Pup, Celestial Opposition, Solstice Sleigh, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, Dream Maker, Zaz'Zak's Realmspike, …); DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3867#0 Upgrade: This item can be upgraded into Bloodsong, Celestial Opposition, Dream Maker, Zaz'Zak's Realmspike, or Solstice Sleigh for free.
//   3867#1 [active] Active: Places an Invisible Stealth Ward that grants vision.
//       StealthWardCap (constant) value: 4
//   hidden values: {"IncreasedWardRange":300,"GP10":5}

const model: ItemModel = {
  itemId: 3867,
  name: 'Bounty of Worlds',
  reviewedPatch: '16.23.1',
  textHash: '7632dd53959f',
  tunables: {
    wardGold: { label: 'Value of the wards placed', default: 360, min: 0, max: 900, step: 30, unit: 'g', help: 'Judgment call. About 12 Stealth Wards placed over 15 minutes (4 charges per shop visit) at 30 g each, which is 40% of a 75 g Control Ward.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '3867#0', name: 'Upgrade', kind: 'passive',
      effects: [
        { id: 'upgrade', label: 'Free upgrade into one of five support items', grade: 'C', type: 'ignored', reason: "Quest text: the free upgrade is a choice between Bloodsong, Celestial Opposition, Dream Maker, Solstice Sleigh and Zaz'Zak's Realmspike, which are separate rows with their own passives." },
      ],
    },
    {
      ref: '3867#1', name: 'Active', kind: 'active',
      effects: [
        {
          id: 'wards', label: 'Stealth Wards (4 charges, refilled at the shop)', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'wardGold' },
          rationale: 'Vision is outside the fight the model evaluates, so this is a market comparable. The only ward the shop sells is the Control Ward at 75 g. A Stealth Ward is invisible, but it expires and does not disable enemy wards, so it is counted at 40% of that: 30 g. The item holds 4 charges that refill at the shop; with a visit every 4 to 5 minutes and not every charge used, about 12 wards are placed in the 15 minutes the scenario holds an item: 12 × 30 g = 360 g.',
          sourceKeys: ['StealthWardCap'],
        },
      ],
    },
  ],
  modelNotes: 'The finished support quest item before you pick an upgrade: not sold in the shop, and normally upgraded for free the moment it appears, so the 400 g shown is the price of the World Atlas and "held for 15 minutes" does not happen (the gold-per-10 line still counts 15 minutes). Compare the five upgrade rows instead.',
};

export default model;
