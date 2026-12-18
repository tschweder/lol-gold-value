import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Spear of Shojin (3161) - legendary, 3100 g
// Stats: health 450, attackDamage 45
//
// Passive texts and bin values (data/research/sr-items.json):
//   3161#0 Dragonforce: Gain 25 Basic Ability Haste.
//       AHBase (constant) value: 25
//   3161#1 Focused Will: Dealing damage with Abilities increases your Champion's Ability and Passive damage by 3% for 6 seconds. (stacks 4 times).
//       TooltipValue (constant) value: 3
//       StackDuration (constant) value: 6
//       StackCount (constant) value: 4
//   hidden values: {"SpellDamageIncrease":0.03,"RangedMod":0.5,"CastIDLockout":1}

const model: ItemModel = {
  itemId: 3161,
  name: 'Spear of Shojin',
  reviewedPatch: '16.23.1',
  textHash: '4957406e279b',
  tunables: {
    focusedWillAverage: { label: 'Average Focused Will bonus', default: 8, min: 0, max: 12, step: 1, unit: '%', help: '3% per stack, 4 stacks, each ability hit adds one and the hit that adds a stack is not yet amplified by it. 8% = a champion who lands an ability every 1.5 to 2 s over a 10 s fight; 11% for rapid casters, 3 to 5% for champions with one or two ability hits per fight.' },
  },
  referenceUsers: HINT.fighter,
  passives: [
    {
      ref: '3161#0', name: 'Dragonforce', kind: 'passive',
      effects: [
        { id: 'basic-haste', label: '25 basic ability haste', grade: 'A', type: 'stat', stats: { basicAbilityHaste: 25 }, uptime: 1, sourceKeys: ['AHBase'] },
      ],
    },
    {
      ref: '3161#1', name: 'Focused Will', kind: 'passive',
      effects: [
        {
          id: 'amp', label: 'Ability and passive damage +3% per stack (up to 12%)', grade: 'B', type: 'damageAmp',
          percent: { $t: 'focusedWillAverage' }, appliesTo: 'abilities', uptime: 1,
          notes: 'Stacks last 6 s and are refreshed by ability damage. The game files carry a ranged modifier of 0.5 that is not applied (the wiki records its removal from the tooltip as a bug fix): melee and ranged both get 3% per stack.',
          sourceKeys: ['TooltipValue', 'StackCount', 'StackDuration', 'SpellDamageIncrease'],
        },
      ],
    },
  ],
  modelNotes: 'The amplifier applies to the champion\'s own ability and passive damage only; item procs are not amplified in the game either.',
};

export default model;
