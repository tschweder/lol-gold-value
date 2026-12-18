import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Rod of Ages (6657) - legendary, 2600 g
// Stats: health 350, mana 500, abilityPower 45
// Item limit groups: EternityItems (with Catalyst of Aeons)
//
// Passive texts and bin values (data/research/sr-items.json):
//   6657#0 Timeless: This item gains 10 Health, 30 Mana and 3 Ability Power every 60 seconds up to 10 times. Upon reaching max stacks, gain a level.
//       HealthPerStack (constant) value: 10
//       ManaPerStack (constant) value: 30
//       APPerStack (constant) value: 3
//       SecondsPerStack (constant) value: 60
//       MaxStacks (constant) value: 10
//   6657#1 Eternity: Taking damage from champions restores 10% of the damage as Mana. / Casting an ability heals for 25% of Mana spent.
//       EternityManaRestore (constant) value: 10, raw: 0.1, displayMultiplier: 100
//       EternityHealthRestore (constant) value: 25, raw: 0.25, displayMultiplier: 100
//   hidden values: {"EternityMaxHealPerCast":20,"EternityCDPerCast":1}

const model: ItemModel = {
  itemId: 6657,
  name: 'Rod of Ages',
  reviewedPatch: '16.23.1',
  textHash: '2b5e4c5636f8',
  tunables: {
    timelessStacks: { label: 'Average Timeless stacks', default: 7, min: 0, max: 10, step: 1, unit: 'stacks', help: 'One stack per minute owned, up to 10. Averaged over the first 15 minutes you own it that is about 7; set 10 for the finished item.' },
    levelGold: { label: 'Value of the bonus level', default: 250, min: 0, max: 700, step: 25, unit: 'g', help: 'Judgment call. A level is roughly 500 g of base stats plus an ability point, but you only get it after 10 minutes and it is lost at level 18; see the rationale on the effect.' },
    damageTakenHundreds: { label: 'Champion damage taken per fight cycle (hundreds)', default: 15, min: 0, max: 60, step: 1, unit: '× 100 damage', help: 'Damage from champions you take between one fight and the next, before your resistances, in hundreds. You get 10% of it back as mana: 15 means 1500 damage and 150 mana.' },
  },
  referenceUsers: HINT.apBruiser,
  passives: [
    {
      ref: '6657#0', name: 'Timeless', kind: 'passive',
      effects: [
        {
          id: 'stacks', label: '10 health, 30 mana and 3 ability power per minute, up to 10 times', grade: 'B', type: 'stat',
          stats: { health: 10, mana: 30, abilityPower: 3 }, uptime: 1, stacks: { max: 10, average: { $t: 'timelessStacks' } },
          sourceKeys: ['HealthPerStack', 'ManaPerStack', 'APPerStack', 'SecondsPerStack', 'MaxStacks'],
        },
        {
          id: 'level', label: 'Gain a level at 10 stacks', grade: 'C', type: 'utility', kind: 'other', estimateGold: { $t: 'levelGold' },
          rationale: 'One level in the mid game gives a typical champion about 110 health, 5 armor, 2 magic resist and 45 mana (about 480 g at the wiki prices, leaving out the attack damage and attack speed a mage barely uses) plus an ability point: roughly 500 g. It arrives 10 minutes after the purchase and stops existing once you reach level 18, so it is counted at half: 250 g.',
          sourceKeys: ['MaxStacks'],
        },
      ],
    },
    {
      ref: '6657#1', name: 'Eternity', kind: 'passive', uniqueGroup: 'Eternity',
      effects: [
        {
          id: 'mana-from-damage', label: 'Restore mana equal to 10% of champion damage taken', grade: 'B', type: 'resource',
          // 10 mana per 100 damage taken; the tunable is the damage taken in hundreds
          manaRestore: { base: 10 },
          trigger: { kind: 'oncePerFight', times: { $t: 'damageTakenHundreds' } },
          notes: 'The schema cannot read damage taken, so it is a tunable (in hundreds of pre-mitigation damage per fight cycle) and does not follow the scenario. Worth nothing without mana. Encoded the same way as Catalyst of Aeons, which has the same passive.',
          sourceKeys: ['EternityManaRestore'],
        },
        {
          id: 'heal-from-mana', label: 'Heal for 25% of mana spent (at most 20 per cast)', grade: 'B', type: 'heal',
          // 25% (EternityHealthRestore) × an assumed cost of 5% of maximum mana per cast, capped at the hidden 20 per cast
          amount: { ratios: [{ stat: 'maxMana', coeff: 0.0125 }], cap: 20 },
          trigger: { kind: 'onAbilityHit', cooldown: 1, perCast: true },
          notes: 'The tooltip gives 25% of mana spent without a limit; the bin (hidden EternityMaxHealPerCast 20, EternityCDPerCast 1) and the wiki cap it at 20 health per cast, and the cap is used. The schema has no "mana spent" quantity and no per-cast trigger: an ability is assumed to cost 5% of maximum mana, and casts are counted as damaging ability hits, at most one per second. With this item\'s mana most casts reach the cap. Tying it to maximum mana makes it zero for champions without mana. Encoded the same way as Catalyst of Aeons.',
          sourceKeys: ['EternityHealthRestore', 'EternityMaxHealPerCast', 'EternityCDPerCast'],
        },
      ],
    },
  ],
  modelNotes: 'The stat block is the item at purchase; the Timeless stacks are valued at their average, not at the maximum. The bonus level is an estimate.',
};

export default model;
