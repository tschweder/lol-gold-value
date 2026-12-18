import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Serylda's Grudge (6694) - legendary, 3000 g
// Stats: attackDamage 45, abilityHaste 15, armorPenPercent 35
// Item limit groups: LastWhisper (with Black Cleaver, Terminus, Mortal Reminder, Last Whisper, Lord Dominik's Regards)
//
// Passive texts and bin values (data/research/sr-items.json):
//   6694#0 Bitter Cold: Damaging Abilities Slow enemies below 50% Health by 30% for 1 second.
//       SlowThreshold (constant) value: 50, raw: 0.5, displayMultiplier: 100
//       SlowAmount (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       SlowDuration (constant) value: 1
//   hidden values: {"LethalityAmount":15}

const model: ItemModel = {
  itemId: 6694,
  name: "Serylda's Grudge",
  reviewedPatch: '16.23.1',
  textHash: 'b550b19c279a',
  tunables: {
    slowGold: { label: 'Value of the Bitter Cold slow', default: 150, min: 0, max: 600, step: 25, unit: 'g', help: 'Judgment call. A 30% slow for 1 s from ability damage, only on enemies at or below half health; see the rationale on the effect.' },
  },
  referenceUsers: HINT.adAssassin,
  passives: [
    {
      ref: '6694#0', name: 'Bitter Cold', kind: 'passive',
      effects: [
        {
          id: 'slow', label: 'Abilities slow enemies below 50% health by 30% for 1 s', grade: 'C', type: 'utility', kind: 'slow', estimateGold: { $t: 'slowGold' },
          rationale: 'Market comparison: Rylai\'s Crystal Scepter costs 2600 g for 400 health and 65 ability power (2367 g), so the game sells the same 30% slow for 1 s on ability damage, at any health, for about 230 g. Bitter Cold only works on targets at or below half health, which is about half of the fight (115 g), but that is the half in which a slow decides whether the target escapes, so it is counted at about two thirds of the Rylai\'s price: 150 g. Worth more to champions who hit abilities often, little to champions who mostly attack.',
          sourceKeys: ['SlowThreshold', 'SlowAmount', 'SlowDuration'],
        },
      ],
    },
  ],
  modelNotes: 'The slow is one estimate for every champion; the number of ability hits is not used.',
};

export default model;
