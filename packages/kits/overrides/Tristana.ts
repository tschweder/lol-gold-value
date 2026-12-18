import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Tristana/Explosive Charge — passive splash on kill (not counted); the charge deals +25% per attack stack, up to x2 at 4 stacks.
export default {
  id: 'Tristana',
  abilities: { E: { mix: [{ of: [[1, 0.3], [3, 0.7]] }, { of: [[2, 0.3], [4, 0.7]] }], notes: ['charge mostly detonated near full stacks (30% minimum / 70% maximum)'] } },
} satisfies ChampionOverride;
