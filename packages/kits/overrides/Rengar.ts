import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: the Cooldown field is 0.25 s for Q/W/E (cast lockout); the real cooldowns are the single-ammo recharge times
// (bin mAmmoRechargeTime, picked up by the generator; wiki Savagery 6-4 s, Battle Roar 16-10 s, Bola Strike 10 s).
// Savagery's total includes the attack; empowered (4 Ferocity) versions are alternatives. Thrill of the Hunt is stealth + armor shred.
export default {
  id: 'Rengar',
  abilities: {
    Q: { mix: [{ of: [[0, 1]], add: { ratios: [{ stat: 'ad', coeff: -1 }] } }], notes: ['bonus over the basic attack it empowers; Ferocity-empowered version not blended'] },
    W: { drop: [1] },
    E: { drop: [1] },
    R: { parts: [], approx: 'Thrill of the Hunt (camouflage, leap, armor shred) has no damage part: not modelled' },
  },
} satisfies ChampionOverride;
