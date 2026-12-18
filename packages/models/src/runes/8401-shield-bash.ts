import type { RuneModel } from '../types.ts';

// Shield Bash (8401) - Resolve, row 1
//
// Text (data/generated/runes.json):
//   Whenever you gain a new shield, your next basic attack against a champion deals 5–30 (based on level) (+2.5% bonus health) (+15% New Shield Amount) bonus adaptive damage.
//   You have up to 2s after the shield expires to use this effect.
//
// Bin values:
//   ProcDuration (constant) value: 2
//   ShieldRatio (constant) value: 15
//   BonusHealthRatio (constant) value: 2.5
//   BonusShieldMult (constant) value: 0.1
//   ProcBaseMin (constant) value: 5
//   ProcBaseMax (constant) value: 30
//   DamageByLevel (calculation) perLevel: [5, 6.470588, 7.941176, …, 30], ratios: [], display: "5–30 (based on level)", source: "derived-linear"
//
// End-of-game stats: var1 = Total Damage (damage)

const model: RuneModel = {
  runeId: 8401,
  name: 'Shield Bash',
  reviewedPatch: '16.23.1',
  textHash: 'df185c5abc2d',
  tunables: {
    shieldBashProcs: { label: 'Shield Bash attacks per fight', default: 1, min: 0, max: 4, step: 0.25, unit: 'attacks', help: 'New shields you gain in a fight that you follow with a basic attack on a champion within 2 s of the shield ending. Your own shield ability (or Guardian, a Lifeline item) once per fight: 1. A shield on a short cooldown: 2 or more. No shields: 0.' },
    newShieldSize: { label: 'Average size of the new shield', default: 200, min: 0, max: 800, step: 25, unit: 'health', help: 'Strength of the shield that empowers the attack; 15% of it is added to the damage. A mid-game self-shield is about 150 to 300.' },
  },
  effects: [
    {
      id: 'bash', label: 'Next attack after a new shield: 5 to 30 (+2.5% bonus health) adaptive damage', grade: 'B', type: 'damage', damageType: 'adaptive',
      amount: { base: [5, 6.470588, 7.941176, 9.411765, 10.882353, 12.352941, 13.823529, 15.294118, 16.764706, 18.235294, 19.705882, 21.176471, 22.647059, 24.117647, 25.588235, 27.058824, 28.529412, 30], ratios: [{ stat: 'bonusHealth', coeff: 0.025 }] },
      trigger: { kind: 'oncePerFight', times: { $t: 'shieldBashProcs' } }, requires: { hasSelfShield: true },
      notes: 'Only for champions with a shield of their own in the kit (kit flag hasSelfShield); shields from items or Guardian are not seen. The model cannot see when the holder gains a shield, so the number of empowered attacks is a tunable.',
      sourceKeys: ['DamageByLevel', 'ProcBaseMin', 'ProcBaseMax', 'BonusHealthRatio'],
    },
    {
      id: 'bash-shield-part', label: '+15% of the new shield\'s strength as adaptive damage', grade: 'B', type: 'damage', damageType: 'adaptive',
      // 15% (ShieldRatio) × the shield's strength, a tunable
      amount: { base: 0.15, scale: { $t: 'newShieldSize' } },
      trigger: { kind: 'oncePerFight', times: { $t: 'shieldBashProcs' } }, requires: { hasSelfShield: true },
      notes: 'The bin also holds BonusShieldMult 0.1, which the text does not use; the text\'s 15% (ShieldRatio) is used.',
      sourceKeys: ['ShieldRatio'],
    },
    { id: 'window', label: 'Up to 2 s after the shield expires to use it', grade: 'B', type: 'ignored', reason: 'Timing of the empowered attack: inside the shieldBashProcs tunable.' },
  ],
};

export default model;
