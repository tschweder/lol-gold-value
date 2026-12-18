import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Abyssal Mask (8020) - legendary, 2650 g
// Stats: health 350, magicResist 45, abilityHaste 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   8020#0 Unmake: Nearby enemy champions take 12% more magic damage.
//       DamageAmp (constant) value: 12, raw: 0.12, displayMultiplier: 100
//   hidden values: {"Radius":700}

const model: ItemModel = {
  itemId: 8020,
  name: 'Abyssal Mask',
  reviewedPatch: '16.23.1',
  textHash: 'f323039f2802',
  tunables: {
    curseUptime: { label: 'Share of your magic damage that hits cursed enemies', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share', help: 'Enemy champions are cursed while within 700 units of you. A melee front-liner hits almost only cursed enemies (0.8); a holder who fights from long range, far fewer.' },
    allyCurseUptime: { label: 'Share of allied magic damage that lands on cursed enemies', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The curse reaches 700 units around you. About half of what your allies deal lands on enemies that close to you (the same share the model uses for shared armor and magic resist reduction).' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '8020#0', name: 'Unmake', kind: 'passive',
      effects: [
        {
          id: 'curse-self', label: 'Nearby enemies take 12% more magic damage (your damage)', grade: 'B', type: 'damageAmp',
          percent: 12, appliesTo: 'magic', uptime: { $t: 'curseUptime' },
          notes: 'Does not amplify the magic damage of other items on the holder (the model does not let passives amplify each other).',
          sourceKeys: ['DamageAmp', 'Radius'],
        },
        {
          id: 'curse-allies', label: 'Nearby enemies take 12% more magic damage (allied damage)', grade: 'B', type: 'damageAmp', beneficiary: 'ally',
          percent: 12, appliesTo: 'magic', uptime: { $t: 'allyCurseUptime' },
          notes: 'The engine applies the 12% to the magic share of a typical ally\'s damage (roster mean); the uptime is the share of that damage that lands on enemies inside your 700-unit curse.',
          sourceKeys: ['DamageAmp', 'Radius'],
        },
      ],
    },
  ],
};

export default model;
