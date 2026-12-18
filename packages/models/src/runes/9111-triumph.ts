import type { RuneModel } from '../types.ts';

// Triumph (9111) - Precision, row 1
//
// Text (data/generated/runes.json):
//   Takedowns restore 2.5% maximum health plus 5% of your missing health and grant an additional 20 gold.
//
// Bin values:
//   MissingHealthRestored (constant) value: 0.05, modes: {"ARAM":0.03,"KINGPORO":0.06}
//   BonusGold (constant) value: 20, modes: {"ARAM":10,"KINGPORO":10}
//   TriumphMaxHealthRestored (constant) value: 0.025, modes: {"ARAM":0.015}
//   MaxHealthCalc (calculation) perLevel: [0, 0, 0, …, 0], ratios: [{"stat":"maxHealth","coeff":0.025}], display: "2.5% maximum health", source: "bin"
//
// End-of-game stats: var1 = Total Health Restored (healing); var2 = Total bonus gold granted (gold)

const model: RuneModel = {
  runeId: 9111,
  name: 'Triumph',
  reviewedPatch: '16.23.1',
  textHash: '778cc868ef78',
  tunables: {
    takedownsPerFight: { label: 'Takedowns per fight', default: 1, min: 0, max: 5, step: 0.25, unit: 'takedowns', help: 'Kills and assists on champions per fight. Each one triggers the heal.' },
    goldPerMinute: { label: 'Triumph gold per minute', default: 9, min: 0, max: 30, step: 1, unit: 'g per minute', help: '20 gold per takedown × your takedowns per minute. 9 = 0.45 takedowns per minute, about seven over the scenario\'s 15 minutes.' },
  },
  effects: [
    {
      id: 'heal-max', label: 'Takedown: restore 2.5% of max health', grade: 'B', type: 'heal',
      amount: { ratios: [{ stat: 'maxHealth', coeff: 0.025 }] },
      trigger: { kind: 'oncePerFight', times: { $t: 'takedownsPerFight' } },
      sourceKeys: ['MaxHealthCalc', 'TriumphMaxHealthRestored'],
    },
    {
      id: 'heal-missing', label: 'Takedown: restore 5% of missing health', grade: 'B', type: 'heal',
      amount: { ratios: [{ stat: 'holderMissingHealth', coeff: 0.05 }] },
      trigger: { kind: 'oncePerFight', times: { $t: 'takedownsPerFight' } },
      notes: 'Your missing health in the fight model is the engine\'s holder-health assumption (health spread evenly around 50%).',
      sourceKeys: ['MissingHealthRestored'],
    },
    {
      id: 'gold', label: '20 bonus gold per takedown', grade: 'A', type: 'gold', perMinute: { $t: 'goldPerMinute' },
      notes: 'Counted 1:1 as gold over the scenario\'s minutes.',
      sourceKeys: ['BonusGold'],
    },
  ],
  modelNotes: 'Summoner\'s Rift values; the ARAM and King Poro values in the game files are not used.',
};

export default model;
