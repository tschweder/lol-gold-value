import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Liandry's Torment (6653) - legendary, 3000 g
// Stats: health 300, abilityPower 60
//
// Passive texts and bin values (data/research/sr-items.json):
//   6653#0 Torment: Damaging Abilities burn enemies for 2% max Health magic damage per second for 3 seconds.
//       BurnPercentHealthDamage (constant) value: 2, raw: 0.02, displayMultiplier: 100
//       BurnDuration (constant) value: 3
//   6653#1 Suffering: For each second in combat with enemy champions, deal 2% bonus damage, up to 6%.
//       DamageIncreasePerSecond (constant) value: 2, raw: 0.02, displayMultiplier: 100
//       DamageIncreaseMax (constant) value: 6, raw: 0.06, displayMultiplier: 100
//   hidden values: {"TickFrequency":0.5,"MonsterDamageCap":40,"MaxDamageHPThreshold":1250,"BuffCounterDuration":3,"MaxStackNumber":3}

const model: ItemModel = {
  itemId: 6653,
  name: "Liandry's Torment",
  reviewedPatch: '16.23.1',
  textHash: '07a0ac18c1f7',
  tunables: {
    sufferingAverage: { label: 'Average Suffering bonus', default: 5, min: 0, max: 6, step: 0.5, unit: '%', help: 'Ramps 2% per second in combat up to 6%. Over a 10 s fight the average is about 5%; shorter fights average less.' },
  },
  referenceUsers: { ...HINT.apBruiser, include: ['Brand', 'Zyra', 'Malzahar', 'Rumble', 'Singed', 'Teemo'] },
  passives: [
    {
      ref: '6653#0', name: 'Torment', kind: 'passive',
      effects: [
        {
          id: 'burn', label: 'Burn: 2% of max health per second for 3 s', grade: 'B', type: 'damage', damageType: 'magic',
          amount: {}, targetHealth: { stat: 'targetMaxHealth', coeff: 0.06 }, duration: 3,
          trigger: { kind: 'onAbilityHit', perTarget: true },
          notes: 'Each damaging ability refreshes the 3 s burn; the engine caps it at the length of the fight. Applies to every enemy your abilities hit.',
          sourceKeys: ['BurnPercentHealthDamage', 'BurnDuration'],
        },
      ],
    },
    {
      ref: '6653#1', name: 'Suffering', kind: 'passive',
      effects: [
        { id: 'amp', label: 'Bonus damage while in combat (up to 6%)', grade: 'B', type: 'damageAmp', percent: { $t: 'sufferingAverage' }, appliesTo: 'all', uptime: 1, sourceKeys: ['DamageIncreasePerSecond', 'DamageIncreaseMax'] },
      ],
    },
  ],
  modelNotes: 'The monster damage cap is ignored (champion fights only).',
};

export default model;
