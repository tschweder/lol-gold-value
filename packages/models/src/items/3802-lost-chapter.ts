import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Lost Chapter (3802) - epic, 1200 g
// Stats: mana 300, abilityPower 40, abilityHaste 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   3802#0 Enlighten: Levelling up restores 20% max Mana over 3 seconds.
//       ManaRestorePercent (constant) value: 20, raw: 0.2, displayMultiplier: 100
//       RestorationDuration (constant) value: 3

const model: ItemModel = {
  itemId: 3802,
  name: 'Lost Chapter',
  reviewedPatch: '16.23.1',
  textHash: '10d1437738a1',
  tunables: {
    levelUpsPerCycle: { label: 'Level-ups per 90 s', default: 0.75, min: 0, max: 1.5, step: 0.05, unit: 'per fight cycle', help: 'How often you level up. In lane and in the mid game a level takes about two minutes, so 0.75 per 90 s. Zero at level 18.' },
  },
  referenceUsers: HINT.manaMage,
  passives: [
    {
      ref: '3802#0', name: 'Enlighten', kind: 'passive',
      effects: [
        {
          id: 'mana', label: 'Levelling up restores 20% of maximum mana', grade: 'B', type: 'resource',
          manaRestore: { ratios: [{ stat: 'maxMana', coeff: 0.2 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'levelUpsPerCycle' } },
          notes: 'Maximum mana includes the item\'s own 300. Priced as the maximum mana that would supply the same mana per fight; nothing for champions without mana. Restored over 3 s, counted in full.',
          sourceKeys: ['ManaRestorePercent', 'RestorationDuration'],
        },
      ],
    },
  ],
};

export default model;
