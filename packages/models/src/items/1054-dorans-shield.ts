import type { ItemModel } from '../types.ts';

// Doran's Shield (1054) - starter, 450 g
// Stats: health 110, healthRegenFlatPerSecond 0.8
// Item limit groups: DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   1054#0 Enduring Focus: Restore 4 Health every 5 seconds. / After taking damage from a champion, restore up to 40 (melee) / 30 (ranged) Health over 8 seconds.
//       FlatHPRegenMod (constant) value: 4, raw: 0.8, displayMultiplier: 5
//       MeleeRangeSplitRegen (meleeRangedSplit) melee: [{"key":"MaxRegenAmount","kind":"constant","value":40}], ranged{0: {"key":"MaxRangeRegenAmount","kind":"constant","value":30}}
//       RegenDuration (constant) value: 8
//   1054#1 Helping Hand: Attacks deal 5 bonus physical damage to minions.
//       BonusDamageToMinions (constant) value: 5
//   hidden values: {"RangeRegenMult":0.66}

const model: ItemModel = {
  itemId: 1054,
  name: "Doran's Shield",
  reviewedPatch: '16.23.1',
  textHash: '1cc1b98f4751',
  passives: [
    {
      ref: '1054#0', name: 'Enduring Focus', kind: 'passive',
      effects: [
        { id: 'regen', label: '4 health per 5 seconds', grade: 'A', type: 'ignored', reason: 'Already in the stat block as healthRegenFlatPerSecond 0.8 (the wiki prices it there).' },
        {
          id: 'recovery', label: 'Regenerate up to 40 / 30 health after champion damage', grade: 'B', type: 'heal',
          amount: { base: 40, ranged: 30 },
          trigger: { kind: 'onTakeDamage', cooldown: 8 },
          notes: 'The heal is spread over 8 s and refreshes on new damage, so a 10 s fight gets a little more than one full heal.',
          sourceKeys: ['MaxRegenAmount', 'MaxRangeRegenAmount', 'RegenDuration'],
        },
      ],
    },
    {
      ref: '1054#1', name: 'Helping Hand', kind: 'passive',
      effects: [{ id: 'minions', label: 'Bonus damage to minions', grade: 'C', type: 'ignored', reason: 'Minion-only: no value in a champion fight.' }],
    },
  ],
};

export default model;
