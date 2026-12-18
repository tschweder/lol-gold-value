import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Renata Glasc/Handshake (hit + throw), Bailout (a dying ally is kept alive and revives at a share of health on a takedown),
// Hostile Takeover (enemies go Berserk: no damage numbers of its own).
export default {
  id: 'Renata',
  abilities: {
    Q: { patch: { 1: { hitShare: 0.6 } } },
    W: { patch: { 0: { recipient: 'ally', hitShare: 0.3 } }, notes: ['revive heal counted on 30% of casts'] },
    R: { approx: 'Hostile Takeover (Berserk crowd control) has no damage part: not modelled' },
  },
} satisfies ChampionOverride;
