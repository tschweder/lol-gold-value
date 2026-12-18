import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Ivern/Brushmaker (bonus on-hit damage only while attacking from brush), Triggerseed (one shield, then it bursts for damage),
// Daisy! (heuristic part = Daisy's attack damage).
export default {
  id: 'Ivern',
  passive: null,
  abilities: {
    W: { parts: [], notes: ['brush on-hit bonus is situational: not counted'] },
    E: { drop: [2], maxTargets: 1, notes: ['one ally is shielded (QA: without maxTargets the shield was multiplied by the allies affected); the burst is counted on one enemy'] },
    // QA (second review): heuristic part 0 is Daisy's SHOCKWAVE (bin TotalShockwaveDamage 90/140/190 + 50% AP, every third attack on one target, 3 s
    // cooldown), not her attack. The first pass counted four shockwaves and no attacks. Daisy attacks for 70/100/130 (+15% AP) physical (bin TotalDaisyAD,
    // wiki pet box: attack speed 0.975-1.2): six attacks and two shockwaves per 10 s fight.
    R: { mix: [{ of: [[0, 2]] }], parts: [dmg('physical', 'TotalDaisyAD', { scale: 6 })], maxTargets: 1, approx: 'Daisy counted as six of her attacks plus two shockwaves' },
  },
} satisfies ChampionOverride;
