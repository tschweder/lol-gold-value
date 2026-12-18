import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Kai'Sa/Icathian Rain "Total Single-Target Damage" = first missile + 5 x 25%; Second Skin (bin passive calcs
// PBaseDamage + PCurrentPerStackDamage per stack on-hit, PExecutePercentage of missing health at 5 stacks).
export default {
  id: 'Kaisa',
  passive: {
    trigger: 'onHit',
    parts: [dmg('magic', ['P:PBaseDamage', ['P:PCurrentPerStackDamage', 2]]), dmg('magic', 'P:PExecutePercentage', { ratioOf: 'targetMissingHealth', scale: 0.2 })],
    notes: ['Plasma on-hit at an average of 2 stacks; rupture every 5th application'],
  },
  abilities: { W: { maxTargets: 1, notes: ['stops at the first enemy hit (one target; the minimap-range flag made it an area ability)'] }, Q: { mix: [{ of: [[0, 2.25]] }], maxTargets: 1, notes: ['the six missiles are split between the enemies in range: the single-target total is not multiplied by the targets hit', 'all six missiles on one target (first full, others 25%); evolved version not modelled'] }, R: { trusted: true } },
} satisfies ChampionOverride;
