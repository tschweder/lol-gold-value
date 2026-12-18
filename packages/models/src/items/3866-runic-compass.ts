import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Runic Compass (3866) - support-quest, 400 g
// Stats: health 60, baseHealthRegenPercent 75, baseManaRegenPercent 50, goldPer10 5
// Item limit groups: GoldItems (with Scorchclaw Pup, Celestial Opposition, Solstice Sleigh, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, Dream Maker, Zaz'Zak's Realmspike, …); DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3866#0 Support Quest: Earn 800 gold from this item to transform it into Bounty of Worlds.
//       QuestGoldRequirement (constant) value: 800
//   3866#1 Shared Riches (cooldown 20 s): While near an ally champion, damage enemy champions or kill minions to gain gold.
//       ChargeCooldown (constant) value: 20
//       MaxCharges (constant) value: 3
//   3866#2 [active] Active: Places an Invisible Stealth Ward that grants vision.
//       StealthWardCap (constant) value: 3
//   hidden values: {"GP10":5,"AllyChampNearbyRadius":2000,"GoldOnHit":21,"GoldOnHitMelee":21,"ExecuteMinionGold":21,"MeleeExecutePerc":0.5,"RangedExecutePerc":0.333,"ExecuteCannonGold":28,"AllyChampNearbyRadiusMinion":1300}

const model: ItemModel = {
  itemId: 3866,
  name: 'Runic Compass',
  reviewedPatch: '16.23.1',
  textHash: '228144c18c9b',
  tunables: {
    sharedRichesGold: { label: 'Gold from Shared Riches', default: 350, min: 0, max: 800, step: 10, unit: 'g', help: 'This stage pays exactly 800 g in total before it transforms (the quest). The gold-per-10 line already counts 450 g (5 per 10 s over the scenario\'s 15 minutes), so Shared Riches is the remaining 350 g.' },
    wardGold: { label: 'Value of the wards placed', default: 270, min: 0, max: 900, step: 30, unit: 'g', help: 'Judgment call. About 9 Stealth Wards placed over 15 minutes (3 charges per shop visit) at 30 g each, which is 40% of a 75 g Control Ward.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '3866#0', name: 'Support Quest', kind: 'passive',
      effects: [
        { id: 'quest', label: 'Transforms into Bounty of Worlds after 800 gold', grade: 'C', type: 'ignored', reason: 'Quest text. The 800 gold it asks for is counted on the gold-per-10 line and on Shared Riches; Bounty of Worlds (3867) is a separate row.' },
      ],
    },
    {
      ref: '3866#1', name: 'Shared Riches', kind: 'passive',
      effects: [
        {
          id: 'gold', label: '21 gold per charge (a charge every 20 s, 3 held)', grade: 'A', type: 'gold', flat: { $t: 'sharedRichesGold' },
          notes: 'A charge is spent by damaging an enemy champion or structure, or by killing a minion, near an ally (21 gold; a cannon minion execute pays 28). At full use that is up to 63 gold a minute, so the 800 gold quest cap is what limits the total, not the charges. Counted 1:1: 800 from the quest minus what the gold-per-10 line already shows.',
          sourceKeys: ['GoldOnHit', 'GoldOnHitMelee', 'ExecuteMinionGold', 'ExecuteCannonGold', 'ChargeCooldown', 'MaxCharges', 'QuestGoldRequirement'],
        },
        { id: 'execute', label: 'Executes low minions and shares the kill gold', grade: 'C', type: 'ignored', reason: 'Minion-only: the execute (below 50% health melee / 33% ranged) and the kill gold it gives your lane partner are not a champion-fight effect; your own gold from it is inside the Shared Riches total.' },
      ],
    },
    {
      ref: '3866#2', name: 'Active', kind: 'active',
      effects: [
        {
          id: 'wards', label: 'Stealth Wards (3 charges, refilled at the shop)', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'wardGold' },
          rationale: 'Vision is outside the fight the model evaluates, so this is a market comparable. The only ward the shop sells is the Control Ward at 75 g. A Stealth Ward is invisible, but it expires and does not disable enemy wards, so it is counted at 40% of that: 30 g. The item holds 3 charges that refill at the shop; with a visit every 4 to 5 minutes and not every charge used, about 9 wards are placed in the 15 minutes the scenario holds an item: 9 × 30 g = 270 g.',
          sourceKeys: ['StealthWardCap'],
        },
      ],
    },
  ],
  modelNotes: 'The second stage of the support quest: not sold in the shop (World Atlas transforms into it), so the 400 g shown is the price of the World Atlas and the efficiency is not a purchase decision. The row shows the 800 gold this stage pays in total, its stats and its wards. The later stages are separate rows.',
};

export default model;
