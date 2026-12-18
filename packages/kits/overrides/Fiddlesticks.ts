import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Fiddlesticks/Bountiful Harvest (2 s channel, last tick adds missing-health damage), Crowstorm (5 s, total as listed).
export default {
  id: 'Fiddlesticks',
  abilities: {
    W: { patch: { 0: { hitShare: 0.8 }, 1: { hitShare: 0.8 } }, notes: ['channel can be interrupted or out-ranged; drain heal not modelled'] },
    R: { patch: { 0: { hitShare: 0.6 } }, notes: ['enemies rarely stay for all 5 s of Crowstorm'] },
  },
} satisfies ChampionOverride;
