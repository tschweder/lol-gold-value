import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Urgot/Purge — fires 3 shots per second for 4 s (bin DamagePerShot, WAttacksPerSecond 3, Duration 4); cooldown
// 12/9/6/3/0: at rank 5 it becomes a toggle with no cooldown. Echoing Flames (bin passive ADDamage + PercentHPRatio per leg, PerLegCD 30-2.5 s).
export default {
  id: 'Urgot',
  passive: {
    trigger: 'perSecond',
    parts: [dmg('physical', 'P:ADDamage', { divideBy: 'P:PerLegCD', scale: 2 }), dmg('physical', 'P:PercentHPRatio', { ratioOf: 'targetMaxHealth', divideBy: 'P:PerLegCD', scale: 2 })],
    notes: ['shotgun legs: two of the six legs kept cycling on the target, each on its own cooldown (30-2.5 s by level)'],
  },
  abilities: {
    // QA (ultimate table): at 9% of his offense the ultimate was only its impact damage. The execute kills a champion below 25% health (bin RHealthThreshold):
    // when it goes off it deals whatever health was left, 12.5% of max health on average; counted on half of the casts.
    R: { addParts: [{ kind: 'damage', damageType: 'true', ratios: [{ stat: 'targetMaxHealth', coeff: 0.125 }], hitShare: 0.5 }], maxTargets: 1, notes: ['impales the first champion hit (one target)', 'execute below 25% health counted as 12.5% of max health (the average health left) on half of the casts'] },
    W: { mix: [{ of: [[0, 12]], hitShare: 0.8, appliesOnHit: true }], isToggle: false, cooldown: [12, 9, 6, 4, 4], notes: ['12 shots per 4 s cast; ranks 4-5 are capped at the 4 s firing time (rank 5 is a free toggle in game)'] },
  },
} satisfies ChampionOverride;
