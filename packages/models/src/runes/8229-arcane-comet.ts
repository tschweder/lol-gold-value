import type { RuneModel } from '../types.ts';

// Arcane Comet (8229) - Sorcery, keystone, cooldown 20-8 by level s
//
// Text (data/generated/runes.json):
//   Damaging a champion with an ability hurls a comet at their location, dealing increased damage based on how far away they are.
//   Damage: 15–100 (based on level) (+ 5% AP) (+ 10% bonus AD)
//   Cooldown: 20–8s (based on level)
//   Damage amplification scales up to 100% at 750 range.
//
// Bin values:
//   RechargeTime (constant) value: 20, modes: {"ARAM":15}
//   DamageBase (constant) value: 15
//   DamageMax (constant) value: 100
//   APRatio (constant) value: 0.05
//   ADRatio (constant) value: 0.1
//   RechargeTimeMin (constant) value: 8
//   PercentRefund (constant) value: 0.2
//   DotPercentRefund (constant) value: 0.05
//   AoEPercentRefund (constant) value: 0.1
//   MaxDamageAmp (constant) value: 1
//   MaxRange (constant) value: 750
//   DamageCalc (calculation) perLevel: [15, 20, 25, …, 100], ratios: [{"stat":"ap","coeff":0.05},{"stat":"bonusAd","coeff":0.1}], display: "15–100 (based on level) (+ 5% AP) (+ 10% bonus AD)", source: "bin"
//   CooldownCalc (calculation) perLevel: [20, 19.294118, 18.588235, …, 8], ratios: [], display: "20–8 (based on level)", source: "bin"
//
// End-of-game stats: var1 = Total Damage Dealt (damage)

const model: RuneModel = {
  runeId: 8229,
  name: 'Arcane Comet',
  reviewedPatch: '16.23.1',
  textHash: '20c1433cca0f',
  tunables: {
    cometMeleeFactor: { label: 'Comet damage factor (melee)', default: 0.8, min: 0.3, max: 2, step: 0.05, unit: '×', help: 'Share of comets that land × the distance bonus (up to +100% at 750 units). Melee champions hit from close range (little bonus) and the comet lands 0.8 s late: about 75% landed × 1.07.' },
    cometRangedFactor: { label: 'Comet damage factor (ranged)', default: 1.1, min: 0.3, max: 2, step: 0.05, unit: '×', help: 'Share of comets that land × the distance bonus (up to +100% at 750 units). A poke mage at 600 to 900 units: about 70% landed × 1.6; a ranged champion fighting closer: lower.' },
  },
  effects: [
    {
      id: 'comet', label: 'Comet: 15–100 (+5% AP) (+10% bonus AD) adaptive damage, more from far away', grade: 'B', type: 'damage', damageType: 'adaptive',
      amount: { base: [15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100], ratios: [{ stat: 'ap', coeff: 0.05 }, { stat: 'bonusAd', coeff: 0.1 }],
        scale: { melee: { $t: 'cometMeleeFactor' }, ranged: { $t: 'cometRangedFactor' } } },
      trigger: { kind: 'onAbilityHit', cooldown: [20, 19.294118, 18.588235, 17.882353, 17.176471, 16.470588, 15.764706, 15.058824, 14.352941, 13.647059, 12.941176, 12.235294, 11.529412, 10.823529, 10.117647, 9.411765, 8.705882, 8] },
      notes: 'The cooldown follows the holder\'s level (bin CooldownCalc: 20 s at level 1, 16.5 s at 6, 12.9 s at 11, 9.4 s at 16, 8 s at 18). The distance bonus and the miss chance are the tunable factor.',
      sourceKeys: ['DamageCalc', 'DamageBase', 'DamageMax', 'APRatio', 'ADRatio', 'CooldownCalc', 'RechargeTime', 'RechargeTimeMin', 'MaxDamageAmp', 'MaxRange'],
    },
    { id: 'distance', label: 'Damage amplification scales up to 100% at 750 range', grade: 'B', type: 'ignored', reason: 'Counted inside the comet damage: the distance bonus is part of the tunable damage factor (melee / ranged).' },
  ],
  modelNotes: 'The bin also holds cooldown refunds (PercentRefund 0.2, AoE 0.1, DoT 0.05) that neither the tooltip nor the wiki mention on 16.23: treated as leftovers and not modelled. The comet\'s 140-radius area is not counted (single target).',
};

export default model;
