import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Cassiopeia/Miasma (5 s zone, damage per second), Twin Fang (bonus damage and heal only against poisoned targets).
export default {
  id: 'Cassiopeia',
  abilities: {
    W: { patch: { 0: { duration: 5, hitShare: 0.5 } }, notes: ['enemies leave the zone: half of the 5 s counted'] },
    E: { patch: { 1: { hitShare: 0.85 }, 2: { hitShare: 0.85 } }, notes: ['85% of Twin Fangs assumed on poisoned targets; base damage is level-scaled (collapsed to typical levels per rank)'] },
  },
} satisfies ChampionOverride;
