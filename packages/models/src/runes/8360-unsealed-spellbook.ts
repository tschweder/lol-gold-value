import type { RuneModel } from '../types.ts';

// Unsealed Spellbook (8360) - Inspiration, keystone
//
// Text (data/generated/runes.json):
//   Swap one of your equipped Summoner Spells to a new, single use Summoner Spell. Each unique Summoner Spell you swap to permanently decreases your swap cooldown by 25s (initial swap cooldown is 270 seconds).
//   Your first swap becomes available at 6 mins.
//   Summoner Spells can only be swapped while out of combat.
//   After using a swapped Summoner Spell you must swap 3 more times before the first can be selected again.
//   Smite damage increases after two Summoner Spell swaps.
//
// Bin values:
//   {ea768132} (constant) value: 1
//   {9a847429} (constant) value: 0
//   {0f920874} (constant) value: 1
//   ShardRechargeMinutes (constant) value: 4.5, modes: {"ARAM":2.5,"{a110bc47}":1.5}
//   ShardFirstMinutes (constant) value: 6, modes: {"ARAM":3,"{a110bc47}":2}
//   {9d01feeb} (constant) value: 5
//   {b7e0131f} (constant) value: 5
//   NumSummonersBeforeRepeat (constant) value: 3
//   ShardRechargeReductionSeconds (constant) value: 25, modes: {"ARAM":20,"{a110bc47}":15}
//   {a8402a49} (constant) value: 10
//   {0bb7b933} (constant) value: 6
//
// End-of-game stats: var1 = Summoner Spells swapped (other)

const model: RuneModel = {
  runeId: 8360,
  name: 'Unsealed Spellbook',
  reviewedPatch: '16.23.1',
  textHash: 'f47d16a716e6',
  tunables: {
    spellbookGold: { label: 'Value of Summoner Spell swaps', default: 450, min: 0, max: 1500, step: 50, unit: 'g', help: 'Judgment call; see the rationale. About four extra single-use summoner spells in 15 minutes.' },
  },
  effects: [
    {
      id: 'swaps', label: 'Swap a Summoner Spell for a new single-use one (270 s, −25 s per unique spell; first at 6 min)', grade: 'C', type: 'utility', kind: 'other',
      estimateGold: { $t: 'spellbookGold' },
      rationale: 'Priced in summoner spell haste (15 g per point, as for Cosmic Insight and Ionian Boots). A swap every 270 s, falling by 25 s per unique spell, gives about four extra summoner spells in the 15 minutes a scenario holds an item, roughly what +100 summoner spell haste on one spell does (1500 g). Counted at 30%: a swap costs time out of combat, the new spell is single use and situational, and nothing is available before 6 minutes: about 450 g.',
      sourceKeys: ['ShardRechargeMinutes', 'ShardRechargeReductionSeconds', 'ShardFirstMinutes', 'NumSummonersBeforeRepeat'],
    },
    { id: 'rules', label: 'Swaps only out of combat; three swaps before a spell repeats; Smite damage after two swaps', grade: 'C', type: 'ignored', reason: 'Usage rules folded into the 30% discount of the estimate; the Smite rule is monster-only.' },
  ],
};

export default model;
