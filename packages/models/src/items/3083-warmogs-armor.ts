import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Warmog's Armor (3083) - legendary, 3100 g
// Stats: health 1000, baseHealthRegenPercent 100
//
// Passive texts and bin values (data/research/sr-items.json):
//   3083#0 Warmog's Heart: If you have 2000 bonus Health and have not taken damage within 8 seconds, restore 0.03 x maxHealth:total Health per second.
//       HealthThreshold (constant) value: 2000
//       OOCTimerChampion (constant) value: 8
//       TotalHealingTooltip (calculation) flat: 0, ratios: [{"per":"maxHealth:total","coefficient":0.03}]
//   3083#1 Warmog's Vitality: Gain bonus Health equal to 12% of your Item Health.
//       HPAmp (constant) value: 12, raw: 0.12, displayMultiplier: 100
//   hidden values: {"SecondsPerHeal":0.5,"OOCTimer":3}

const model: ItemModel = {
  itemId: 3083,
  name: "Warmog's Armor",
  reviewedPatch: '16.23.1',
  textHash: '0b57581c2904',
  tunables: {
    heartGold: { label: "Value of Warmog's Heart", default: 400, min: 0, max: 1500, step: 50, unit: 'g', help: 'Judgment call. Out-of-combat regeneration of 3% maximum health per second once you have 2000 bonus health; see the rationale on the effect. Set to 0 if you never reach 2000 bonus health.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '3083#0', name: "Warmog's Heart", kind: 'passive',
      effects: [
        {
          id: 'heart', label: 'Out of combat: restore 3% maximum health per second', grade: 'C', type: 'utility', kind: 'other', estimateGold: { $t: 'heartGold' },
          rationale: 'It does nothing inside a fight; it returns you to full health between fights without a recall. Priced like base health regeneration: 100% base health regen costs 300 g and gives a level-11 champion about 3 health per second, some 290 health per 90 s fight cycle, so about 1 g per health restored per cycle. Refilling about 1500 missing health every cycle would be 1500 g. Counted at about a quarter (400 g): it needs 2000 bonus health, which this item alone (1120) does not reach before a second or third health item, it needs 8 s without champion damage, and a recall does the same job for time.',
          sourceKeys: ['HealthThreshold', 'OOCTimerChampion', 'TotalHealingTooltip', 'SecondsPerHeal', 'OOCTimer'],
        },
      ],
    },
    {
      ref: '3083#1', name: "Warmog's Vitality", kind: 'passive',
      effects: [
        {
          id: 'health-amp', label: '+12% of your item health as bonus health', grade: 'A', type: 'statAmp', stat: 'health', percent: 12, scope: 'bonus',
          notes: 'All bonus health on the sheet is treated as item health (the standard loadout is item stats). Health from runes, champion passives and other item passives is not amplified in game.',
          sourceKeys: ['HPAmp'],
        },
      ],
    },
  ],
  modelNotes: "Warmog's Heart is not checked against the 2000 bonus health condition by the engine; the utility estimate carries that as a discount.",
};

export default model;
