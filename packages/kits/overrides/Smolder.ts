import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Smolder — Dragon Practice stacks (a buff counter) add damage to Q, W and E; their count is game state.
export default {
  id: 'Smolder',
  parseQuality: 'partial',
  notes: ['Dragon Practice stack scaling (Q/W/E bonus damage, Q upgrades at 25/125/225 stacks) is not modelled: base values only'],
  abilities: { E: { mix: [{ of: [[0, 5]], hitShare: 0.8 }] }, R: { patch: { 1: { hitShare: 0.5 } } } },
} satisfies ChampionOverride;
