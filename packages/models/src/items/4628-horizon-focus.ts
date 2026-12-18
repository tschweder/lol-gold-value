import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Horizon Focus (4628) - legendary, 2700 g
// Stats: abilityPower 75, abilityHaste 25
//
// Passive texts and bin values (data/research/sr-items.json):
//   4628#0 Hypershot: Dealing Ability damage to champions at 600 range or greater Reveals them for 6 seconds. Deal 10% increased damage to enemies Revealed by Hypershot.
//       SnipeRange (constant) value: 600
//       BuffDuration (constant) value: 6
//       DamageAmp (constant) value: 10, raw: 0.1, displayMultiplier: 100
//   4628#1 Focus (cooldown 30 s): When Hypershot is triggered, Reveal all other enemy champions within 1400 range of them for 3 seconds.
//       Cooldown (constant) value: 30
//       VisionRadius (constant) value: 1400
//       SecondaryBuffDuration (constant) value: 3
//   hidden values: {"ItemCooldown":30,"VisionDuration":2}

const model: ItemModel = {
  itemId: 4628,
  name: 'Horizon Focus',
  reviewedPatch: '16.23.1',
  textHash: '893366b0fe96',
  tunables: {
    hypershotUptime: { label: 'Damage that lands on Hypershot-marked enemies', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share of damage', help: 'Share of your damage dealt to enemies carrying the 6 s mark. An ability hit from 600 or more units applies it and benefits from it. Long-range mages keep it near 0.8; champions who fight inside 600 units get close to 0.' },
    revealGold: { label: 'Value of revealing the marked champion', default: 30, min: 0, max: 200, step: 5, unit: 'g', help: 'Vision convention: a Control Ward is 75 g, a Stealth Ward 30 g. Counted as one Stealth Ward over the time the item is held.' },
    focusGold: { label: 'Value of the area reveal', default: 30, min: 0, max: 200, step: 5, unit: 'g', help: 'Vision convention: a Control Ward is 75 g, a Stealth Ward 30 g. Counted as one Stealth Ward over the time the item is held.' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '4628#0', name: 'Hypershot', kind: 'passive',
      effects: [
        {
          id: 'amp', label: '10% more damage to enemies marked by Hypershot', grade: 'B', type: 'damageAmp',
          percent: 10, appliesTo: 'all', uptime: { $t: 'hypershotUptime' },
          notes: 'Needs an ability hit from 600 or more units away (measured from where you cast). The kit data has no ability ranges, so the condition is approximated by attack type: ranged champions get it at the uptime tunable, melee champions do not (wrong for the few melee champions with a long skill shot).',
          sourceKeys: ['DamageAmp', 'SnipeRange', 'BuffDuration'],
          requires: { attackType: 'ranged' },
        },
        {
          id: 'reveal', label: 'Reveals the marked champion for 6 s', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'revealGold' },
          rationale: 'Vision convention: the Control Ward (75 g) is the anchor and a Stealth Ward, which watches an area for 90 to 120 s, is 30 g. A 6 s reveal of one champion you have already hit stops them slipping into a brush or stealth and does nothing the rest of the time; all the reveals over the time the item is held are counted as one Stealth Ward: 30 g.',
          sourceKeys: ['BuffDuration'],
        },
      ],
    },
    {
      ref: '4628#1', name: 'Focus', kind: 'passive',
      effects: [
        {
          id: 'area-reveal', label: 'Reveals other enemy champions within 1400 units for 3 s', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'focusGold' },
          rationale: 'Vision convention: the Control Ward (75 g) is the anchor and a Stealth Ward is 30 g. A 3 s reveal of every champion around your target, once per fight, shows a flank or an ambush now and then; counted as one Stealth Ward over the time the item is held: 30 g.',
          notes: 'The wiki says the enemies revealed by Focus also receive Hypershot\'s mark for 3 s (so they take the 10% too); the tooltip only mentions the reveal. That extra damage is left to the Hypershot uptime tunable.',
          sourceKeys: ['Cooldown', 'VisionRadius', 'SecondaryBuffDuration'],
        },
      ],
    },
  ],
};

export default model;
