import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Diadem of Songs (2530) - legendary, 2250 g
// Stats: health 200, mana 1000, baseManaRegenPercent 100, healShieldPowerPercent 8
// Item limit groups: {f842a497} (with Whispering Circlet)
//
// Passive texts and bin values (data/research/sr-items.json):
//   2530#0 Harmony: Gain 0.005 x resource(mana):bonus% Heal and Shield Power.
//       BonusHSPCalc (calculation) flat: 0, ratios: [{"per":"resource(mana):bonus","coefficient":0.005}]
//   2530#1 Consonance: While you or any ally you've healed or shielded in the last 3 seconds is in combat with champions, each second, heal the lowest health nearby ally champion for 0.008 x resource(mana):total.
//       AllyCombatDuration (constant) value: 3
//       ManaToHeal (calculation) flat: 0, ratios: [{"per":"resource(mana):total","coefficient":0.008}]
//   hidden values: {"PercentManaToHeal":0.01,"AllyRangeCheck":900}

const model: ItemModel = {
  itemId: 2530,
  name: 'Diadem of Songs',
  reviewedPatch: '16.23.1',
  textHash: '7e51c83b7b7b',
  tunables: {
    combatUptime: { label: 'Share of the fight Consonance is healing', default: 0.9, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'It heals every second while you, or an ally you healed or shielded in the last 3 s, are in combat with champions: almost the whole fight.' },
  },
  referenceUsers: HINT.enchanter,
  passives: [
    {
      ref: '2530#0', name: 'Harmony', kind: 'passive',
      effects: [
        {
          id: 'hsp-from-mana', label: 'Heal and shield power equal to 0.5% of bonus mana', grade: 'A', type: 'stat',
          stats: { healShieldPowerPercent: { ratios: [{ stat: 'bonusMana', coeff: 0.005 }] } }, uptime: 1,
          notes: 'Bonus mana includes the item\'s own 1000 (5%). Nothing for champions without mana.',
          sourceKeys: ['BonusHSPCalc'],
        },
      ],
    },
    {
      ref: '2530#1', name: 'Consonance', kind: 'passive',
      effects: [
        {
          id: 'heal', label: 'Each second in combat: heal the lowest ally for 0.8% of your max mana', grade: 'B', type: 'heal', beneficiary: 'oneAlly',
          amount: { ratios: [{ stat: 'maxMana', coeff: 0.008 }] },
          trigger: { kind: 'perSecond', uptime: { $t: 'combatUptime' } },
          notes: 'One ally per tick (`oneAlly`). The tooltip and the calculation in the game data use 0.8% of total mana; a hidden constant says 1%. 0.8% is used. Your heal and shield power applies.',
          sourceKeys: ['ManaToHeal', 'AllyCombatDuration', 'AllyRangeCheck'],
        },
      ],
    },
  ],
  modelNotes: 'Not sold in the shop: Whispering Circlet transforms into it at 360 Manaflow stacks, so the 2250 g is the price of the Circlet. This row values the finished item; the stacking time is on the Whispering Circlet row.',
};

export default model;
