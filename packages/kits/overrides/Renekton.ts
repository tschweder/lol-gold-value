import { heal } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Renekton — abilities are enhanced at 50+ Fury (Q x1.5, W 3 hits, E second dash); Ruthless Predator's totals include
// the attack itself; Dominus grants 300/500/700 health (bin HealthGain) and a damage aura for 15 s.
export default {
  id: 'Renekton',
  abilities: {
    Q: { mix: [{ of: [[0, 0.6], [2, 0.4]] }, { of: [[1, 1]] }], notes: ['40% of casts Fury-enhanced'] },
    W: { mix: [{ of: [[0, 1]], add: { ratios: [{ stat: 'ad', coeff: -1 }] } }], notes: ['bonus over the basic attack it replaces'] },
    E: { mix: [{ of: [[0, 2]], hitShare: 0.85 }], notes: ['Slice and Dice'] },
    // QA (second pass): bin TotalDamagePerSecond = 60/150/240 (+10% AP +10% bonus AD) PER SECOND (wiki: 30-120 per 0.5 s tick, 30 ticks);
    // the first pass carried it as a 15 s total, i.e. 15x too small.
    R: { mix: [{ of: [[1, 1]], perSecond: true, duration: 15, hitShare: 0.6 }], parts: [heal('HealthGain')], notes: ['bonus health counted as a heal; aura deals its damage per second for 15 s, 60% uptime on a target'] },
  },
} satisfies ChampionOverride;
