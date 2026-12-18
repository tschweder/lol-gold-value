import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Bloodletter's Curse (8010) - legendary, 2900 g
// Stats: health 400, abilityPower 65, abilityHaste 15
// Item limit groups: VoidPen (with Terminus, Cryptbloom, Blighting Jewel, Void Staff)
//
// Passive texts and bin values (data/research/sr-items.json):
//   8010#0 Vile Decay: Dealing magic damage with abilities or passives to champions reduces their Magic Resist by 7.5% for 6 seconds. (Stacks 4 times).
//       ShredPerStack (constant) value: 7.5, raw: 0.075, displayMultiplier: 100
//       DebuffDuration (constant) value: 6
//       MaxStacks (constant) value: 4
//   hidden values: {"InternalCD":0.3}

const model: ItemModel = {
  itemId: 8010,
  name: "Bloodletter's Curse",
  reviewedPatch: '16.23.1',
  textHash: 'af8467e7da9c',
  tunables: {
    decayShred: { label: 'Average magic resist reduction from Vile Decay', default: 22.5, min: 0, max: 30, step: 7.5, unit: '%', help: '7.5% per stack, 4 stacks max, each lasting 6 s; one stack per magic damage instance (at most one every 0.3 s per target). 22.5% = three stacks on average over the fight. Damage over time reaches 30% within two seconds; a single burst rotation barely benefits.' },
  },
  referenceUsers: HINT.apBruiser,
  passives: [
    {
      ref: '8010#0', name: 'Vile Decay', kind: 'passive',
      effects: [
        {
          id: 'shred', label: 'Magic resist reduction, 7.5% per stack up to 30%', grade: 'B', type: 'penetration', kind: 'mrShredPercent',
          amount: { $t: 'decayShred' }, uptime: 1, sharedWithAllies: true,
          notes: 'The reduction also helps allies dealing magic damage to the same target. Each hit only benefits from the stacks already applied, which is part of why the default is below the cap.',
          sourceKeys: ['ShredPerStack', 'MaxStacks', 'DebuffDuration'],
        },
      ],
    },
  ],
};

export default model;
