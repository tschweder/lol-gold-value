import type { RuneModel } from '../types.ts';

// Deathfire Touch (8992) - Sorcery, keystone
//
// Text (data/generated/runes.json):
//   Damaging a champion with an ability burns them for 3–12 (based on level) (+ 2.5% AP) (+ 7% bonus AD) magic damage per second. After burning for 3 seconds, the damage of the burn increases by 75% while they remain on fire.
//   Duration:
//   Single Target: 4s
//   Area of Effect: 2s
//   Damage over Time: 1s
//
// Bin values:
//   ADRatio (constant) value: 0.07
//   APRatio (constant) value: 0.025
//   Duration (constant) value: 4
//   TimeToAmp (constant) value: 3
//   DamageMultiplier (constant) value: 0.75
//   AoEDuration (constant) value: 2
//   DotDuration (constant) value: 1
//   Level1DamageTOOLTIP (constant) value: 3
//   {2156e250} (constant) value: 12
//   TicksPerSecond (constant) value: 2
//   APRatioTT (constant) value: 2.5
//   ADRatioTT (constant) value: 7
//   DamageCalc (calculation) perLevel: [3, 3.529412, 4.058824, …, 12], ratios: [{"stat":"ap","coeff":0.025},{"stat":"bonusAd","coeff":0.07}], display: "3–12 (based on level) (+ 2.5% AP) (+ 7% bonus AD)", source: "bin"
//
// End-of-game stats: var1 = Burn Damage Dealt (damage)

const model: RuneModel = {
  runeId: 8992,
  name: 'Deathfire Touch',
  reviewedPatch: '16.23.1',
  textHash: '6407c244c61b',
  tunables: {
    burnFactor: { label: 'Burn factor on the main target', default: 1.25, min: 0.5, max: 1.75, step: 0.05, unit: '×', help: 'Uptime × the average 75% amplification. After burning 3 s the burn deals 75% more while it lasts; kept up 8.5 s of a 10 s fight that averages (3 × 1 + 5.5 × 1.75) ÷ 8.5 ≈ 1.48, and the main target burns about 85% of the fight (single-target hits burn 4 s, area hits 2 s, damage over time 1 s): 1.48 × 0.85 ≈ 1.25.' },
    secondaryBurnUptime: { label: 'Burn uptime on other enemies', default: 0.3, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight the other enemies in range are burning: area damage burns them only 2 s, and they rarely reach the 3 s amplification.' },
  },
  effects: [
    {
      id: 'burn', label: 'Burn: 3–12 (+2.5% AP) (+7% bonus AD) magic damage per second, +75% after 3 s', grade: 'B', type: 'damage', damageType: 'magic',
      // the per-second calculation × the 4 s single-target duration, i.e. the total of one burn (DamageCalc × 4)
      amount: { base: [12, 14.117648, 16.235296, 18.35294, 20.470588, 22.588236, 24.705884, 26.823528, 28.941176, 31.058824, 33.176472, 35.294116, 37.411764, 39.529412, 41.64706, 43.764704, 45.882352, 48], ratios: [{ stat: 'ap', coeff: 0.1 }, { stat: 'bonusAd', coeff: 0.28 }], scale: { $t: 'burnFactor' } },
      duration: 4, trigger: { kind: 'onAbilityHit' },
      notes: 'Each damaging ability hit (re)applies the 4 s burn; the engine caps it at the length of the fight (2.5 full burns = the whole 10 s), and the burn factor tunable takes it back to its real uptime and adds the average 75% amplification. Main target only. Damage calculator: one 4 s burn with the first damaging ability of the combo.',
      sourceKeys: ['DamageCalc', 'Duration', 'APRatio', 'ADRatio', 'TimeToAmp', 'DamageMultiplier', 'TicksPerSecond'],
    },
    {
      id: 'burn-secondary', label: 'Burn on other enemies hit by area damage (2 s burns)', grade: 'B', type: 'damage', damageType: 'magic', secondaryTargetsOnly: true,
      amount: { base: [3, 3.529412, 4.058824, 4.588235, 5.117647, 5.647059, 6.176471, 6.705882, 7.235294, 7.764706, 8.294118, 8.823529, 9.352941, 9.882353, 10.411765, 10.941176, 11.470588, 12], ratios: [{ stat: 'ap', coeff: 0.025 }, { stat: 'bonusAd', coeff: 0.07 }] },
      trigger: { kind: 'perSecond', uptime: { $t: 'secondaryBurnUptime' } },
      notes: 'Enemies other than the main target, × (enemies hit − 1); counted without the 75% amplification. Champions without area damage get this anyway; lower the tunable for them.',
      sourceKeys: ['DamageCalc', 'AoEDuration'],
    },
    { id: 'durations', label: 'Duration: single target 4 s, area 2 s, damage over time 1 s', grade: 'B', type: 'ignored', reason: 'Counted inside the burn factor and the other-enemies uptime: the duration rules decide how long the main target and the other enemies keep burning between hits.' },
  ],
  modelNotes: 'The main burn is capped at the fight length by the engine and scaled by its real uptime through the burn factor. Pet damage also applies it (wiki); not counted separately.',
};

export default model;
