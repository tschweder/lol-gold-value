import type { ItemModel } from '../types.ts';

// Quicksilver Sash (3140) - epic, 1300 g
// Stats: magicResist 30
// Item limit groups: Quicksilver (with Mercurial Scimitar)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3140#0 [active] Quicksilver (cooldown 90 s): Remove all crowd control debuffs (excluding Airborne).
//       Cooldown (constant) value: 90

const model: ItemModel = {
  itemId: 3140,
  name: 'Quicksilver Sash',
  reviewedPatch: '16.23.1',
  textHash: '41ca2a5e2990',
  tunables: {
    cleanseGold: { label: 'Value of the cleanse', default: 600, min: 0, max: 1200, step: 50, unit: 'g', help: 'Judgment call. Removes all crowd control except knock-ups once per fight; see the rationale on the effect. Worth much more against a single decisive suppression or stun, nothing against a team without hard crowd control.' },
  },
  passives: [
    {
      ref: '3140#0', name: 'Quicksilver', kind: 'active', uniqueGroup: 'Quicksilver',
      effects: [
        {
          id: 'cleanse', label: 'Remove all crowd control (except Airborne)', grade: 'C', type: 'utility', kind: 'cleanse', estimateGold: { $t: 'cleanseGold' },
          rationale: "Priced against tenacity: Mercury's Treads sell 30% tenacity for 310 g, which removes about 0.9 s of the roughly 3 s of crowd control a focused champion takes in a fight. The cleanse removes one whole effect, about 1.75 s, and also suppressions and slows that tenacity cannot shorten: 1.75 ÷ 0.9 × 310 g is about 600 g, once per fight (90 s cooldown, a fight every 90 s). Market check: the shop charges 700 g for it (1300 g − 30 magic resist at 20 g). Taken as 600 g, the same as the identical active on Mercurial Scimitar; it has to be pressed in time and does not remove knock-ups.",
          sourceKeys: ['Cooldown'],
        },
      ],
    },
  ],
};

export default model;
