import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: bin HeimerdingerQ calcs Damage (turret shot 7-23 + 35% AP) and DamageBeam (40-120 + 55% AP), 3 kits recharging in 20 s;
// wiki Hextech Micro-Rockets ("Combined Total Non-Minion Damage" = all five rockets on one target);
// UPGRADE!!! empowers the next basic ability (heuristic parts = the upgraded Q/W/E values).
export default {
  id: 'Heimerdinger',
  parseQuality: 'partial',
  abilities: {
    Q: { parts: [dmg('magic', 'Damage', { perSecond: true, duration: 8, hitShare: 0.7 }), dmg('magic', 'DamageBeam', { hitShare: 0.7 })], approx: 'turret modelled as one shot per second for 8 s plus one beam per placed turret' },
    W: { mix: [{ of: [[1, 1]], hitShare: 0.7 }], maxTargets: 1, notes: ['combined total of the five rockets on ONE target: not multiplied by the targets hit', 'all five rockets converge on one target (combined total)'] },
    R: { mix: [{ of: [[3, 1]], hitShare: 0.5 }], approx: 'counted as an upgraded rocket barrage (20 rockets) at 50% landed; the upgraded turret and grenade are alternatives' },
  },
} satisfies ChampionOverride;
