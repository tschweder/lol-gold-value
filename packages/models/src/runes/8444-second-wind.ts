import type { RuneModel } from '../types.ts';

// Second Wind (8444) - Resolve, row 2
//
// Text (data/generated/runes.json):
//   After taking damage from an enemy champion, heal for 4% of your missing health over 10s.
//
// Bin values:
//   RegenSeconds (constant) value: 10
//   RegenPercentMax (constant) value: 0.04
//   RegenFlat (constant) value: 0
//
// End-of-game stats: var1 = Total Healing (healing)

const model: RuneModel = {
  runeId: 8444,
  name: 'Second Wind',
  reviewedPatch: '16.23.1',
  textHash: '07fccae41ae6',
  tunables: {
    laneSustainGold: { label: 'Value of the sustain between fights', default: 100, min: 0, max: 400, step: 25, unit: 'g', help: 'Judgment call. The heal outside fights, mostly against poke in lane; see the rationale on the effect.' },
  },
  effects: [
    {
      id: 'regen', label: 'After champion damage: heal 4% of missing health over 10 s', grade: 'B', type: 'heal',
      amount: { ratios: [{ stat: 'holderMissingHealth', coeff: 0.04 }] },
      trigger: { kind: 'oncePerFight' },
      notes: 'Missing health is the engine\'s fight average (the holder\'s health spread evenly around 50%). One 10 s heal fits in the 10 s fight.',
      sourceKeys: ['RegenPercentMax', 'RegenSeconds', 'RegenFlat'],
    },
    {
      id: 'lane-sustain', label: 'Sustain against poke between fights', grade: 'C', type: 'utility', kind: 'other', estimateGold: { $t: 'laneSustainGold' },
      rationale: 'Priced against health regeneration (180 g per 1 health per second). At 600 missing health the rune returns 24 health every 10 s you are poked, 2.4 health per second; poked about a third of the laning phase that averages 0.8 health per second, about 145 g, and the laning phase is roughly the first two thirds of the scenario\'s game: about 100 g.',
      sourceKeys: ['RegenPercentMax', 'RegenSeconds'],
    },
  ],
};

export default model;
