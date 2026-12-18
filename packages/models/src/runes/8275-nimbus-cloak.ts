import type { RuneModel } from '../types.ts';

// Nimbus Cloak (8275) - Sorcery, row 1
//
// Text (data/generated/runes.json):
//   After casting a Summoner Spell, gain a Move Speed increase that lasts for 2s and allows you to pass through units.
//   Increase: 15% - 45% Move Speed based on the Summoner Spell's cooldown. (Higher cooldown Summoner Spells grant more Move Speed).
//
// Bin values:
//   Duration (constant) value: 2
//   LowCDMSBoost (constant) value: 0.15
//   {1c32110c} (constant) value: 0.35
//   HighCDMSBoost (constant) value: 0.45
//   {2fd68801} (constant) value: 100, modes: {"URF":20,"ARAM":60,"KINGPORO":60,"FIRSTBLOOD":60}
//   {b0d06764} (constant) value: 250, modes: {"URF":50,"ARAM":150,"KINGPORO":150,"FIRSTBLOOD":150}
//
// End-of-game stats: var1 = Times activated (stacks)

const model: RuneModel = {
  runeId: 8275,
  name: 'Nimbus Cloak',
  reviewedPatch: '16.23.1',
  textHash: 'a7106c8eb661',
  tunables: {
    nimbusUptime: { label: 'Nimbus Cloak uptime in a fight', default: 0.05, min: 0, max: 0.2, step: 0.01, unit: 'share of fight', help: 'The bonus decays over 2 s (counted as 1 s: 0.1 of a fight) after a summoner spell. Flash (300 s) and Ignite / Exhaust / Teleport are ready in roughly a quarter to a third of fights; using one of them in about half of the fights gives 0.05.' },
  },
  effects: [
    {
      id: 'speed', label: '15–45% move speed decaying over 2 s after a summoner spell', grade: 'B', type: 'stat',
      stats: { moveSpeedPercent: 40 }, uptime: { $t: 'nimbusUptime' }, combatOnly: true,
      notes: 'Below 100 s summoner cooldown 15%, 100 to 250 s 35%, 250 s or more 45% (the two unnamed bin thresholds 100 and 250 match the wiki). 40% is a mix of Flash (45%) and Ignite, Exhaust or Teleport (35%). Summoner spell haste (Cosmic Insight) makes it come more often; not modelled.',
      sourceKeys: ['LowCDMSBoost', 'HighCDMSBoost', 'Duration'],
    },
    { id: 'ghosting', label: 'Pass through units while it lasts', grade: 'C', type: 'ignored', reason: 'Two seconds of ghosting after a summoner spell: no fight value the model can measure (unit collision is not modelled).' },
  ],
};

export default model;
