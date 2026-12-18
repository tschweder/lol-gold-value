import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Rek'Sai/Queen's Wrath (next 3 attacks), Burrow / Un-burrow (burrowed abilities Prey Seeker, Un-burrow, Tunnel are separate spells).
// QA (second pass, former "unresolved" record RekSai.W.parts.missing): the Un-burrow damage IS in the slot's root spell — bin RekSaiW calculation
// UnburrowDamage = 30/55/80/105/130 (+80% AP) magic damage (= wiki "Magic Damage 30 to 130 (+80% AP)"), 1 s knock-up; each target is immune to the
// knock-up for KnockupImmunity = 10/9/8/7/6 s. The 4 s Cooldown field is the Burrow toggle; what limits Un-burrow hits on one enemy is that immunity,
// so it is used as the cooldown (the same reading as Sejuani E / Yasuo E).
export default {
  id: 'RekSai',
  notes: ['unburrowed abilities plus the Un-burrow knock-up are modelled; the other burrowed abilities (Prey Seeker, Tunnel) are not blended in'],
  abilities: {
    Q: { mix: [{ of: [[0, 3]] }], notes: ['three empowered attacks'] },
    W: { parts: [dmg('magic', 'UnburrowDamage', { hitShare: 0.7 })], cooldown: [10, 9, 8, 7, 6], targeting: 'aoe', notes: ['Un-burrow knock-up damage; cooldown = per-target knock-up immunity (bin KnockupImmunity 10-6 s); the 4 s Cooldown field is the Burrow toggle'] },
  },
} satisfies ChampionOverride;
