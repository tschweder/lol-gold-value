import type { ItemModel } from '../types.ts';

// Elixir of Iron (2138) - consumable, 500 g
// Stats: none
//
// Passive texts and bin values (data/research/sr-items.json):
//   2138#0 [active] Consume: Grants 300 Health, 25% Tenacity and increased size for 3 minutes. While active, you leave a path behind that boosts allied champions' Move Speed by 15%.
//       Effect1Amount (constant) value: 300
//       Effect2Amount (constant) value: 25, raw: 0.25, displayMultiplier: 100
//       Effect3Amount (constant) value: 3
//       Effect4Amount (constant) value: 15, raw: 0.15, displayMultiplier: 100
//   hidden values: {"RequiredLevel":9,"TOOLTIPMinimumCost":600,"TOOLTIPReductionPerPink":75}

const model: ItemModel = {
  itemId: 2138,
  name: 'Elixir of Iron',
  reviewedPatch: '16.23.1',
  textHash: '9afc0ca57eee',
  tunables: {
    elixirUptime: { label: 'Share of the time the elixir is active', default: 0.2, min: 0, max: 1, step: 0.05, unit: 'share of time', help: 'An elixir lasts 3 minutes; the scenario holds an item for 15 minutes, so one elixir is active 20% of that time. Set 1 to see its value while it is running.' },
    trailUptime: { label: 'Share of the time an ally is in your trail', default: 0.04, min: 0, max: 0.5, step: 0.01, unit: 'share of time', help: '20% elixir uptime × about 20% of that time with an ally actually walking in the path behind you.' },
  },
  passives: [
    {
      ref: '2138#0', name: 'Consume', kind: 'active',
      effects: [
        {
          id: 'stats', label: '300 health and 25% tenacity for 3 minutes', grade: 'B', type: 'stat',
          stats: { health: 300, tenacityPercent: 25 }, uptime: { $t: 'elixirUptime' },
          notes: 'A 3-minute buff valued as its share of the 15 minutes the scenario holds an item.',
          sourceKeys: ['Effect1Amount', 'Effect2Amount', 'Effect3Amount'],
        },
        { id: 'size', label: 'Increased size', grade: 'C', type: 'ignored', reason: 'Cosmetic (a larger model and hitbox); no gold value.' },
        {
          id: 'trail', label: "Path that gives allied champions 15% move speed", grade: 'B', type: 'stat', beneficiary: 'ally',
          stats: { moveSpeedPercent: 15 }, uptime: { $t: 'trailUptime' },
          notes: 'Only allies who walk in the path behind you are sped up, and only while the elixir runs. Allies are the scenario\'s "allies affected", priced at the plain move speed price.',
          sourceKeys: ['Effect4Amount'],
        },
      ],
    },
  ],
  modelNotes: 'Requires level 9. An elixir is temporary: the default counts 3 of the 15 minutes an item is held. In practice elixirs are bought with spare gold at full build and renewed, which the uptime slider can express. Only one elixir can be active.',
};

export default model;
