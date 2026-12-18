import type { ItemModel } from '../types.ts';

// Scarecrow Effigy (3330) - trinket, 0 g
// Stats: none
//
// Passive texts and bin values (data/research/sr-items.json):
//   3330#0 [active] Active - Trinket (cooldown 115 s): Places an effigy that lasts for 130-300 (lvl 1-18) seconds and appears exactly as Fiddlesticks does to enemies. Stores one charge every 115-30 (lvl 1-18) seconds, up to maximum 2 charges. / Enemy champions approaching an effigy will activate it, causing the effigy to fake a random action, after which the effigy will fall apart.
//       EffigyDuration (calculation) flat: byLevel[130,140,150,160,170,180,190,200,210,220,230,240,250,260,270,280,290,300]
//       AmmoRechargeTime (calculation) flat: byLevel[115,110,105,100,95,90,85,80,75,70,65,60,55,50,45,40,35,30]

const model: ItemModel = {
  itemId: 3330,
  name: 'Scarecrow Effigy',
  reviewedPatch: '16.23.1',
  textHash: '74e05a966494',
  tunables: {
    visionGold: { label: 'Value of the effigies placed', default: 200, min: 0, max: 600, step: 10, unit: 'g', help: 'Judgment call. About 10 effigies placed over 15 minutes (a charge every 115 s at level 1, 30 s at level 18) at 20 g each: a visible ward that falls apart when an enemy champion walks up to it, counted below the 30 g of a Stealth Ward.' },
  },
  passives: [
    {
      ref: '3330#0', name: 'Active - Trinket', kind: 'active',
      effects: [
        {
          id: 'vision', label: 'Effigies: vision and a fake Fiddlesticks', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'visionGold' },
          rationale: 'Vision is outside the fight the model evaluates, so this is a market comparable. The only ward the shop sells is the Control Ward at 75 g; a Stealth Ward is counted at 40% of that (30 g). An effigy grants sight like a ward and lasts 130 to 300 s, but it is visible and falls apart as soon as an enemy champion approaches: counted at 20 g. Charges return every 115 s at level 1 down to 30 s at level 18 (65 s at level 11), and not every charge is placed: about 10 effigies in the 15 minutes the scenario holds an item, 10 × 20 g = 200 g.',
          sourceKeys: ['EffigyDuration', 'AmmoRechargeTime'],
        },
        { id: 'decoy', label: 'Fakes a random action when an enemy approaches', grade: 'C', type: 'ignored', reason: 'A mind game (enemies cannot tell the effigy from Fiddlesticks). No gold number would mean anything; only the sight it grants is estimated.' },
      ],
    },
  ],
  modelNotes: 'Fiddlesticks only, free, cannot be sold: it has no cost, so no efficiency can be shown. The number is a rough vision estimate anchored on the Control Ward price, not a measurement.',
};

export default model;
