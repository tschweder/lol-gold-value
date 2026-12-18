import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Anivia/Glacial Storm — toggle, cooldown 4/3/2 s starts when the storm ends, 60 mana + 35/45/55 per second,
// 15-30 (+6.25% AP) per 0.5 s tick, x3 once fully formed after 1.5 s (bin TotalDamagePerSecond / EmpoweredDamagePerSecondTooltipOnly).
// Frostbite: double damage against Chilled targets (bin EmpoweredDamage), which Q and a formed R both apply.
export default {
  id: 'Anivia',
  abilities: {
    E: { parts: [dmg('magic', [['TotalDamage', 0.25], ['EmpoweredDamage', 0.75]])], notes: ['75% of casts assumed on Chilled targets (double damage)'] },
    R: { parts: [dmg('magic', [['TotalDamagePerSecond', 0.25], ['EmpoweredDamagePerSecondTooltipOnly', 0.75]], { perSecond: true })], notes: ['storm assumed fully formed (x3) for 75% of its uptime'] },
  },
} satisfies ChampionOverride;
