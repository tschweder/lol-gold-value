import type { RuneModel } from '../types.ts';

// Electrocute (8112) - Domination, keystone, cooldown 20 s
//
// Text (data/generated/runes.json):
//   Hitting a champion with 3 separate attacks or abilities within 3s deals 70–240 (based on level) (+ 5% AP) (+ 10% bonus AD) bonus adaptive damage.
//   Cooldown: 20s
//
// Bin values:
//   Cooldown (constant) value: 20, modes: {"NEXUSBLITZ":20,"URF":10,"ARAM":15,"KINGPORO":15}
//   DamageBase (constant) value: 70, modes: {"ARAM":65}
//   DamageMax (constant) value: 240, modes: {"ARAM":250}
//   BonusADRatio (constant) value: 0.1, modes: {"ARAM":0.15}
//   WindowDuration (constant) value: 3
//   APRatio (constant) value: 0.05, modes: {"ARAM":0.1}
//   CooldownMin (constant) value: 20, modes: {"NEXUSBLITZ":15,"URF":10,"ARAM":10,"KINGPORO":10}
//   TotalDamage (calculation) perLevel: [70, 80, 90, …, 240], ratios: [{"stat":"ap","coeff":0.05},{"stat":"bonusAd","coeff":0.1}], display: "70–240 (based on level) (+ 5% AP) (+ 10% bonus AD)", source: "bin"
//
// End-of-game stats: var1 = Total Damage Dealt (damage)

const model: RuneModel = {
  runeId: 8112,
  name: 'Electrocute',
  reviewedPatch: '16.23.1',
  textHash: 'bb0d85e770b4',
  effects: [
    {
      id: 'proc', label: 'Third separate attack or ability within 3 s: 70-240 (+5% AP, +10% bonus AD) adaptive damage', grade: 'B', type: 'damage', damageType: 'adaptive',
      amount: {
        base: [70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 210, 220, 230, 240],
        ratios: [{ stat: 'ap', coeff: 0.05 }, { stat: 'bonusAd', coeff: 0.1 }],
      },
      trigger: { kind: 'afterHits', hits: 3, from: 'attacksOrAbilities', cooldown: 20 },
      notes: 'Physical or magic, whichever of bonus AD and AP you have more of. The three hits must land within 3 s (WindowDuration); the model assumes they do whenever three hits happen. The 20 s cooldown allows about one proc per fight.',
      sourceKeys: ['TotalDamage', 'DamageBase', 'DamageMax', 'APRatio', 'BonusADRatio', 'WindowDuration', 'Cooldown', 'CooldownMin'],
    },
  ],
  modelNotes: 'Summoner\'s Rift values; ARAM, URF, Nexus Blitz and King Poro overrides in the game files are not used. The damage calculator fires the proc on the third hit of the combo.',
};

export default model;
