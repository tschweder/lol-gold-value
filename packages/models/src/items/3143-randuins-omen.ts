import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Randuin's Omen (3143) - legendary, 2700 g
// Stats: health 350, armor 75
//
// Passive texts and bin values (data/research/sr-items.json):
//   3143#0 Resilience: Receive 30% less damage from Critical Strikes.
//       PercentCritDamageReduction (constant) value: 30, raw: 0.3, displayMultiplier: 100
//   3143#1 [active] Humility (cooldown 90 s): Slow nearby enemies by 70% for 2 seconds.
//       Cooldown (constant) value: 90
//       SlowAmount (constant) value: 70, raw: 0.7, displayMultiplier: 100
//       SlowDuration (constant) value: 2
//   hidden values: {"Radius":500}

const model: ItemModel = {
  itemId: 3143,
  name: "Randuin's Omen",
  reviewedPatch: '16.23.1',
  textHash: '2a63fe3a5945',
  tunables: {
    critReduction: { label: 'Average reduction of basic-attack damage', default: 10, min: 0, max: 30, step: 1, unit: '%', help: '30% × the share of the basic-attack damage you take that comes from critical strikes. 10% = a third of it (one marksman at about 50% crit chance among your attackers). A full-crit marksman focusing you: 25 to 30%. No crit on the enemy team: 0.' },
    humilityGold: { label: 'Value of the 70% slow', default: 300, min: 0, max: 900, step: 25, unit: 'g', help: 'Judgment call. A 70% slow for 2 s on everyone within 500 units, once per fight; see the rationale on the effect.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '3143#0', name: 'Resilience', kind: 'passive',
      effects: [
        {
          id: 'crit-reduction', label: '30% less damage from critical strikes', grade: 'B', type: 'damageReduction',
          percent: { $t: 'critReduction' }, appliesTo: 'attacks', uptime: 1,
          notes: 'The scenario has no enemy crit chance, so the 30% is entered as its average effect on all basic-attack damage (the tunable). The share of incoming damage that is basic attacks comes from the scenario (physical share × 70%).',
          sourceKeys: ['PercentCritDamageReduction'],
        },
      ],
    },
    {
      ref: '3143#1', name: 'Humility', kind: 'active',
      effects: [
        {
          id: 'slow', label: 'Slow nearby enemies by 70% for 2 s', grade: 'C', type: 'utility', kind: 'slow', estimateGold: { $t: 'humilityGold' },
          rationale: 'A 70% slow on an enemy moving at about 390 is a 273 move speed swing; bought as flat move speed (12 g per point) that is about 3300 g if it were permanent. It lasts 2 s of a 10 s fight (× 0.2), once per fight (90 s cooldown, a fight every 90 s), and half of what move speed is bought for is crossing the map, which a slow does not give (× 0.5): about 330 g, rounded down to 300. That it hits everyone within 500 units is taken to offset the fights where nobody worth slowing is in range.',
          sourceKeys: ['SlowAmount', 'SlowDuration', 'Cooldown', 'Radius'],
        },
      ],
    },
  ],
  modelNotes: 'Resilience also reduces ability critical strikes (the wiki notes it applies to the whole critically striking instance); only basic attacks are counted.',
};

export default model;
