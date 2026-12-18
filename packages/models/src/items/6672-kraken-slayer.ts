import type { ItemModel } from '../types.ts';

// Kraken Slayer (6672) - legendary, 3000 g
// Stats: attackDamage 45, attackSpeedPercent 40, moveSpeedPercent 4
//
// Passive texts and bin values (data/research/sr-items.json):
//   6672#0 Bring It Down: Every third Attack deals 150-200 (lvl 1-18) (melee) / 120-160 (lvl 1-18) (ranged) bonus physical damage On-Hit, increased up to 262.5-350 (lvl 1-18) (melee) / 210-280 (lvl 1-18) (ranged) based on their missing Health.
//       DamageAmount (calculation) flat: byLevel[150,150,150,150,150,150,150,150,155,160,165,170,175,180,185,190,195,200], ranged{flat: byLevel[120,120,120,120,120,120,120,120,124,128,132,136,140,144,148,152,156,160]}
//       MaximumDamage (calculation) flat: byLevel[262.5,262.5,262.5,262.5,262.5,262.5,262.5,262.5,271.25,280,288.75,297.5,306.25,315,323.75,332.5,341.25,350], ranged{flat: byLevel[210,210,210,210,210,210,210,210,217,224,231,238,245,252,259,266,273,280]}
//   hidden values: {"AttackCount":3,"BuffDuration":4}

const model: ItemModel = {
  itemId: 6672,
  name: 'Kraken Slayer',
  reviewedPatch: '16.23.1',
  textHash: '2853b4ded231',
  passives: [
    {
      ref: '6672#0', name: 'Bring It Down', kind: 'passive',
      effects: [
        {
          id: 'proc', label: 'Every third attack: bonus physical damage', grade: 'B', type: 'damage', damageType: 'physical',
          amount: {
            base: [150, 150, 150, 150, 150, 150, 150, 150, 155, 160, 165, 170, 175, 180, 185, 190, 195, 200],
            ranged: [120, 120, 120, 120, 120, 120, 120, 120, 124, 128, 132, 136, 140, 144, 148, 152, 156, 160],
          },
          trigger: { kind: 'onHit', everyN: 3 },
          // MaximumDamage ÷ DamageAmount = 1.75 at every level: up to +75% at 100% missing health
          missingHealthAmp: 0.75,
          notes: 'The proc grows linearly with the target\'s missing health, up to +75%; the scenario\'s average target health decides how much of that is counted.',
          sourceKeys: ['DamageAmount', 'MaximumDamage', 'AttackCount'],
        },
      ],
    },
  ],
};

export default model;
