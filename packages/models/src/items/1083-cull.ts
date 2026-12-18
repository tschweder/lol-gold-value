import type { ItemModel } from '../types.ts';

// Cull (1083) - starter, 450 g
// Stats: attackDamage 7
//
// Passive texts and bin values (data/research/sr-items.json):
//   1083#0 Reap: Restore 3 Health On-Hit. / Killing minions grants 1 gold, up to 100. Reaching the limit grants another 350 gold.
//       OnHitHeal (constant) value: 3
//       MinionKillGold (constant) value: 1
//       MinionKillThreshold (constant) value: 100
//       CompleteGold (constant) value: 350

const model: ItemModel = {
  itemId: 1083,
  name: 'Cull',
  reviewedPatch: '16.23.1',
  textHash: '06c17ec9aa60',
  tunables: {
    questGold: { label: 'Gold collected from Reap', default: 450, min: 0, max: 450, step: 25, unit: 'g', help: '100 minion kills pay 1 gold each plus a 350 gold bonus at 100: 450 gold when you finish the quest.' },
  },
  passives: [
    {
      ref: '1083#0', name: 'Reap', kind: 'passive',
      effects: [
        { id: 'heal', label: '3 health on hit', grade: 'B', type: 'heal', amount: { base: 3 }, trigger: { kind: 'onHit' }, sourceKeys: ['OnHitHeal'] },
        { id: 'gold', label: '1 gold per minion, 350 bonus at 100', grade: 'A', type: 'gold', flat: { $t: 'questGold' },
          notes: 'Counted 1:1 like the wiki does for Cull. The tunable is the gold you actually collect (100 + 350 when the quest completes).',
          sourceKeys: ['MinionKillGold', 'MinionKillThreshold', 'CompleteGold'] },
      ],
    },
  ],
};

export default model;
