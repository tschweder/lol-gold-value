import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: bin JaxR calcs OnHitDamage (passive: every third attack) and SwingDamageTotal (active burst); wiki Grandmaster-at-Arms.
export default {
  id: 'Jax',
  passive: { name: 'Grandmaster-at-Arms (R passive)', trigger: 'onHit', parts: [dmg('magic', 'R:OnHitDamage', { scale: 1 / 3 })], notes: ['every third attack; zero before level 6'] },
  abilities: { R: { mix: [{ of: [[1, 1]] }], notes: ['active swing only; the passive third-attack damage is the on-hit passive; resistances not modelled'] } },
} satisfies ChampionOverride;
