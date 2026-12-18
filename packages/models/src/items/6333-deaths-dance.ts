import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Death's Dance (6333) - legendary, 3300 g
// Stats: attackDamage 60, armor 50, abilityHaste 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   6333#0 Ignore Pain: 30% (melee) / 10% (ranged) of damage taken is dealt to you over 3 seconds instead.
//       MeleeItemCalcValue (calculation) flat: 30, unit: "percent"
//       RangedItemCalcValue (calculation) flat: 10, unit: "percent"
//       BleedDurationWorst (constant) value: 3
//   6333#1 Defy: When a champion that you damaged within 3 seconds dies, cleanse Ignore Pain's remaining damage and restore 0.75 x attackDamage:bonus Health over 2 seconds.
//       TakedownWindow (constant) value: 3
//       HealTotal (calculation) flat: 0, ratios: [{"per":"attackDamage:bonus","coefficient":0.75}]
//       HealDuration (constant) value: 2
//   hidden values: {"MS":0.4}

const model: ItemModel = {
  itemId: 6333,
  name: "Death's Dance",
  reviewedPatch: '16.23.1',
  textHash: 'e203222ebf77',
  tunables: {
    painStored: { label: 'Recent damage still stored when it is wiped', default: 0.3, min: 0, max: 1, step: 0.05, unit: 'share of max health', help: 'Ignore Pain only delays damage. What is still stored when you die, or when a takedown cleanses it, is damage you never really took. 0.3 = you lost 60% of your max health in the last 3 s and half of the delayed part was still waiting. Burst raises it, slow fights and fights you leave alive without a takedown lower it.' },
    takedownsPerFight: { label: 'Takedowns per fight', default: 1, min: 0, max: 5, step: 0.25, unit: 'takedowns', help: 'Champions that die within 3 s of your damage, per fight. Each one triggers the Defy heal.' },
  },
  referenceUsers: HINT.fighter,
  passives: [
    {
      ref: '6333#0', name: 'Ignore Pain', kind: 'passive',
      effects: [
        {
          id: 'delayed-damage', label: '30% (melee) / 10% (ranged) of damage taken is delayed over 3 s', grade: 'B', type: 'shield',
          amount: { ratios: [{ stat: 'maxHealth', coeff: 0.3, rangedCoeff: 0.1 }] },
          trigger: { kind: 'oncePerFight' }, effectiveness: { $t: 'painStored' },
          notes: 'Delayed damage is not reduced, so this is not a damage reduction. It is counted like a one-time shield equal to the stored damage that is wiped once per fight: 30% (10% ranged) × the share of your max health in the tunable. Wiping happens either because you die with damage still stored or because Defy cleanses it. The wiki specifies post-mitigation physical and magic damage, repaid as true damage.',
          sourceKeys: ['MeleeItemCalcValue', 'RangedItemCalcValue', 'BleedDurationWorst'],
        },
      ],
    },
    {
      ref: '6333#1', name: 'Defy', kind: 'passive',
      effects: [
        {
          id: 'cleanse-stored', label: 'Takedown: remove the remaining stored damage', grade: 'B', type: 'ignored',
          reason: 'Counted inside Ignore Pain: the stored damage is counted as never taken once per fight, whether a takedown cleanses it or you die before it is dealt. Counting the cleanse again would double it.',
        },
        {
          id: 'heal', label: 'Takedown: heal 75% of bonus AD over 2 s', grade: 'B', type: 'heal',
          amount: { ratios: [{ stat: 'bonusAd', coeff: 0.75 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'takedownsPerFight' } },
          notes: 'Bonus AD includes the item\'s own 60.',
          sourceKeys: ['HealTotal', 'HealDuration', 'TakedownWindow'],
        },
      ],
    },
  ],
  modelNotes: 'The time bought by the delay (more attacks, more life steal before dying) is not modelled beyond the stored damage itself. The game files carry a move speed value (0.4) that the current tooltip does not mention; it is not modelled.',
};

export default model;
