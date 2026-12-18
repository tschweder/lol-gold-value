import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Cryptbloom (3137) - legendary, 3000 g
// Stats: abilityPower 75, abilityHaste 20, magicPenPercent 30
// Item limit groups: VoidPen (with Terminus, Blighting Jewel, Bloodletter's Curse, Void Staff)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3137#0 Life from Death (cooldown 60 s): When a champion that you damaged within 3 seconds dies, a nova spreads from their corpse that heals for 100 + 0.2 x abilityPower:total.
//       Cooldown (constant) value: 60
//       TakedownWindow (constant) value: 3
//       TotalHealAmount (calculation) flat: 100, ratios: [{"per":"abilityPower:total","coefficient":0.2}]
//   hidden values: {"ItemCooldown":60}

const model: ItemModel = {
  itemId: 3137,
  name: 'Cryptbloom',
  reviewedPatch: '16.23.1',
  textHash: '7f7d4bf2cc79',
  tunables: {
    novasPerFight: { label: 'Novas per fight that reach each teammate', default: 0.5, min: 0, max: 1, step: 0.1, unit: 'per fight', help: 'A takedown within 3 s of your damage triggers the nova (60 s cooldown, so at most one per fight). It only heals teammates standing near the corpse. 0.5 = every second fight, for you and each nearby ally.' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '3137#0', name: 'Life from Death', kind: 'passive',
      effects: [
        {
          id: 'nova', label: 'Takedown nova: heals 100 (+20% AP)', grade: 'B', type: 'heal', beneficiary: 'team',
          amount: { base: 100, ratios: [{ stat: 'ap', coeff: 0.2 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'novasPerFight' } },
          notes: 'The tooltip does not say who is healed; the wiki says you and allied champions hit by the nova. The heal arrives after a kill, when the fight is often already decided, which is part of why the default is low.',
          sourceKeys: ['TotalHealAmount', 'Cooldown', 'TakedownWindow'],
        },
      ],
    },
  ],
};

export default model;
