import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Gnar — Mini Gnar (ranged) is the default form; Mega Gnar lasts 15 s at full Rage and swaps Q/W/E
// (Boulder Toss / Wallop / Crunch live in sibling spell objects GnarBigQ/W/E). The kit models Mini Gnar's abilities;
// GNAR! is only castable in Mega form. Hyper (W passive): every third attack or ability on a target (bin GnarW MiniTotalDamage + %-health).
export default {
  id: 'Gnar',
  parseQuality: 'partial',
  notes: ['form champion: Mini Gnar abilities modelled; Mega Gnar versions (about 15 s per Rage bar) are not blended in', 'GNAR! requires Mega form, so its real availability is lower than the 90/60/30 s cooldown suggests'],
  passive: { name: 'Hyper (W passive)', trigger: 'onHit', parts: [dmg('magic', ['W:MiniTotalDamage']), dmg('magic', 'W:MiniPercentHPDamage', { ratioOf: 'targetMaxHealth' })].map((p) => ({ ...p, scale: 1 / 3 })), notes: ['every third hit on the same target'] },
  abilities: {
    Q: { patch: { 0: { hitShare: 0.8 } }, notes: ['Mini Gnar boomerang, outgoing hit only'] },
    W: { parts: [], notes: ['Hyper is modelled as the on-hit passive; Wallop (Mega) not modelled'] },
    E: { trusted: true },
    R: { approx: 'only castable as Mega Gnar; wall-stun damage blended 50/50' },
  },
} satisfies ChampionOverride;
