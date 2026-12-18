import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Actualizer (2522) - legendary, 2800 g
// Stats: mana 300, abilityPower 90, abilityHaste 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   2522#0 [active] Mana Made Real (cooldown 60 s): For 8 seconds, your mana is Empowered. While Empowered, your spells cost 100% more Mana, you gain 15% + 0.005% x resource(mana):bonus increased Ability damage, Shielding, and Healing, and your basic ability cooldowns progress 30% faster.
//       Cooldown (constant) value: 60
//       Duration (constant) value: 8
//       ManaCostIncrease (constant) value: 100, raw: 1, displayMultiplier: 100
//       ManaCalc (calculation) flat: 15, ratios: [{"per":"resource(mana):bonus","coefficient":0.005}], unit: "percent"
//       CooldownTick (constant) value: 30, raw: 0.3, displayMultiplier: 100
//   hidden values: {"OverflowAddition":3,"OverflowRevert":1}

const model: ItemModel = {
  itemId: 2522,
  name: 'Actualizer',
  reviewedPatch: '16.23.1',
  textHash: '34218cd23ccd',
  tunables: {
    empoweredUptime: { label: 'Share of the fight spent Empowered', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'The active lasts 8 s of a 10 s fight (0.8), in the fights where it is ready: 90 / (90 + 60) = 60% of them with its 60 s cooldown (0.8 x 0.6 = 0.48, rounded). Set 0.8 to see the fight in which you press it.' },
  },
  referenceUsers: HINT.manaMage,
  passives: [
    {
      ref: '2522#0', name: 'Mana Made Real', kind: 'active',
      effects: [
        {
          id: 'ability-amp', label: 'Empowered: 15% (+0.5% per 100 bonus mana) more ability damage', grade: 'B', type: 'damageAmp',
          percent: { base: 15, ratios: [{ stat: 'bonusMana', coeff: 0.005 }] }, appliesTo: 'abilities', uptime: { $t: 'empoweredUptime' },
          notes: 'Bonus mana includes the item\'s own 300. Champions without mana cannot use the active at all (`requires`).',
          sourceKeys: ['ManaCalc', 'Duration', 'Cooldown'],
          requires: { usesMana: true },
        },
        {
          id: 'heal-shield-amp', label: 'Empowered: the same bonus to healing and shielding', grade: 'B', type: 'stat',
          stats: { healShieldPowerPercent: { base: 15, ratios: [{ stat: 'bonusMana', coeff: 0.005 }] } }, uptime: { $t: 'empoweredUptime' },
          notes: 'The wiki says the bonus follows the rules of heal and shield power, so it is priced as that stat for the time it is active (worth little to champions who do not heal or shield).',
          sourceKeys: ['ManaCalc', 'Duration'],
          requires: { usesMana: true },
        },
        {
          id: 'cooldown-tick', label: 'Empowered: basic ability cooldowns progress 30% faster', grade: 'B', type: 'stat',
          stats: { basicAbilityHaste: 30 }, uptime: { $t: 'empoweredUptime' },
          notes: 'Cooldowns that tick 30% faster are what 30 ability haste does, so it is priced as 30 basic ability haste for the time it is active. In the game it multiplies with the haste you already have; as a stat it adds to it, which understates it slightly (with 50 haste: 20% faster instead of 30%). The ultimate is not affected.',
          sourceKeys: ['CooldownTick', 'Duration'],
          requires: { usesMana: true },
        },
        {
          id: 'mana-cost', label: 'Empowered: abilities cost 100% more mana', grade: 'B', type: 'manaCost', isCost: true,
          percentMore: 100, uptime: { $t: 'empoweredUptime' }, requires: { usesMana: true },
          notes: 'A genuine cost, so its value is negative. The rotation is run again with doubled mana costs for the time the active is on: with mana to spare it costs nothing, a champion who already runs dry drops the least mana-efficient casts.',
          sourceKeys: ['ManaCostIncrease', 'Duration'],
        },
      ],
    },
  ],
  modelNotes: 'The doubled mana cost while Empowered is valued as a cost (negative line). Champions without mana cannot activate the item: every line requires mana. Not modelled: the bonus to pet damage (wiki).',
};

export default model;
