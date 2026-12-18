import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Tryndamere/Bloodlust (heal 30-70 + 30% AP, plus 0.5/0.95/1.4/1.85/2.3 (+1.2% AP) per Fury consumed — the bin
// expresses the Fury part as a product), Undying Rage (cannot drop below 30/50/70 health for 5 s).
export default {
  id: 'Tryndamere',
  parseQuality: 'partial',
  abilities: {
    Q: { mix: [{ of: [[1, 1]], add: { base: [25, 47.5, 70, 92.5, 115], ratios: [{ stat: 'ap', coeff: 0.6 }] } }], approx: 'heal with 50 Fury consumed (per-Fury values from the wiki; Fury is game state)' },
    // QA (second pass): the first pass expressed the 5 s of not dying as a shield of 5 s x 8% of max health per second = 40% of max health.
    // That makes the ultimate worth more the more health he has, which is backwards (not dying is worth the same 5 s of attacks whatever his
    // health pool is). It is now carried by utilityShare 0.30 (src/utility.ts); the 50/75/100 Fury is not valued.
    R: { parts: [], approx: 'Undying Rage (cannot die for 5 s) has no damage / heal / shield part: its value is carried by utilityShare' },
  },
} satisfies ChampionOverride;
