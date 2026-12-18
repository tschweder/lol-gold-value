import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Kog'Maw/Bio-Arcane Barrage — an 8 s buff on a 17 s cooldown during which attacks deal %-max-health magic damage
// (bin TotalHealthDamage); Living Artillery: cooldown 2/1.5/1 s, mana cost stacks with repeated casts.
export default {
  id: 'KogMaw',
  passive: { name: 'Bio-Arcane Barrage (W active)', trigger: 'onHit', parts: [dmg('magic', 'W:TotalHealthDamage', { ratioOf: 'targetMaxHealth', hitShare: 0.5 })], notes: ['active for 8 of every 17 s: counted on half of the attacks'] },
  abilities: {
    W: { parts: [], notes: ['modelled as on-hit damage in the champion passive'] },
    // QA (second pass): Living Artillery costs 40 mana + 40 per stack (stacks last 8 s, max 9 -> 400). Cast on cooldown through a 10 s fight
    // that is 6 / 8 / 11 casts at rank 1 / 2 / 3: average cost 40x(1..6)/6 = 140, 40x(1..8)/8 = 180, (40x(1..10)+400)/11 = 236.
    R: { patch: { 0: { hitShare: 0.6 } }, cost: [140, 180, 236], notes: ['mana cost is the average over a chain cast on cooldown in a 10 s fight (+40 mana per consecutive cast within 8 s, up to 400)'] },
  },
} satisfies ChampionOverride;
