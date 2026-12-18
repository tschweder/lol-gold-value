import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Kayn/Reaping Slash (dash + spin, each for bin TotalDamage), Umbral Trespass (bin Damage). The Darkin / Shadow Assassin
// form variants (%-max-health damage, heal) are a mid-game choice and are not modelled.
export default {
  id: 'Kayn',
  notes: ['base-form values; Rhaast (Darkin) and Shadow Assassin variants not modelled'],
  abilities: { Q: { parts: [dmg('physical', 'TotalDamage', { scale: 2, hitShare: 0.8 })] }, R: { parts: [dmg('physical', 'Damage')] } },
} satisfies ChampionOverride;
