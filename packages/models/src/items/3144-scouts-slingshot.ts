import type { ItemModel } from '../types.ts';

// Scout's Slingshot (3144) - epic, 600 g
// Stats: attackSpeedPercent 20
//
// Passive texts and bin values (data/research/sr-items.json):
//   3144#0 Bullseye (cooldown 40 s): Damaging a champion deals 40 bonus magic damage. / Attacks reduce this cooldown by 1 second.
//       Cooldown (constant) value: 40
//       DamageAmount (calculation) flat: 40

const model: ItemModel = {
  itemId: 3144,
  name: "Scout's Slingshot",
  reviewedPatch: '16.23.1',
  textHash: '272a5c5915fa',
  passives: [
    {
      ref: '3144#0', name: 'Bullseye', kind: 'passive',
      effects: [
        {
          id: 'proc', label: '40 magic damage on damaging a champion (40 s cooldown)', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: 40 },
          trigger: { kind: 'oncePerFight' },
          notes: 'Once per fight: every attack (minions included) takes 1 s off the 40 s cooldown, so it is ready when the fight starts, and it does not come back within 10 s.',
          sourceKeys: ['DamageAmount', 'Cooldown'],
        },
        {
          id: 'cooldown-on-attack', label: 'Attacks reduce the cooldown by 1 s', grade: 'B', type: 'ignored',
          reason: 'Counted inside the proc: even with fifteen attacks the 40 s cooldown does not finish during a 10 s fight, so this only makes sure it is ready for every fight, which the proc already assumes. In lane it means more procs while trading and last-hitting; lane trading is outside the fight model.',
        },
      ],
    },
  ],
};

export default model;
