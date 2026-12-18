import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Protoplasm Harness (2525) - legendary, 2600 g
// Stats: health 600, abilityHaste 20
// Item limit groups: LifelineItems (with Hexdrinker, Maw of Malmortius, Sterak's Gage, Seraph's Embrace, Immortal Shieldbow, Archangel's Staff)
//
// Passive texts and bin values (data/research/sr-items.json):
//   2525#0 Lifeline (cooldown 90 s): Taking damage that would reduce your Health below 30% causes you to gain 100-300 (lvl 1-18) maximum Health for 5 seconds, then heal 100-400 (lvl 1-18) + 1.75 x armor:bonus + 1.75 x magicResist:bonus Health over the duration. While regenerating Health, you gain 15% increased Size, 10% Move Speed, and 25% Tenacity.
//       Cooldown (constant) value: 90
//       LowHealthThreshold (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       MaxHealthGain (calculation) flat: byLevel[100,111.7647,123.5294,135.2941,147.0588,158.8235,170.5882,182.3529,194.1176,205.8824,217.6471,229.4118,241.1765,252.9412,264.7059,276.4706,288.2353,300]
//       Duration (constant) value: 5
//       TotalHealthRegen (calculation) flat: byLevel[100,117.6471,135.2941,152.9412,170.5882,188.2353,205.8824,223.5294,241.1765,258.8235,276.4706,294.1176,311.7647,329.4118,347.0588,364.7059,382.3529,400], ratios: [{"per":"armor:bonus","coefficient":1.75},{"per":"magicResist:bonus","coefficient":1.75}]
//       SizeIncrease (constant) value: 15, raw: 0.15, displayMultiplier: 100
//       MSAmount (constant) value: 10, raw: 0.1, displayMultiplier: 100
//       TenacityAmount (constant) value: 25, raw: 0.25, displayMultiplier: 100

const model: ItemModel = {
  itemId: 2525,
  name: 'Protoplasm Harness',
  reviewedPatch: '16.23.1',
  textHash: '60d3d3161bac',
  tunables: {
    lifelineUsed: { label: 'Share of the Lifeline health you get to use', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share', help: 'Convention for every Lifeline effect: 0.8. The bonus health lasts 5 s and the heal arrives over the same 5 s; if you die or the fight ends before then, part of it is wasted.' },
    regenBuffUptime: { label: 'Regeneration buff uptime', default: 0.15, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: '5 s of a 10 s fight when Lifeline triggers, and by the Lifeline convention (ready and triggered) that is a third of the fights: 0.5 x 0.33, rounded.' },
    lifelineChance: { label: 'Share of fights in which Lifeline triggers', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share of fights', help: 'Convention for every Lifeline item: in about half of your fights you drop below the threshold while the fight is still undecided. The cooldown is counted separately, against the time between fights.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '2525#0', name: 'Lifeline', kind: 'passive', uniqueGroup: 'Lifeline',
      effects: [
        {
          id: 'bonus-health', label: '100 to 300 temporary maximum health for 5 s', grade: 'B', type: 'shield',
          amount: { base: [100, 111.7647, 123.5294, 135.2941, 147.0588, 158.8235, 170.5882, 182.3529, 194.1176, 205.8824, 217.6471, 229.4118, 241.1765, 252.9412, 264.7059, 276.4706, 288.2353, 300] },
          trigger: { kind: 'lifeline', cooldown: 90, chance: { $t: 'lifelineChance' } }, duration: 5, effectiveness: { $t: 'lifelineUsed' },
          notes: 'Health that is gained for 5 s and then removed is modelled as a 5 s shield. Triggers below 30% health, once per 90 s.',
          sourceKeys: ['MaxHealthGain', 'Duration', 'Cooldown', 'LowHealthThreshold'],
        },
        {
          id: 'heal', label: 'Heal 100 to 400 (+175% bonus armor) (+175% bonus magic resist) over 5 s', grade: 'B', type: 'heal',
          amount: {
            base: [100, 117.6471, 135.2941, 152.9412, 170.5882, 188.2353, 205.8824, 223.5294, 241.1765, 258.8235, 276.4706, 294.1176, 311.7647, 329.4118, 347.0588, 364.7059, 382.3529, 400],
            ratios: [{ stat: 'bonusArmor', coeff: 1.75 }, { stat: 'bonusMr', coeff: 1.75 }],
          },
          trigger: { kind: 'lifeline', cooldown: 90, chance: { $t: 'lifelineChance' } }, effectiveness: { $t: 'lifelineUsed' },
          sourceKeys: ['TotalHealthRegen', 'Duration', 'Cooldown'],
        },
        {
          id: 'regen-buff', label: '10% move speed and 25% tenacity while regenerating', grade: 'B', type: 'stat',
          stats: { moveSpeedPercent: 10, tenacityPercent: 25 }, uptime: { $t: 'regenBuffUptime' },
          sourceKeys: ['MSAmount', 'TenacityAmount', 'Duration'],
          combatOnly: true,
        },
        { id: 'size', label: '15% increased size', grade: 'C', type: 'ignored', reason: 'Cosmetic: size has no value in the fight model.' },
      ],
    },
  ],
  modelNotes: 'Like the Sterak\'s Gage seed, Lifeline is assumed to trigger once in every fight (90 s cooldown, a fight every 90 s).',
};

export default model;
