import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Catalyst of Aeons (3803) - epic, 1300 g
// Stats: health 300, mana 375
// Item limit groups: EternityItems (with Rod of Ages)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3803#0 Eternity: Restores 10% of the damage taken from champions as Mana. / Casting an Ability heals for 25% of Mana spent.
//       EternityManaRestore (constant) value: 10, raw: 0.1, displayMultiplier: 100
//       EternityHealthRestore (constant) value: 25, raw: 0.25, displayMultiplier: 100
//   hidden values: {"EternityMaxHealPerCast":20,"EternityCDPerCast":1}

const model: ItemModel = {
  itemId: 3803,
  name: 'Catalyst of Aeons',
  reviewedPatch: '16.23.1',
  textHash: 'a626a62e23c3',
  tunables: {
    damageTakenHundreds: { label: 'Champion damage taken per fight cycle (hundreds)', default: 15, min: 0, max: 60, step: 1, unit: '× 100 damage', help: 'Damage from champions you take between one fight and the next, before your resistances, in hundreds. You get 10% of it back as mana: 15 means 1500 damage and 150 mana.' },
  },
  referenceUsers: HINT.mana,
  passives: [
    {
      ref: '3803#0', name: 'Eternity', kind: 'passive', uniqueGroup: 'Eternity',
      effects: [
        {
          id: 'mana-from-damage', label: 'Restore mana equal to 10% of champion damage taken', grade: 'B', type: 'resource',
          // 10 mana per 100 damage taken; the tunable is the damage taken in hundreds
          manaRestore: { base: 10 },
          trigger: { kind: 'oncePerFight', times: { $t: 'damageTakenHundreds' } },
          notes: 'The schema cannot read damage taken, so it is a tunable (in hundreds of pre-mitigation damage per fight cycle) and does not follow the scenario. Worth nothing without mana.',
          sourceKeys: ['EternityManaRestore'],
        },
        {
          id: 'heal-from-mana', label: 'Heal for 25% of mana spent (at most 20 per cast)', grade: 'B', type: 'heal',
          // 25% (EternityHealthRestore) × an assumed cost of 5% of maximum mana per cast, capped at the hidden 20 per cast
          amount: { ratios: [{ stat: 'maxMana', coeff: 0.0125 }], cap: 20 },
          trigger: { kind: 'onAbilityHit', cooldown: 1, perCast: true },
          notes: 'The schema has no "mana spent" quantity and no per-cast trigger. An ability is assumed to cost 5% of maximum mana (60 mana on a 1200 pool gives 15 health), capped at the game\'s 20 health per cast (80 mana), and casts are counted as damaging ability hits, at most one per second (hidden EternityCDPerCast 1). Tying it to maximum mana makes it zero for champions without mana.',
          sourceKeys: ['EternityHealthRestore', 'EternityMaxHealPerCast', 'EternityCDPerCast'],
        },
      ],
    },
  ],
  modelNotes: 'The heal ignores casts that deal no damage and counts every tick of a damage-over-time ability as a cast (up to one per second), which is close to the game\'s rule for toggles (20 per second).',
};

export default model;
