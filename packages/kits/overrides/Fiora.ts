import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: bin FioraE data value AttackTwoPercentTAD (second empowered attack crits for 160-200% AD);
// bin passive calcs PassiveDamageTotal (3% + 0.04% per bonus AD of max health, true) and RDamageTotal (all four Grand Challenge
// vitals); wiki Fiora/Duelist's Dance, Grand Challenge (heal zone for 2-5 s if vitals are hit).
export default {
  id: 'Fiora',
  passive: { trigger: 'perSecond', parts: [dmg('true', 'P:PassiveDamageTotal', { ratioOf: 'targetMaxHealth', scale: 0.25 })], notes: ['one Vital hit every 4 s assumed'] },
  abilities: {
    E: { parts: [{ kind: 'damage', damageType: 'physical', calc: 'AttackTwoPercentTAD', ratioOf: 'ad', ratios: [{ stat: 'ad', coeff: -1 }] }], notes: ['second attack of Bladework: critical strike at 160-200% AD, counted as the bonus over a normal attack; attack speed not modelled'] },
    R: { mix: [{ of: [[0, 1]], hitShare: 0.75 }, { of: [[1, 1]], hitShare: 0.5, recipient: 'self' }], notes: ['three of four vitals hit on average; heal zone when all four are hit or the target dies'] },
  },
} satisfies ChampionOverride;
