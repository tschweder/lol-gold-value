import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Zilean/Chronoshift — revives the target ally with 600/850/1100 (+200% AP) health if they die within 5 s.
// Tags Support+Mage; the kit is a bomb mage with one revive: archetype mage (judgment).
export default {
  id: 'Zilean',
  archetype: 'mage',
  abilities: { R: { patch: { 0: { recipient: 'ally', hitShare: 0.5 } }, notes: ['revive heal counted on half of the casts (only triggers on lethal damage)'] } },
} satisfies ChampionOverride;
