import type { RuneModel } from '../types.ts';

// Revitalize (8453) - Resolve, row 3
//
// Text (data/generated/runes.json):
//   Gain 5% Heal and Shield Power.
//   Heals and shields you cast or receive are 10% stronger on targets below 40% health.
//
// Bin values:
//   HealShieldPower (constant) value: 0.05
//   HealthCutOff (constant) value: 40
//   ExtraAmp (constant) value: 10
//
// End-of-game stats: var1 = Bonus Healing (healing); var2 = Bonus Shielding (shielding)

const model: RuneModel = {
  runeId: 8453,
  name: 'Revitalize',
  reviewedPatch: '16.23.1',
  textHash: '701637b51cd9',
  tunables: {
    lowHealthShare: { label: 'Share of healing and shielding on targets below 40% health', default: 0.35, min: 0, max: 1, step: 0.05, unit: 'share', help: 'Heals and shields tend to be used on hurt targets: about a third of them land on targets below 40% health. Higher for emergency heals, lower for shields cast at the start of a fight.' },
  },
  effects: [
    { id: 'hsp', label: '5% heal and shield power', grade: 'A', type: 'stat', stats: { healShieldPowerPercent: 5 }, uptime: 1, sourceKeys: ['HealShieldPower'] },
    {
      id: 'low-health-received', label: 'Heals and shields on you are 10% stronger below 40% health', grade: 'B', type: 'healingReceived',
      percent: 10, uptime: { $t: 'lowHealthShare' },
      sourceKeys: ['ExtraAmp', 'HealthCutOff'],
    },
    {
      id: 'low-health-given', label: 'Heals and shields you give are 10% stronger on allies below 40% health', grade: 'B', type: 'healingGiven',
      percent: 10, uptime: { $t: 'lowHealthShare' }, requires: { allyHealOrShield: true },
      sourceKeys: ['ExtraAmp', 'HealthCutOff'],
    },
  ],
  modelNotes: 'One share is used for the holder and for allies; the 10% is counted as a separate amplifier, not multiplied with the 5% heal and shield power.',
};

export default model;
