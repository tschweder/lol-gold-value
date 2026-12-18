import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Karthus/Requiem — hits every enemy champion on the map after a 3 s channel; cooldown 200/180/160 s (bin Cooldown.values,
// Data Dragon and wiki agree). Lay Waste: double damage on an isolated target; 2 charges recharging in 1 s.
export default {
  id: 'Karthus',
  abilities: {
    // QA round 2 (audit B3 / release-fixlist D6): Lay Waste doubles its damage only when the blast hits exactly ONE enemy unit (bin QSingleTargetDamage
    // = 2 x QDamage). The first pass's 50/50 blend of the two is kept (a lone champion is hit about half of the time; otherwise a minion or a second
    // champion is in the blast), but that blend is a single-target figure: as an area ability the engine multiplied it by the targets hit on top.
    // The 1 s cooldown is real (bin = wiki): about ten casts in a 10 s fight is what he does, limited by mana.
    Q: { patch: { 0: { hitShare: 0.7 } }, maxTargets: 1, notes: ['delayed blast: 70% landed', 'one target: the isolated-target doubling and the area do not add up (50/50 blend of normal and isolated damage on one enemy)'] },
    R: { targeting: 'global', maxTargets: 5, trusted: true },
  },
} satisfies ChampionOverride;
