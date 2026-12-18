import type { RuneModel } from '../types.ts';

// Approach Velocity (8410) - Inspiration, row 3
//
// Text (data/generated/runes.json):
//   Gain 7.5% Move Speed towards nearby enemy champions that are movement impaired. This bonus is increased to 15% Move Speed for any enemy champion that you impair.
//   Activation Range for CC from allies: 1000
//
// Bin values:
//   MovementSpeedPercentBonus (constant) value: 0.15
//   ActivationDistance (constant) value: 1000
//
// End-of-game stats: var1 = Time Spent Hasted (time)

const model: RuneModel = {
  runeId: 8410,
  name: 'Approach Velocity',
  reviewedPatch: '16.23.1',
  textHash: 'a9af34e559cd',
  tunables: {
    ownImpairUptime: { label: 'Time chasing enemies you impaired', default: 0.15, min: 0, max: 0.5, step: 0.05, unit: 'share of fight', help: 'Share of the fight you move toward an enemy you slowed or immobilised (15% move speed). Champions without slows or hard crowd control: 0.' },
    allyImpairUptime: { label: 'Time chasing enemies your allies impaired', default: 0.15, min: 0, max: 0.5, step: 0.05, unit: 'share of fight', help: 'Share of the fight you move toward an impaired enemy within 1000 units (7.5% move speed).' },
  },
  effects: [
    { id: 'own', label: '15% move speed toward enemies you impair', grade: 'B', type: 'stat', stats: { moveSpeedPercent: 15 }, uptime: { $t: 'ownImpairUptime' }, combatOnly: true, sourceKeys: ['MovementSpeedPercentBonus'] },
    { id: 'allies', label: '7.5% move speed toward impaired enemies near you', grade: 'B', type: 'stat', stats: { moveSpeedPercent: 7.5 }, uptime: { $t: 'allyImpairUptime' }, combatOnly: true, sourceKeys: ['MovementSpeedPercentBonus', 'ActivationDistance'], notes: 'The 7.5% is half the bin\'s 15% (MovementSpeedPercentBonus), as the tooltip says.' },
  ],
  modelNotes: 'The kit data cannot say who has slows or crowd control, so champions without them still get the defaults.',
};

export default model;
