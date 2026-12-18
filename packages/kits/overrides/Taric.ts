import { heal } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: bin TaricQ HealingPerStack with StackCooldown 15 s per charge (1-5 charges by rank; one cast spends all of them);
// wiki Bastion (shield = % of the target's max health), Cosmic Radiance (2.5 s of invulnerability for nearby allies after a delay).
// Tags Support+Tank, but the kit's output is heals, shields and invulnerability: archetype enchanter (judgment).
export default {
  id: 'Taric',
  archetype: 'enchanter',
  abilities: {
    // QA (second review): the first pass valued one stack per cast on a 15 s cooldown (1.7 stacks per 10 s fight at every rank). A cast spends ALL
    // stacks (1-5 by rank, bin MaxCharges) and a fight starts with them banked: the part is now the full-stack heal (bin MaxStackHealing) on the time
    // it takes to recharge all of them (15 s x 1-5). Stacks gained from Bravado attacks are not counted, so this is still conservative.
    Q: { parts: [heal('MaxStackHealing', { recipient: 'ally' })], cooldown: [15, 30, 45, 60, 75], notes: ['one cast spends all 1-5 stacks (full-stack heal); cooldown = time to recharge all stacks (15 s each, bin StackCooldown); stacks from Bravado attacks not counted; the 3 s Cooldown field is the lockout between casts'] },
    W: { trusted: true, notes: ['shield scales with the target\'s max health: own max health used as the proxy'] },
    // QA (second pass): the first pass expressed the invulnerability as a shield of 20% of TARIC's max health per ally. Carried by utilityShare 0.30 now.
    R: { parts: [], targeting: 'aoe', approx: 'Cosmic Radiance (2.5 s of invulnerability for nearby allies) has no damage / heal / shield part: its value is carried by utilityShare' },
  },
} satisfies ChampionOverride;
