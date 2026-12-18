import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Alistar/Trample (total over 5 s, then an empowered attack) and Unbreakable Will (55/65/75% damage reduction, 7 s).
export default {
  id: 'Alistar',
  abilities: {
    E: { mix: [{ of: [[0, 1]], hitShare: 0.7 }, { of: [[1, 1]], hitShare: 0.5 }], notes: ['full 5 s of Trample is rarely kept on one target'] },
    R: { parts: [{ kind: 'shield', calc: 'RDamageReduction', ratioOf: 'maxHealth', percentPoints: true, scale: 7 * 0.08, recipient: 'self' }], approx: 'damage reduction (55/65/75% for 7 s) expressed as an equivalent shield: reduction x 7 s x 8% of max health taken per second' },
  },
} satisfies ChampionOverride;
