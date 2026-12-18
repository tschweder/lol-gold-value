import type { RuneModel } from '../types.ts';

// Biscuit Delivery (8345) - Inspiration, row 2
//
// Text (data/generated/runes.json):
//   Biscuit Delivery: Gain a Total Biscuit of Everlasting Will every 2 mins, until 6 min.
//   Biscuits restore 20 + 1.5% of your maximum health, increased by up to 100% based on missing Health. Consuming or selling a Biscuit permanently increases your max health by 30.
//
// Bin values:
//   BiscuitMinuteInterval (constant) value: 2, modes: {"NEXUSBLITZ":1.5,"URF":1.5}
//   SwapOverMinute (constant) value: 6
//   PermanentHP (constant) value: 30
//   HealthHealPercent (constant) value: 0.015
//   DurationOfEffect (constant) value: 5
//   FlatHeal (constant) value: 20
//   {936e8fc2} (constant) value: 0.3
//   MaximumHealIncrease (constant) value: 1
//
// End-of-game stats: var1 = Biscuits Received (stacks); var3 = Total Healing (healing)

const model: RuneModel = {
  runeId: 8345,
  name: 'Biscuit Delivery',
  reviewedPatch: '16.23.1',
  textHash: '740a865e1526',
  tunables: {
    biscuitHealGold: { label: 'Value of the three biscuit heals', default: 60, min: 0, max: 200, step: 10, unit: 'g', help: 'Judgment call; see the rationale.' },
  },
  effects: [
    { id: 'health', label: '+30 maximum health per biscuit (90 after three)', grade: 'A', type: 'stat', stats: { health: 90 }, uptime: 1, notes: 'All three biscuits arrive by 6 minutes, so every preset has the full 90.', sourceKeys: ['PermanentHP', 'BiscuitMinuteInterval', 'SwapOverMinute'] },
    {
      id: 'heals', label: 'Biscuits at 2, 4 and 6 min: heal 20 + 1.5% of maximum health, up to double at low health', grade: 'C', type: 'utility', kind: 'other', estimateGold: { $t: 'biscuitHealGold' },
      rationale: 'Priced at the Health Potion\'s rate (50 g for 120 health = 0.42 g per health). Early in the game 20 + 1.5% of about 900 health = 34, eaten at low health ≈ 50 each: three biscuits ≈ 150 health ≈ 60 g.',
      sourceKeys: ['FlatHeal', 'HealthHealPercent', 'MaximumHealIncrease', 'DurationOfEffect'],
    },
  ],
  modelNotes: 'The heal is 1.5% of maximum health (bin and in-game tooltip); the client\'s rune text says 2%.',
};

export default model;
