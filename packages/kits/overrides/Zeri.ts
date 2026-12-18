import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Zeri/Burst Fire — replaces her basic attack (7 rounds totalling 22-38 + 102-110% AD, cooldown scales with attack speed;
// the Cooldown field is 0). It is therefore counted through autoUptime, with its difference to a 100% AD attack as on-hit damage.
export default {
  id: 'Zeri',
  parseQuality: 'partial',
  notes: ['Burst Fire replaces her basic attack and its rate follows attack speed: modelled as attacks (autoUptime) plus an on-hit difference, not as an ability cast'],
  passive: { name: 'Burst Fire (Q)', trigger: 'onHit', parts: [{ kind: 'damage', damageType: 'physical', calc: 'Q:ActiveDamageThatCanCrit', ratios: [{ stat: 'ad', coeff: -1 }], canCrit: true }], notes: ['Burst Fire relative to a normal attack'] },
  abilities: {
    Q: { parts: [], notes: ['is her attack: counted via autoUptime and the on-hit passive'] },
    // QA (second pass, former "unresolved" record Zeri.E.parts.missing): bin ZeriE BonusDamageTotal = 22/24/26/28/30 (+20% AP) magic damage on-hit on
    // the first target of every Burst Fire for BuffDuration = 5 s (crit-scaling, CritScalingMod 1) = wiki "Burst Fire Bonus Magic Damage 22 to 30 (+20% AP)".
    // Six Burst Fires in the 5 s window (about 1.2 per second) are counted. The pierce damage to enemies behind the first (80-100%) is not counted, and
    // neither is the cooldown refund per attack (0.5 s, 1.5 s on a crit), so the 24-18 s cooldown is an upper bound.
    E: { parts: [dmg('magic', 'BonusDamageTotal', { scale: 6, canCrit: true, hitShare: 0.9 })], maxTargets: 1, notes: ['bonus magic damage on six Burst Fires during the 5 s buff; pierce damage and the cooldown refund per attack are not modelled'] },
    W: { patch: { 0: { canCrit: true } }, maxTargets: 1, notes: ['hits the first enemy only (the area laser needs terrain)'] },
    R: { drop: [1], notes: ['Overcharge stacks (move speed, chaining attacks) not modelled'] },
  },
} satisfies ChampionOverride;
