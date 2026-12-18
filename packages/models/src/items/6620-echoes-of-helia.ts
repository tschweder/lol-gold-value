import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Echoes of Helia (6620) - legendary, 2200 g
// Stats: health 200, abilityPower 35, abilityHaste 20, baseManaRegenPercent 125
//
// Passive texts and bin values (data/research/sr-items.json):
//   6620#0 Soul Siphon: Gain 30% of pre-mitigation damage dealt to champions as Soul Charges, up to 80-250 (lvl 1-18) Charges. Healing or Shielding an ally consumes all Soul Charges to restore 100% of that value as Health.
//       DamageStorageRate (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       MaxCharges (calculation) flat: byLevel[80,90,100,110,120,130,140,150,160,170,180,190,200,210,220,230,240,250]
//       ChargeToHealConversion (constant) value: 100, raw: 1, displayMultiplier: 100
//   hidden values: {"MinimumHealToTrigger":10}

const model: ItemModel = {
  itemId: 6620,
  name: 'Echoes of Helia',
  reviewedPatch: '16.23.1',
  textHash: '39b84b0bc26f',
  tunables: {
    barsPerAlly: { label: 'Full Soul Charge bars healed per ally per fight', default: 0.75, min: 0, max: 3, step: 0.25, unit: 'bars', help: 'How many full bars of Soul Charges each nearby ally receives in a fight (the scenario counts 2 allies). You usually start a fight charged; refilling needs pre-mitigation damage of 3.3 times the bar. 0.75 per ally = one and a half bars per fight in total.' },
  },
  referenceUsers: HINT.enchanter,
  passives: [
    {
      ref: '6620#0', name: 'Soul Siphon', kind: 'passive',
      effects: [
        {
          id: 'soul-heal', label: 'Stored damage heals an ally: up to 80 to 250 per release', grade: 'B', type: 'heal', beneficiary: 'ally',
          amount: { base: [80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 210, 220, 230, 240, 250] },
          trigger: { kind: 'oncePerFight', times: { $t: 'barsPerAlly' } },
          notes: 'Charges come from 30% of your pre-mitigation damage to champions and are released by healing or shielding an ally, so the passive needs a heal or shield for allies in your kit (`requires`). The amount encoded is the cap; how often you fill and release it is the tunable.',
          sourceKeys: ['MaxCharges', 'DamageStorageRate', 'ChargeToHealConversion'],
          requires: { allyHealOrShield: true },
        },
      ],
    },
  ],
  modelNotes: 'The link between the holder\'s actual damage and the charges gained is not modelled; the cap by level is. The hidden MinimumHealToTrigger (10) is ignored.',
};

export default model;
