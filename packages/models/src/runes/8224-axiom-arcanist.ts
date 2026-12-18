import type { RuneModel } from '../types.ts';

// Axiom Arcanist (8224) - Sorcery, row 1
//
// Text (data/generated/runes.json):
//   Your Ultimate has 12% increased damage, healing, and shielding.
//   (AoE damage is reduced to a 8% increase)
//   Scoring a takedown on an enemy champion reduces your Ultimate's current cooldown by 7%.
//
// Bin values:
//   UltimateRefundBase (constant) value: 7
//   DamageAmp (constant) value: 0.12
//   AOEAmp (constant) value: 0.08
//
// End-of-game stats: var1 = Ultimate cooldown reduced (seconds) (time); var2 = Bonus ultimate damage / healing / shielding to champions (other)

const model: RuneModel = {
  runeId: 8224,
  name: 'Axiom Arcanist',
  reviewedPatch: '16.23.1',
  textHash: '2d9b482482d2',
  tunables: {
    arcanistAmp: { label: 'Ultimate damage increase', default: 10, min: 8, max: 12, step: 1, unit: '%', help: '12% for single-target ultimates, 8% for area ones. 10% is a mix; set 12 or 8 for your champion.' },
    ultHealShare: { label: 'Share of your heals and shields that come from your ultimate', default: 0.25, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The 12% applies to ultimate healing and shielding only. Without a way to say "ultimate heals", it is priced as 12% heal and shield power on this share of your heals and shields (0 if your ultimate does not heal or shield).' },
    takedownsPerFight: { label: 'Takedowns per fight', default: 1, min: 0, max: 5, step: 0.25, unit: 'takedowns', help: 'Enemy champion takedowns per fight; each one takes 7% off your ultimate\'s current cooldown.' },
  },
  effects: [
    {
      id: 'ult-damage', label: 'Ultimate deals 12% more damage (8% for area ultimates)', grade: 'B', type: 'damageAmp',
      percent: { $t: 'arcanistAmp' }, appliesTo: 'ultimate', uptime: 1,
      notes: 'The model does not know whether an ultimate counts as area damage, so the 12 / 8 split is a tunable.',
      sourceKeys: ['DamageAmp', 'AOEAmp'],
    },
    {
      id: 'ult-healing', label: 'Ultimate heals and shields for 12% more', grade: 'B', type: 'stat',
      stats: { healShieldPowerPercent: 12 }, uptime: { $t: 'ultHealShare' },
      notes: 'Approximation: no field amplifies only the ultimate\'s healing and shielding, so it is 12% heal and shield power for the share of your healing that the ultimate provides. Worth nothing to champions who do not heal or shield.',
      sourceKeys: ['DamageAmp'],
    },
    {
      id: 'refund', label: 'Takedowns reduce the ultimate\'s current cooldown by 7%', grade: 'B', type: 'cooldownRefund', ability: 'ultimate',
      percent: 7, trigger: { kind: 'oncePerFight', times: { $t: 'takedownsPerFight' } },
      notes: 'The game takes 7% of the remaining cooldown; the model takes 7% of the total. Takedowns usually come soon after the ultimate is cast, when the two are close, so the overstatement is small. Worth nothing if the ultimate is already up for every fight.',
      sourceKeys: ['UltimateRefundBase'],
    },
  ],
};

export default model;
