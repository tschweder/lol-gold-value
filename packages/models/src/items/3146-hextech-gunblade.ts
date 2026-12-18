import type { ItemModel } from '../types.ts';

// Hextech Gunblade (3146) - legendary, 3000 g
// Stats: attackDamage 40, abilityPower 80, omnivampPercent 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   3146#0 [active] Lightning Bolt (cooldown 60 s): Shocks the target enemy champion, dealing 175-253 (lvl 1-18) + 0.3 x abilityPower:total magic damage and slowing them by 25% for 1.5 seconds.
//       Cooldown (constant) value: 60
//       ActiveDamage (calculation) flat: byLevel[175,179.5882,184.1765,188.7647,193.3529,197.9412,202.5294,207.1176,211.7059,216.2941,220.8824,225.4706,230.0588,234.6471,239.2353,243.8235,248.4118,253], ratios: [{"per":"abilityPower:total","coefficient":0.3}]
//       SlowAmount (constant) value: 25, raw: 0.25, displayMultiplier: 100
//       SlowDuration (constant) value: 1.5

const model: ItemModel = {
  itemId: 3146,
  name: 'Hextech Gunblade',
  reviewedPatch: '16.23.1',
  textHash: '80f6966cfebe',
  tunables: {
    slowGold: { label: 'Value of the 25% slow for 1.5 s', default: 80, min: 0, max: 400, step: 10, unit: 'g', help: 'Judgment call. One 1.5 s slow on one target per fight; see the rationale on the effect.' },
  },
  passives: [
    {
      ref: '3146#0', name: 'Lightning Bolt', kind: 'active',
      effects: [
        {
          id: 'bolt', label: 'Lightning Bolt: 175 to 253 (+30% AP) magic damage', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: [175, 179.5882, 184.1765, 188.7647, 193.3529, 197.9412, 202.5294, 207.1176, 211.7059, 216.2941, 220.8824, 225.4706, 230.0588, 234.6471, 239.2353, 243.8235, 248.4118, 253], ratios: [{ stat: 'ap', coeff: 0.3 }] },
          trigger: { kind: 'periodic', cooldown: 60 },
          notes: 'Single target, once per fight (60 s cooldown). Ability power in the ratio includes the item\'s own 80.',
          sourceKeys: ['ActiveDamage', 'Cooldown'],
        },
        {
          id: 'slow', label: 'Lightning Bolt: 25% slow for 1.5 s', grade: 'C', type: 'utility', kind: 'slow', estimateGold: { $t: 'slowGold' },
          rationale: 'A 25% slow takes about 95 move speed from the target (25% of roughly 380); as a permanent bonus on yourself that gap would be 95 × 12 g = 1140 g of flat move speed. It lasts 1.5 s of a 10 s fight on one target (15%), and half of what move speed is paid for (moving around the map outside fights) a slow does not give: 1140 × 0.15 × 0.5 ≈ 85 g.',
          sourceKeys: ['SlowAmount', 'SlowDuration'],
        },
      ],
    },
  ],
};

export default model;
