import type { RuneModel } from '../types.ts';

// Cosmic Insight (8347) - Inspiration, row 3
//
// Text (data/generated/runes.json):
//   +18 Summoner Spell Haste
//   +10 Item Haste
//
// Bin values:
//   ItemHaste (constant) value: 10
//   SummonerHaste (constant) value: 18

const model: RuneModel = {
  runeId: 8347,
  name: 'Cosmic Insight',
  reviewedPatch: '16.23.1',
  textHash: '46caf704921d',
  tunables: {
    itemHasteGold: { label: 'Value of 10 item haste', default: 50, min: 0, max: 300, step: 10, unit: 'g', help: 'Judgment call; see the rationale. Zero without item actives.' },
  },
  effects: [
    { id: 'summoner-haste', label: '+18 summoner spell haste', grade: 'C', type: 'stat', stats: { summonerSpellHaste: 18 }, uptime: 1, notes: 'Priced by the engine at its summoner spell haste estimate (grade C, as on Ionian Boots).', sourceKeys: ['SummonerHaste'] },
    {
      id: 'item-haste', label: '+10 item haste', grade: 'C', type: 'utility', kind: 'other', estimateGold: { $t: 'itemHasteGold' },
      rationale: '10 item haste shortens item active cooldowns by 9%. An active item\'s active is typically valued at 500 to 700 g here (Zhonya\'s Stasis 600 g, Gunblade\'s bolt about 670 g); 9% more uses of one such active ≈ 50 g. Worth nothing in a build without item actives.',
      sourceKeys: ['ItemHaste'],
    },
  ],
};

export default model;
