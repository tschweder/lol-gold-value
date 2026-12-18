import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Vi/Denting Blows (every third hit on a target: bin ViW %-max-health damage), Relentless Force (empowered attack, total includes 110% AD).
export default {
  id: 'Vi',
  passive: { name: 'Denting Blows (W)', trigger: 'onHit', parts: [dmg('physical', 'W:TotalDamageTooltip', { ratioOf: 'targetMaxHealth', scale: 1 / 3 })], notes: ['every third hit'] },
  abilities: {
    W: { parts: [], notes: ['modelled as on-hit damage in the champion passive'] },
    E: { mix: [{ of: [[0, 1]], add: { ratios: [{ stat: 'ad', coeff: -1 }] } }] },
  },
} satisfies ChampionOverride;
