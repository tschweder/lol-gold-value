import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: bin GangplankQWrapper calc ShotDamage (10-130 + 100% AD; wiki Parrrley: can crit, applies on-hit effects);
// wiki Powder Keg (explosion deals the triggering attack's damage + bonus damage to champions, 5 charges);
// Cannon Barrage (12 waves over 8 s; the true-damage cluster is the Death's Daughter shop upgrade).
export default {
  id: 'Gangplank',
  // QA round 2 (audit B3 / release-fixlist D6): sources disagree. The game's Rift recommendation (bin ItemRecommendationOverrideSet) is a bruiser set (Trinity Force, Black Cleaver,
  // Death's Dance) but references four items that no longer exist, i.e. it predates the current item set; both of his damage abilities apply critical
  // strikes (bin: Parrrley and the Powder Keg explosion can crit). Settled as crit.
  buildStyle: 'crit',
  buildStyleWhy: 'Parrrley and Powder Keg scale with critical strike chance (bin); the Rift recommendation is a bruiser set that predates the current items (four removed items in it)',
  abilities: {
    Q: { parts: [dmg('physical', 'ShotDamage', { canCrit: true, appliesOnHit: true })] },
    W: { trusted: true },
    E: { mix: [{ of: [[0, 1]], add: { ratios: [{ stat: 'ad', coeff: 1 }] }, hitShare: 0.6, canCrit: true }], notes: ['keg explosion = triggering attack (100% AD) + bonus champion damage; 60% of kegs hit a champion'] },
    R: { mix: [{ of: [[0, 12]], hitShare: 0.4 }], maxTargets: 5, notes: ['12 waves over 8 s, 40% of them on a given champion; shop upgrades not counted'] },
  },
} satisfies ChampionOverride;
