import type { ItemModel } from '../types.ts';

// Elixir of Wrath (2140) - consumable, 500 g
// Stats: none
//
// Passive texts and bin values (data/research/sr-items.json):
//   2140#0 [active] Consume: Grants 30 Attack Damage and 12% Physical Vamp against champions for 3 minutes.
//       Effect2Amount (constant) value: 30
//       Effect3Amount (constant) value: 12, raw: 0.12, displayMultiplier: 100
//       Effect4Amount (constant) value: 3
//   hidden values: {"RequiredLevel":9}

const model: ItemModel = {
  itemId: 2140,
  name: 'Elixir of Wrath',
  reviewedPatch: '16.23.1',
  textHash: '73a3cd00de5f',
  tunables: {
    elixirUptime: { label: 'Share of the time the elixir is active', default: 0.2, min: 0, max: 1, step: 0.05, unit: 'share of time', help: 'An elixir lasts 3 minutes; the scenario holds an item for 15 minutes, so one elixir is active 20% of that time. Set 1 to see its value while it is running.' },
  },
  passives: [
    {
      ref: '2140#0', name: 'Consume', kind: 'active',
      effects: [
        {
          id: 'stats', label: '30 attack damage and 12% physical vamp for 3 minutes', grade: 'B', type: 'stat',
          stats: { attackDamage: 30, physicalVampPercent: 12 }, uptime: { $t: 'elixirUptime' },
          notes: 'A 3-minute buff valued as its share of the 15 minutes the scenario holds an item. The vamp only works against champions and heals 33% as much from area damage (wiki); the model applies it to all physical damage in the fight.',
          sourceKeys: ['Effect2Amount', 'Effect3Amount', 'Effect4Amount'],
        },
      ],
    },
  ],
  modelNotes: 'Requires level 9. An elixir is temporary: the default counts 3 of the 15 minutes an item is held. In practice elixirs are bought with spare gold at full build and renewed, which the uptime slider can express. Only one elixir can be active.',
};

export default model;
