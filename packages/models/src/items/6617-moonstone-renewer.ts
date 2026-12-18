import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Moonstone Renewer (6617) - legendary, 2200 g
// Stats: health 200, abilityPower 25, abilityHaste 20, baseManaRegenPercent 125
//
// Passive texts and bin values (data/research/sr-items.json):
//   6617#0 Starlit Grace: Healing or shielding an ally chains the effect to another ally (excluding yourself), healing 30% or shielding 35% of the original amount.
//       ChainHeal (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       ChainShield (constant) value: 35, raw: 0.35, displayMultiplier: 100
//   hidden values: {"EffectRange":800,"SingleHeal":0.3,"SingleShield":0.35}

const model: ItemModel = {
  itemId: 6617,
  name: 'Moonstone Renewer',
  reviewedPatch: '16.23.1',
  textHash: '39f6c00449c9',
  tunables: {
    chainUseful: { label: 'Share of the chained healing that is useful', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The chain goes to the most wounded other ally within 800 units, or to the same ally again if nobody else is near. It is wasted when that ally is at full health or takes no more damage.' },
  },
  referenceUsers: HINT.enchanter,
  passives: [
    {
      ref: '6617#0', name: 'Starlit Grace', kind: 'passive',
      effects: [
        {
          id: 'chain', label: 'Heals and shields on allies chain for 30% / 35%', grade: 'B', type: 'healingGiven',
          percent: 30, uptime: { $t: 'chainUseful' },
          notes: 'The chain repeats 30% of a heal (35% of a shield) on another ally: 30% more healing given to allies, for the share of chains that find a useful target. Heals and shields on yourself do not chain and are not counted. Priced like every point of health given to an ally: at the health price.',
          sourceKeys: ['ChainHeal', 'ChainShield', 'SingleHeal', 'SingleShield', 'EffectRange'],
          requires: { allyHealOrShield: true },
        },
      ],
    },
  ],
  modelNotes: 'Worth nothing to champions who cannot heal or shield allies (`requires`). The generic value is the mean over enchanters who can.',
};

export default model;
