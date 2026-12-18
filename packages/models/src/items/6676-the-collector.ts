import type { ItemModel } from '../types.ts';

// The Collector (6676) - legendary, 3000 g
// Stats: attackDamage 50, critChancePercent 25, lethality 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   6676#0 Death: Your damage executes champions that are below 5% Health.
//       ExecuteThreshold (constant) value: 5, raw: 0.05, displayMultiplier: 100
//   6676#1 Taxes: Champion kills grant 25 bonus gold.
//       GoldAmount (constant) value: 25
//   hidden values: {"LethalityAmount":10}

const model: ItemModel = {
  itemId: 6676,
  name: 'The Collector',
  reviewedPatch: '16.23.1',
  textHash: '40d8d3cabcd6',
  tunables: {
    executesPerFight: { label: 'Executes per fight', default: 0.75, min: 0, max: 5, step: 0.25, unit: 'executes', help: 'Enemy champions per fight that your own damage brings below 5% health. Each one dies with up to 5% of its health left, which is damage you did not have to deal.' },
    taxesGold: { label: 'Gold collected from Taxes', default: 150, min: 0, max: 500, step: 25, unit: 'g', help: '25 gold per champion kill (kills, not assists). 150 = six kills while you own the item.' },
  },
  passives: [
    {
      ref: '6676#0', name: 'Death', kind: 'passive',
      effects: [
        {
          id: 'execute', label: 'Execute champions below 5% health', grade: 'B', type: 'damage', damageType: 'true',
          amount: {}, targetHealth: { stat: 'targetMaxHealth', coeff: 0.05 },
          trigger: { kind: 'oncePerFight', times: { $t: 'executesPerFight' } },
          notes: 'Counted as 5% of the target\'s max health of true damage per execute: on average that is the damage an execute saves, sometimes the whole 5%, sometimes nothing because the hit would have killed anyway.',
          sourceKeys: ['ExecuteThreshold'],
        },
      ],
    },
    {
      ref: '6676#1', name: 'Taxes', kind: 'passive',
      effects: [
        {
          id: 'gold', label: '25 gold per champion kill', grade: 'B', type: 'gold', flat: { $t: 'taxesGold' },
          notes: 'Counted 1:1 as gold. The tunable is the gold you actually collect: 25 × your kills while you own the item.',
          sourceKeys: ['GoldAmount'],
        },
      ],
    },
  ],
};

export default model;
