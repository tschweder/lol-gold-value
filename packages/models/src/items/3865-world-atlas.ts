import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// World Atlas (3865) - support-quest, 400 g
// Stats: baseHealthRegenPercent 50, baseManaRegenPercent 25, goldPer10 3
// Item limit groups: GoldItems (with Scorchclaw Pup, Celestial Opposition, Solstice Sleigh, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, Dream Maker, Zaz'Zak's Realmspike, …); DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3865#0 Support Quest: Earn 400 gold from this item to transform it into Runic Compass.
//       QuestGoldRequirement (constant) value: 400
//   3865#1 Shared Riches (cooldown 20 s): While near an ally champion, damage enemy champions or kill minions to gain gold.
//       ChargeCooldown (constant) value: 20
//       MaxCharges (constant) value: 3
//   hidden values: {"GP10":3,"AllyChampNearbyRadius":2000,"GoldOnHit":18,"GoldOnHitMelee":18,"ExecuteMinionGold":18,"MeleeExecutePerc":0.5,"RangedExecutePerc":0.333,"ExecuteCannonGold":20,"AllyChampNearbyRadiusMinion":1300,"FirstChargeOffset":20}

const model: ItemModel = {
  itemId: 3865,
  name: 'World Atlas',
  reviewedPatch: '16.23.1',
  textHash: '50bad1c1c41f',
  tunables: {
    sharedRichesGold: { label: 'Gold from Shared Riches', default: 130, min: 0, max: 400, step: 10, unit: 'g', help: 'The item pays exactly 400 g in total before it transforms (the quest). The gold-per-10 line already counts 270 g (3 per 10 s over the scenario\'s 15 minutes), so Shared Riches is the remaining 130 g.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '3865#0', name: 'Support Quest', kind: 'passive',
      effects: [
        { id: 'quest', label: 'Transforms into Runic Compass after 400 gold', grade: 'C', type: 'ignored', reason: 'Quest text. The 400 gold it asks for is counted on the gold-per-10 line and on Shared Riches; Runic Compass (3866) is a separate row.' },
      ],
    },
    {
      ref: '3865#1', name: 'Shared Riches', kind: 'passive',
      effects: [
        {
          id: 'gold', label: '18 gold per charge (a charge every 20 s, 3 held)', grade: 'A', type: 'gold', flat: { $t: 'sharedRichesGold' },
          notes: 'A charge is spent by damaging an enemy champion or structure, or by killing a minion, near an ally (18 gold; a cannon minion execute pays 20). At full use that is up to 54 gold a minute, so the 400 gold quest cap is what limits the total, not the charges. Counted 1:1: 400 from the quest minus what the gold-per-10 line already shows.',
          sourceKeys: ['GoldOnHit', 'GoldOnHitMelee', 'ExecuteMinionGold', 'ExecuteCannonGold', 'ChargeCooldown', 'MaxCharges', 'QuestGoldRequirement'],
        },
        { id: 'execute', label: 'Executes low minions and shares the kill gold', grade: 'C', type: 'ignored', reason: 'Minion-only: the execute (below 50% health melee / 33% ranged) and the kill gold it gives your lane partner are not a champion-fight effect; your own gold from it is inside the Shared Riches total.' },
      ],
    },
  ],
  modelNotes: 'A support starter: the first stage of the support quest. It transforms after paying 400 gold (about 6 to 8 minutes), so "held for 15 minutes" does not really happen; the row shows the 400 gold it pays in total plus its stats. The later stages (Runic Compass, Bounty of Worlds and the five upgrades) are separate rows and are not credited here. Only available to the support role.',
};

export default model;
