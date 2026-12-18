import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: tags Support+Mage, but the kit is a control mage (one magic-only ally shield, no heals): archetype mage (judgment).
export default {
  id: 'Morgana',
  archetype: 'mage',
  abilities: { W: { patch: { 0: { hitShare: 0.6 } } }, R: { patch: { 1: { hitShare: 0.5 } }, notes: ['second hit only if the tether holds for 3 s'] } },
} satisfies ChampionOverride;
