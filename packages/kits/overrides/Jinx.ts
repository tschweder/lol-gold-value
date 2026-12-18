import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Jinx/Switcheroo! — toggle between Pow-Pow (attack speed) and Fishbones (attacks cost 20 mana, deal 110% AD in an area);
// the 110% in the bin is the whole rocket attack, not on-hit bonus damage. Super Mega Death Rocket!: 10-100% of the flat damage by
// distance (bin DamageFloor / DamageMax) plus 25/30/35% of missing health (data value PercentDamage); stops at the first champion.
export default {
  id: 'Jinx',
  passive: null,
  abilities: {
// QA round 2 (audit B3 / release-fixlist D6): Switcheroo! had no part, so her signature steroid was worth nothing and Zap! carried 37% of her damage. Pow-Pow at three Rev'd up
    // stacks gives 30/55/80/105/130% bonus attack speed (bin MinigunAttackSpeedMax = wiki "Maximum Attack Speed"): expressed like Master Yi's
    // Highlander as extra attacks per second = bonus % x 0.625 (her attack speed ratio) x 100% AD, crit-capable, while the toggle is on. Fishbones
    // (110% AD in an area, 20 mana per attack, -10% bonus attack speed) is the alternative and is not added on top.
    Q: { parts: [{ kind: 'damage', damageType: 'physical', calc: 'MinigunAttackSpeedMax', ratioOf: 'ad', percentPoints: true, scale: 0.625, perSecond: true, canCrit: true }], cost: [0, 0, 0, 0, 0], maxTargets: 1,
      approx: 'weapon toggle expressed as the minigun at full stacks: extra attacks per second (bonus attack speed x 0.625 x AD); rockets (110% AD splash, 20 mana per attack) are the alternative' },
    // Zap!: cooldown 8/7/6/5/4 s and 10-210 (+140% AD) agree with the wiki. It is a narrow, slow skillshot (first enemy hit) that she stands still to
    // cast: 60% landed (the first pass counted every cast as a hit).
    W: { patch: { 0: { hitShare: 0.6 } }, notes: ['narrow skillshot with a long cast time: 60% landed'] },
    E: { patch: { 0: { hitShare: 0.4 } } },
    R: { parts: [dmg('physical', [['DamageFloor', 0.5], ['DamageMax', 0.5]]), dmg('physical', 'PercentDamage', { ratioOf: 'targetMissingHealth', percentPoints: true })], maxTargets: 1, notes: ['flat part at mid distance; missing-health part in full'] },
  },
} satisfies ChampionOverride;
