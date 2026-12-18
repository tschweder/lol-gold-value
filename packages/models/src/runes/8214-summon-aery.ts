import type { RuneModel } from '../types.ts';

// Summon Aery (8214) - Sorcery, keystone
//
// Text (data/generated/runes.json):
//   Damaging enemy champions with basic attacks or abilities sends Aery to them, dealing 10–50 (based on level) (+ 5% AP) (+ 10% bonus AD) bonus adaptive damage.
//   Empowering or protecting allies with abilities sends Aery to them, granting them 20–100 (based on level) (+ 5% AP) (+ 10% bonus AD) Shield.
//   Aery cannot be sent out again until she returns to you.
//
// Bin values:
//   ShieldBase (constant) value: 20
//   ShieldMax (constant) value: 100
//   ShieldRatio (constant) value: 0.05
//   DamageMax (constant) value: 50
//   DamageBase (constant) value: 10
//   DamageAPRatio (constant) value: 0.05
//   DamageADRatio (constant) value: 0.1
//   ShieldRatioAD (constant) value: 0.1
//   ShieldDuration (constant) value: 2.5
//   DamageCalc (calculation) perLevel: [10, 12.352941, 14.705882, …, 50], ratios: [{"stat":"ap","coeff":0.05},{"stat":"bonusAd","coeff":0.1}], display: "10–50 (based on level) (+ 5% AP) (+ 10% bonus AD)", source: "bin"
//   ShieldCalc (calculation) perLevel: [20, 24.705882, 29.411765, …, 100], ratios: [{"stat":"ap","coeff":0.05},{"stat":"bonusAd","coeff":0.1}], display: "20–100 (based on level) (+ 5% AP) (+ 10% bonus AD)", source: "bin"
//
// End-of-game stats: var1 = Damage Dealt (damage); var2 = Damage Shielded (shielding)

const model: RuneModel = {
  runeId: 8214,
  name: 'Summon Aery',
  reviewedPatch: '16.23.1',
  textHash: 'd2f1bfbebd24',
  tunables: {
    aeryCycle: { label: 'Seconds between Aery hits', default: 3, min: 2, max: 6, step: 0.5, unit: 's', help: 'Aery flies 0.45 s, stays about 2 s on the target and must fly back before she can go again. Next to the target that is about 3 s per trip; from long range or while kiting away, more.' },
    aeryShields: { label: 'Aery shields on allies per fight', default: 1.5, min: 0, max: 4, step: 0.5, unit: 'per fight', help: 'Times per fight you send Aery to an ally with a heal, shield or buff instead of to an enemy. Only champions whose kit heals or shields allies can do it.' },
    aeryShieldUsed: { label: 'Share of the Aery shield absorbed', default: 0.7, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The shield lasts 2.5 s; part of it expires on an ally who is not being hit.' },
  },
  effects: [
    {
      id: 'damage', label: 'Aery: 10–50 (+5% AP) (+10% bonus AD) adaptive damage on a hit', grade: 'B', type: 'damage', damageType: 'adaptive',
      amount: { base: [10, 12.352941, 14.705882, 17.058824, 19.411765, 21.764706, 24.117647, 26.470588, 28.823529, 31.176471, 33.529412, 35.882353, 38.235294, 40.588235, 42.941176, 45.294118, 47.647059, 50], ratios: [{ stat: 'ap', coeff: 0.05 }, { stat: 'bonusAd', coeff: 0.1 }] },
      trigger: { kind: 'afterHits', hits: 1, from: 'attacksOrAbilities', cooldown: { $t: 'aeryCycle' } },
      notes: 'Any damaging attack or ability sends her; the round trip is the tunable cooldown. Trips spent shielding allies are not taken off the damage count (a small overstatement for enchanters who shield a lot).',
      sourceKeys: ['DamageCalc', 'DamageBase', 'DamageMax', 'DamageAPRatio', 'DamageADRatio'],
    },
    {
      id: 'shield', label: 'Aery: 20–100 (+5% AP) (+10% bonus AD) shield on an ally you heal, shield or buff', grade: 'B', type: 'shield', beneficiary: 'oneAlly',
      requires: { allyHealOrShield: true },
      amount: { base: [20, 24.705882, 29.411765, 34.117647, 38.823529, 43.529412, 48.235294, 52.941176, 57.647059, 62.352941, 67.058824, 71.764706, 76.470588, 81.176471, 85.882353, 90.588235, 95.294118, 100], ratios: [{ stat: 'ap', coeff: 0.05 }, { stat: 'bonusAd', coeff: 0.1 }] },
      trigger: { kind: 'oncePerFight', times: { $t: 'aeryShields' } }, duration: 2.5, effectiveness: { $t: 'aeryShieldUsed' },
      notes: 'Heal and shield power applies (it is a shield the holder gives).',
      sourceKeys: ['ShieldCalc', 'ShieldBase', 'ShieldMax', 'ShieldRatio', 'ShieldRatioAD', 'ShieldDuration'],
    },
    { id: 'return', label: 'Aery cannot be sent again until she returns', grade: 'B', type: 'ignored', reason: 'Counted inside both effects: it is the round trip in the "Seconds between Aery hits" tunable, which limits the damage count.' },
  ],
  modelNotes: 'Damage calculator: Aery fires on the first hit of a combo (afterHits 1) and again after each round trip. Aery also triggers from item effects (wiki); those hits are not counted separately.',
};

export default model;
