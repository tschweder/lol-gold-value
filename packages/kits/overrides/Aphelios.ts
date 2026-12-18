import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Aphelios — five weapons, two equipped at a time; Q is the main-hand weapon's ability (bin sibling spells
// ApheliosCalibrumQ SpellDamage, ApheliosGravitumQ Damage, ApheliosInfernumQ QWaveDamage (+110% AD attack), ApheliosCrescendumQ
// TurretDamage per sentry shot, ApheliosSeverumQ: 6+ attacks at 20-41% AD — a product in the bin). Values scale with champion level,
// not rank. W swaps weapons (not a toggle), E is the weapon queue. Moonlight Vigil: bin MaxDamage, then an attack on everyone hit.
export default {
  id: 'Aphelios',
  parseQuality: 'partial',
  notes: ['weapon system: Q is the average of the five weapon abilities (level-scaled); weapon-specific attack effects (Severum healing, Gravitum slow, Infernum splash, Crescendum chakrams) are not modelled'],
  abilities: {
    Q: {
      parts: [{
        kind: 'damage', damageType: 'physical',
        calc: [['ApheliosCalibrumQ:SpellDamage', 0.2], ['ApheliosGravitumQ:Damage', 0.2], ['ApheliosInfernumQ:QWaveDamage', 0.2], ['ApheliosCrescendumQ:TurretDamage', 0.6]],
        ratios: [{ stat: 'ad', coeff: 0.58 }],
      }],
      approx: 'mean of the five weapon abilities: Calibrum shot, Gravitum root, Infernum wave + its 110% AD attack, three Crescendum sentry shots, and Severum as 6 attacks at 30% AD',
    },
    W: { isToggle: false, notes: ['weapon swap: no parts'] },
    // QA (ultimate table): the blast explodes around the first champion hit (area, the wrapper spell has no area tag) and Aphelios then attacks
    // everyone hit with his main-hand weapon (wiki Moonlight Vigil): the follow-up attack (100% AD, can crit) is added; weapon-specific bonuses are not.
    R: { trusted: true, targeting: 'aoe', addParts: [{ kind: 'damage', damageType: 'physical', ratios: [{ stat: 'ad', coeff: 1 }], canCrit: true }], notes: ['explosion plus the follow-up attack on everyone hit; the weapon-specific bonus is not added'] },
  },
} satisfies ChampionOverride;
