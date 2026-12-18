import type { ItemModel } from '../types.ts';

// Doran's Ring (1056) - starter, 400 g
// Stats: health 90, abilityPower 18
// Item limit groups: DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   1056#0 Drain: Restore 1 Mana every second, increased to 2 Mana per second for 5 seconds after dealing damage to an enemy champion. If you can't gain Mana, heal for 45% of this value instead.
//       ManaRestorePerSecond (constant) value: 1
//       ManaRestorePerSecondUpgraded (constant) value: 2
//       UpgradeDuration (constant) value: 5
//       ManaToHealthConversion (constant) value: 45, raw: 0.45, displayMultiplier: 100
//   1056#1 Helping Hand: Attacks deal 5 bonus physical damage to minions.
//       BonusDamage (constant) value: 5
//   hidden values: {"HealthRestorePerSecond":0.55}

const model: ItemModel = {
  itemId: 1056,
  name: "Doran's Ring",
  reviewedPatch: '16.23.1',
  textHash: 'c03a2bb2b4f3',
  passives: [
    {
      ref: '1056#0', name: 'Drain', kind: 'passive',
      effects: [
        {
          id: 'mana', label: '1 mana per second (2 for 5 s after damaging a champion)', grade: 'B', type: 'resource',
          manaRestore: { base: 1.1 },
          trigger: { kind: 'perSecond', uptime: 1 },
          notes: '1 mana per second all the time, plus 1 more for about 10% of the time (5 s windows after champion damage). Champions without mana get the heal on the next line instead.',
          sourceKeys: ['ManaRestorePerSecond', 'ManaRestorePerSecondUpgraded', 'UpgradeDuration'],
        },
        {
          id: 'heal-instead', label: 'Without mana: heal for 45% of that value instead', grade: 'B', type: 'stat',
          // 45% (ManaToHealthConversion) of the 1.1 mana per second above = 0.495 health per second, all the time
          stats: { healthRegenFlatPerSecond: 0.495 }, uptime: 1,
          requires: { usesMana: false },
          notes: 'Only for champions that cannot gain mana (energy, no resource): 45% of the 1.1 mana per second as health, priced like flat health regeneration. The hidden game value HealthRestorePerSecond (0.55) differs from the tooltip constant (45%); the tooltip constant is used.',
          sourceKeys: ['ManaToHealthConversion', 'ManaRestorePerSecond', 'ManaRestorePerSecondUpgraded'],
        },
      ],
    },
    {
      ref: '1056#1', name: 'Helping Hand', kind: 'passive',
      effects: [{ id: 'minions', label: 'Bonus damage to minions', grade: 'C', type: 'ignored', reason: 'Minion-only: no value in a champion fight.' }],
    },
  ],
};

export default model;
