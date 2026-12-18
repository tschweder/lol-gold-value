import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: Sweeping Blade's Cooldown field (0.5-0.1 s) is the dash lockout; the same target cannot be dashed through again for
// bin data value PerTargetCooldown = 10/9/8/7/6 s. Steel Tempest can crit and applies on-hit effects (wiki).
export default {
  id: 'Yasuo',
  abilities: {
    Q: { patch: { 0: { canCrit: true } } },
    E: { mix: [{ of: [[0, 1], [1, 1]] }], cooldown: [10, 9, 8, 7, 6], cooldownIgnoresHaste: true, notes: ['cooldown = per-target lockout (bin PerTargetCooldown); one stack of bonus damage assumed'] },
  },
} satisfies ChampionOverride;
