import type { ItemModel } from '../types.ts';

// Immortal Shieldbow (6673) - legendary, 3000 g
// Stats: attackDamage 55, critChancePercent 25
// Item limit groups: LifelineItems (with Hexdrinker, Protoplasm Harness, Maw of Malmortius, Sterak's Gage, Seraph's Embrace, Archangel's Staff)
//
// Passive texts and bin values (data/research/sr-items.json):
//   6673#0 Lifeline (cooldown 90 s): Taking damage that would reduce your Health below 30% grants a 400-700 (lvl 1-18) (melee) / 320-560 (lvl 1-18) (ranged) Shield for 3 seconds.
//       Cooldown (constant) value: 90
//       HealthThreshold (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       ShieldAmount (calculation) flat: byLevel[400,400,400,400,400,400,400,400,430,460,490,520,550,580,610,640,670,700], ranged{flat: byLevel[320,320,320,320,320,320,320,320,344,368,392,416,440,464,488,512,536,560]}
//       ShieldDuration (constant) value: 3
//   hidden values: {"BuffDuration":8}

const model: ItemModel = {
  itemId: 6673,
  name: 'Immortal Shieldbow',
  reviewedPatch: '16.23.1',
  textHash: 'eb7dcf143488',
  tunables: {
    lifelineChance: { label: 'Share of fights in which Lifeline triggers', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share of fights', help: 'Convention for every Lifeline item: in about half of your fights you drop below the threshold while the fight is still undecided. The cooldown is counted separately, against the time between fights.' },
    shieldUsed: { label: 'Share of the Lifeline shield absorbed', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share', help: 'Convention for every Lifeline shield: at that health you are being focused, so most of it absorbs damage; 0.8 allows for fights that end, or enemies that back off, before it is used up.' },
  },
  passives: [
    {
      ref: '6673#0', name: 'Lifeline', kind: 'passive', uniqueGroup: 'Lifeline',
      effects: [
        {
          id: 'shield', label: 'Lifeline shield: 400-700 (melee) / 320-560 (ranged) for 3 s', grade: 'B', type: 'shield',
          amount: {
            base: [400, 400, 400, 400, 400, 400, 400, 400, 430, 460, 490, 520, 550, 580, 610, 640, 670, 700],
            ranged: [320, 320, 320, 320, 320, 320, 320, 320, 344, 368, 392, 416, 440, 464, 488, 512, 536, 560],
          },
          trigger: { kind: 'lifeline', cooldown: 90, chance: { $t: 'lifelineChance' } }, duration: 3, effectiveness: { $t: 'shieldUsed' },
          notes: 'Triggers when damage would take you below 30% health, once per 90 s. Lifeline convention: available when off cooldown, triggers in half of the fights, 80% of the shield absorbs damage.',
          sourceKeys: ['ShieldAmount', 'ShieldDuration', 'Cooldown', 'HealthThreshold'],
        },
      ],
    },
  ],
  modelNotes: 'Lifeline convention (same for every Lifeline item): up when off cooldown, triggers in about half of the fights, 80% of the shield is absorbed.',
};

export default model;
