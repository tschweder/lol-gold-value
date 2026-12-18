import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Shadowflame (4645) - legendary, 3200 g
// Stats: abilityPower 110, magicPenFlat 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   4645#0 Cinderbloom: Magic and true damage Critically Strike enemies below 40% Health, dealing 20% increased damage.
//       HealthThreshold (constant) value: 40, raw: 0.4, displayMultiplier: 100
//       SpellItemDamageAmp (constant) value: 20, raw: 0.2, displayMultiplier: 100
//   hidden values: {"DamageOverTimeAmp":0.2}

const model: ItemModel = {
  itemId: 4645,
  name: 'Shadowflame',
  reviewedPatch: '16.23.1',
  textHash: '2d50c76f6dd6',
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '4645#0', name: 'Cinderbloom', kind: 'passive',
      effects: [
        {
          id: 'crit', label: '20% more magic damage to enemies below 40% health', grade: 'B', type: 'damageAmp',
          percent: 20, appliesTo: 'magic', uptime: 1, onlyBelowTargetHealthPercent: 40,
          notes: 'The text also covers true damage; the schema can amplify magic damage or all damage but not "magic and true", so true damage is left out (a small understatement for champions with true damage). Other items\' procs are not amplified either.',
          sourceKeys: ['SpellItemDamageAmp', 'HealthThreshold'],
        },
      ],
    },
  ],
  modelNotes: 'The interaction with critical strike damage modifiers (the 20% grows with Infinity Edge, shrinks against Randuin\'s Omen) is not modelled.',
};

export default model;
