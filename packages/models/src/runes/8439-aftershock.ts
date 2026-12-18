import type { RuneModel } from '../types.ts';

// Aftershock (8439) - Resolve, keystone, cooldown 20 s
//
// Text (data/generated/runes.json):
//   After immobilizing an enemy champion, gain 45 (+ 75% bonus armor) Armor and 45 (+ 75% bonus magic resist) Magic Resist for 2.5s. Then explode, dealing 25–120 (based on level) (+ 8% bonus health) magic damage to nearby enemies.
//   Cooldown: 20s
//   Resist gains are capped at 80–150 (based on level)
//
// Bin values:
//   DamageRadius (constant) value: 350
//   Cooldown (constant) value: 20, modes: {"URF":15}
//   StartingBaseDamage (constant) value: 25
//   MaxBaseDamage (constant) value: 120
//   DelayBeforeBurst (constant) value: 2.5
//   HealthRatio (constant) value: 0.08
//   FlatResists (constant) value: 45
//   BonusResistMin (constant) value: 80
//   BonusResistMax (constant) value: 150
//   PercentBonusResist (constant) value: 0.75
//   MaxResistCalc (calculation) perLevel: [80, 84.117647, 88.235294, …, 150], ratios: [], display: "80–150 (based on level)", source: "bin"
//   ArmorBuff (calculation) perLevel: [45, 45, 45, …, 45], ratios: [{"stat":"bonusArmor","coeff":0.75}], display: "45 (+ 75% bonus armor)", source: "bin"
//   MagicResistBuff (calculation) perLevel: [45, 45, 45, …, 45], ratios: [{"stat":"bonusMr","coeff":0.75}], display: "45 (+ 75% bonus magic resist)", source: "bin"
//   DamageCalc (calculation) perLevel: [25, 30.588235, 36.176471, …, 120], ratios: [{"stat":"bonusHealth","coeff":0.08}], display: "25–120 (based on level) (+ 8% bonus health)", source: "bin"
//
// End-of-game stats: var1 = Total Damage Dealt (damage); var2 = Total Damage Mitigated (mitigated)

const model: RuneModel = {
  runeId: 8439,
  name: 'Aftershock',
  reviewedPatch: '16.23.1',
  textHash: '0a6aa1dea308',
  tunables: {
    aftershockUptime: { label: 'Share of incoming damage during the resist window', default: 0.25, min: 0, max: 0.6, step: 0.05, unit: 'share of fight', help: 'The resists last 2.5 s after you immobilise a champion, about once per fight (20 s cooldown: ready in about 95% of fights): 2.5 s of a 10 s fight × 0.95 ≈ 0.25. Raise it if you engage into focus fire (the window opens as you go in); lower it if you immobilise from range and are not hit then.' },
  },
  effects: [
    {
      id: 'resists', label: '45 (+75% bonus armor / magic resist) armor and magic resist for 2.5 s', grade: 'B', type: 'stat',
      stats: {
        armor: { base: 45, ratios: [{ stat: 'bonusArmor', coeff: 0.75 }], cap: [80, 84.117647, 88.235294, 92.352941, 96.470588, 100.588235, 104.705882, 108.823529, 112.941176, 117.058824, 121.176471, 125.294118, 129.411765, 133.529412, 137.647059, 141.764706, 145.882353, 150] },
        magicResist: { base: 45, ratios: [{ stat: 'bonusMr', coeff: 0.75 }], cap: [80, 84.117647, 88.235294, 92.352941, 96.470588, 100.588235, 104.705882, 108.823529, 112.941176, 117.058824, 121.176471, 125.294118, 129.411765, 133.529412, 137.647059, 141.764706, 145.882353, 150] },
      },
      uptime: { $t: 'aftershockUptime' }, requires: { hasImmobilize: true },
      notes: 'Each resist gain is capped at 80 to 150 by level (MaxResistCalc, copied per level). Only for champions whose kit can immobilise.',
      sourceKeys: ['ArmorBuff', 'MagicResistBuff', 'FlatResists', 'PercentBonusResist', 'MaxResistCalc', 'BonusResistMin', 'BonusResistMax', 'DelayBeforeBurst'],
    },
    {
      id: 'explosion', label: 'Then explode: 25 to 120 (+8% bonus health) magic damage around you', grade: 'B', type: 'damage', damageType: 'magic', aoe: true,
      amount: { base: [25, 30.588235, 36.176471, 41.764706, 47.352941, 52.941176, 58.529412, 64.117647, 69.705882, 75.294118, 80.882353, 86.470588, 92.058824, 97.647059, 103.235294, 108.823529, 114.411765, 120], ratios: [{ stat: 'bonusHealth', coeff: 0.08 }] },
      trigger: { kind: 'onImmobilize', cooldown: 20 }, requires: { hasImmobilize: true },
      notes: 'Only for champions whose kit can immobilise. The trigger count is the engine\'s estimate of immobilising effects per fight by archetype (the kit data has no crowd-control flags), limited by the 20 s cooldown. Hits the enemies within 350 units (the scenario\'s enemies hit).',
      sourceKeys: ['DamageCalc', 'HealthRatio', 'StartingBaseDamage', 'MaxBaseDamage', 'Cooldown', 'DamageRadius', 'DelayBeforeBurst'],
    },
  ],
  modelNotes: 'Champions without an immobilising ability get nothing (kit flag hasImmobilize). The damage calculator fires the explosion on the cast that immobilises (it comes 2.5 s later in game).',
};

export default model;
