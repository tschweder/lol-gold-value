import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Spirit Visage (3065) - legendary, 2700 g
// Stats: health 400, magicResist 50, abilityHaste 10, baseHealthRegenPercent 100
//
// Passive texts and bin values (data/research/sr-items.json):
//   3065#0 Boundless Vitality: Heals and Shields on you are increased by 25%.
//       HealingIncrease (constant) value: 25, raw: 0.25, displayMultiplier: 100
//   hidden values: {"ShieldIncrease":0.25}

const model: ItemModel = {
  itemId: 3065,
  name: 'Spirit Visage',
  reviewedPatch: '16.23.1',
  textHash: 'd9e8ced15dca',
  tunables: {
    healingFromOthers: { label: 'Healing and shielding from allies, runes and other items per fight', default: 150, min: 0, max: 1500, step: 25, unit: 'health', help: 'What the fight model cannot see: a support\'s heal or shield, a rune, another item\'s heal. 150 is one small heal; raise it with an enchanter on your team.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '3065#0', name: 'Boundless Vitality', kind: 'passive',
      effects: [
        {
          id: 'heal-amp', label: 'Heals and shields on you are 25% larger', grade: 'B', type: 'healingReceived',
          percent: 25, externalHealing: { $t: 'healingFromOthers' },
          notes: 'Healing and shielding RECEIVED, not heal and shield power: it enlarges what your own abilities, vamp and regeneration give you in the fight, plus a tunable amount from allies, runes and other items the fight model does not see. It does nothing for the heals you give to allies.',
          sourceKeys: ['HealingIncrease', 'ShieldIncrease'],
        },
      ],
    },
  ],
  modelNotes: 'Not modelled: the larger life steal and omnivamp as stats (the wiki says the passive raises those stats by 25%; the vamp healing itself is enlarged here), and health regeneration as a stat (the wiki says it is also increased by 25%; the game tooltip does not mention it). Healing from allies is a tunable amount. In a build the amplifier does not enlarge heals from other items.',
};

export default model;
