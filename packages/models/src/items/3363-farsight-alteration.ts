import type { ItemModel } from '../types.ts';

// Farsight Alteration (3363) - trinket, 0 g
// Stats: none
//
// Passive texts and bin values (data/research/sr-items.json):
//   3363#0 [active] Active (cooldown 198 s): Reveals a distant area for 2 seconds and leaves a Ward that expires upon spotting an enemy champion.
//       Effect10Amount (constant) value: 198
//       Effect11Amount (constant) value: 99
//       Effect2Amount (constant) value: 2
//   hidden values: {"RequiredLevel":9,"TOOLTIPMinimumCost":600,"TOOLTIPReductionPerPink":75,"PersistVisionRange":500,"ScryerVisionRange":800}

const model: ItemModel = {
  itemId: 3363,
  name: 'Farsight Alteration',
  reviewedPatch: '16.23.1',
  textHash: 'a80446dd7cda',
  tunables: {
    visionGold: { label: 'Value of the vision', default: 120, min: 0, max: 600, step: 10, unit: 'g', help: 'Judgment call. About 6 uses over 15 minutes (cooldown 198 s falling to 99 s) at 20 g each: a visible, 1-health ward with a small sight radius is counted below the 30 g of a Stealth Ward (itself 40% of a 75 g Control Ward).' },
  },
  passives: [
    {
      ref: '3363#0', name: 'Active', kind: 'active',
      effects: [
        {
          id: 'vision', label: 'Reveal a distant area and leave a fragile ward', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'visionGold' },
          rationale: 'Vision is outside the fight the model evaluates, so this is a market comparable. The only ward the shop sells is the Control Ward at 75 g; a Stealth Ward is counted at 40% of that (30 g). A Farsight ward is visible, dies to one hit and sees a smaller area, but it is placed from 4000 units away without risk and lasts until it spots a champion: counted at 20 g per use. The cooldown falls from 198 s to 99 s with level, about 150 s in between, so about 6 uses in the 15 minutes the scenario holds an item: 6 × 20 g = 120 g.',
          sourceKeys: ['Effect10Amount', 'Effect11Amount', 'Effect2Amount'],
        },
      ],
    },
  ],
  modelNotes: 'A free trinket (requires level 9): it has no cost, so no efficiency can be shown. The number is a rough vision estimate anchored on the Control Ward price, not a measurement; checking an objective or a bush safely cannot be expressed in the fight model.',
};

export default model;
