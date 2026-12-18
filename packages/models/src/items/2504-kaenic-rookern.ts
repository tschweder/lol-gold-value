import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Kaenic Rookern (2504) - legendary, 2900 g
// Stats: health 400, magicResist 80, baseHealthRegenPercent 100
//
// Passive texts and bin values (data/research/sr-items.json):
//   2504#0 Magebane: After not taking magic damage for 15 seconds, gain a 0.15 x maxHealth:total magic shield.
//       OutOfCombatDuration (constant) value: 15
//       ShieldCalc (calculation) flat: 0, ratios: [{"per":"maxHealth:total","coefficient":0.15}]

const model: ItemModel = {
  itemId: 2504,
  name: 'Kaenic Rookern',
  reviewedPatch: '16.23.1',
  textHash: 'b3c8bfc726fa',
  tunables: {
    magicShieldUsed: { label: 'Share of the magic shield used', default: 0.9, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The shield only absorbs magic damage. Against any team with a mage it is used up in every fight (0.9); against an all-physical team it does nothing (0).' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '2504#0', name: 'Magebane', kind: 'passive',
      effects: [
        {
          id: 'magic-shield', label: 'Magic shield: 15% of maximum health', grade: 'B', type: 'shield',
          amount: { ratios: [{ stat: 'maxHealth', coeff: 0.15 }] },
          trigger: { kind: 'oncePerFight' },
          effectiveness: { $t: 'magicShieldUsed' },
          notes: 'Up at the start of every fight (15 s without magic damage is far shorter than the time between fights) and lasts until destroyed. It blocks magic damage only; as long as the fight contains enough magic damage to break it, that is worth the same effective health as an ordinary shield.',
          sourceKeys: ['ShieldCalc', 'OutOfCombatDuration'],
        },
      ],
    },
  ],
  modelNotes: 'Poke absorbed between fights (the shield re-forms 15 s after the last magic damage) is not modelled.',
};

export default model;
