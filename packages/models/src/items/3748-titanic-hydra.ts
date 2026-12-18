import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Titanic Hydra (3748) - legendary, 3300 g
// Stats: health 600, attackDamage 40
// Item limit groups: CleaveItems (with Profane Hydra, Stridebreaker, Tiamat, Ravenous Hydra); {3541a6d4} (with Profane Hydra, Ravenous Hydra)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3748#0 Cleave: Attacks deal 0.01 x maxHealth:total (melee) / 0.005 x maxHealth:total (ranged) physical damage on hit and 0.03 x maxHealth:total (melee) / 0.015 x maxHealth:total (ranged) physical damage to enemies behind the target.
//       OnHitDamageCalc (calculation) flat: 0, ratios: [{"per":"maxHealth:total","coefficient":0.01}], ranged{flat: 0, ratios: [{"per":"maxHealth:total","coefficient":0.005}]}
//       ConeDamageCalc (calculation) flat: 0, ratios: [{"per":"maxHealth:total","coefficient":0.03}], ranged{flat: 0, ratios: [{"per":"maxHealth:total","coefficient":0.015}]}
//   3748#1 [active] Titanic Crescent (cooldown 10 s): Empower your next Cleave to deal 0.04 x maxHealth:total (melee) / 0.02 x maxHealth:total (ranged) bonus physical damage On-Hit and deal 0.09 x maxHealth:total (melee) / 0.045 x maxHealth:total (ranged) bonus physical damage to enemies behind the target.
//       Cooldown (constant) value: 10
//       CalcValueC (calculation) flat: 0, ratios: [{"per":"maxHealth:total","coefficient":0.04}], ranged{flat: 0, ratios: [{"per":"maxHealth:total","coefficient":0.02}]}
//       CalcValueD (calculation) flat: 0, ratios: [{"per":"maxHealth:total","coefficient":0.09}], ranged{flat: 0, ratios: [{"per":"maxHealth:total","coefficient":0.045}]}
//   hidden values: {"PrimaryTargetHPRatio":0.01,"SplashHPRatio":0.03,"MaxProcPerAuto":10}

const model: ItemModel = {
  itemId: 3748,
  name: 'Titanic Hydra',
  reviewedPatch: '16.23.1',
  textHash: '2be7645d9726',
  tunables: {
    coneHitsPerFight: { label: 'Enemies hit by the Cleave cone per fight', default: 3, min: 0, max: 20, step: 0.5, unit: 'hits', help: 'How many times the cone behind your target hits another enemy champion in one fight: about 6 attacks (a typical melee holder) × 0.5 enemies standing behind the target. A duel: 0.' },
    crescentConeHits: { label: 'Enemies behind the target for Titanic Crescent', default: 0.5, min: 0, max: 4, step: 0.25, unit: 'enemies', help: 'Other enemy champions caught in the cone of the empowered attack. A duel: 0. A grouped team: 1 to 2.' },
  },
  referenceUsers: HINT.fighterMelee,
  passives: [
    {
      ref: '3748#0', name: 'Cleave', kind: 'passive', uniqueGroup: 'Cleave',
      effects: [
        {
          id: 'on-hit', label: 'On-hit: 1% (melee) / 0.5% (ranged) of your maximum health', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'maxHealth', coeff: 0.01, rangedCoeff: 0.005 }] },
          trigger: { kind: 'onHit' },
          sourceKeys: ['OnHitDamageCalc'],
        },
        {
          id: 'cone', label: 'Cone behind the target: 3% (melee) / 1.5% (ranged) of your maximum health', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'maxHealth', coeff: 0.03, rangedCoeff: 0.015 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'coneHitsPerFight' } },
          notes: 'The cone only hits enemies other than the attacked one, so it is not multiplied by the scenario\'s enemies hit; the tunable is the number of secondary hits and does not follow the holder\'s attack speed.',
          sourceKeys: ['ConeDamageCalc'],
        },
      ],
    },
    {
      ref: '3748#1', name: 'Titanic Crescent', kind: 'active',
      effects: [
        {
          id: 'crescent', label: 'Empowered attack: +4% (melee) / 2% (ranged) of your maximum health', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'maxHealth', coeff: 0.04, rangedCoeff: 0.02 }] },
          trigger: { kind: 'periodic', cooldown: 10 },
          notes: 'The 10 s cooldown starts after the empowered attack lands, so a 10 s fight has one.',
          sourceKeys: ['CalcValueC', 'Cooldown'],
        },
        {
          id: 'crescent-cone', label: 'Empowered cone: +9% (melee) / 4.5% (ranged) of your maximum health', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'maxHealth', coeff: 0.09, rangedCoeff: 0.045 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'crescentConeHits' } },
          sourceKeys: ['CalcValueD', 'Cooldown'],
        },
      ],
    },
  ],
  modelNotes: 'Damage to minions, monsters and structures is not valued. The attack reset that the active gives in game is not in the tooltip and is not modelled.',
};

export default model;
