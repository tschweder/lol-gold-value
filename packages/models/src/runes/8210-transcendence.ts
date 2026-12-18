import type { RuneModel } from '../types.ts';

// Transcendence (8210) - Sorcery, row 2
//
// Text (data/generated/runes.json):
//   Gain bonuses upon reaching the following levels:
//   Level 5: +5 Ability Haste
//   Level 8: +5 Ability Haste
//   Level 11: On Champion takedown, reduce the remaining cooldown of basic abilities by 20%.
//
// Bin values:
//   HasteBonus1 (constant) value: 0.05
//   LevelToTurnOn (constant) value: 5, modes: {"NEXUSBLITZ":5,"URF":5}
//   LevelToTurnOn2 (constant) value: 8
//   HasteBonus2 (constant) value: 0.05
//   KillCooldownRefund (constant) value: 0.2
//   LevelToTurnOn3 (constant) value: 11
//
// End-of-game stats: var1 = Seconds refunded (time)

const model: RuneModel = {
  runeId: 8210,
  name: 'Transcendence',
  reviewedPatch: '16.23.1',
  textHash: '04fcb34c63cd',
  tunables: {
    takedownsPerFight: { label: 'Takedowns per fight', default: 1, min: 0, max: 5, step: 0.25, unit: 'takedowns', help: 'Enemy champion takedowns per fight; from level 11 each one takes 20% off the remaining cooldowns of your basic abilities.' },
    remainingShare: { label: 'Remaining share of the basic cooldowns at a takedown', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The refund is 20% of the REMAINING cooldown. Abilities are on average half-way through their cooldown at a takedown, so 20% of the remaining is about 10% of the total.' },
  },
  effects: [
    {
      id: 'haste', label: '+5 ability haste at level 5, +5 more at level 8', grade: 'A', type: 'stat',
      stats: { abilityHaste: { base: [0, 0, 0, 0, 5, 5, 5, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10] } }, uptime: 1,
      notes: 'The bin stores the two bonuses as 0.05 (HasteBonus1 / HasteBonus2) while the tooltip and the wiki say +5 ability haste each; the tooltip number is used.',
      sourceKeys: ['HasteBonus1', 'HasteBonus2', 'LevelToTurnOn', 'LevelToTurnOn2'],
    },
    {
      id: 'refund', label: 'From level 11: takedowns reduce remaining basic ability cooldowns by 20%', grade: 'B', type: 'cooldownRefund', ability: 'basic',
      percent: { base: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 20, 20, 20, 20, 20, 20, 20, 20], scale: { $t: 'remainingShare' } },
      trigger: { kind: 'oncePerFight', times: { $t: 'takedownsPerFight' } },
      sourceKeys: ['KillCooldownRefund', 'LevelToTurnOn3'],
    },
  ],
};

export default model;
