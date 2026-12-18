import type { ItemModel } from '../types.ts';

// Bloodthirster (3072) - legendary, 3400 g
// Stats: attackDamage 80, lifeStealPercent 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   3072#0 Ichorshield: Convert excess healing from your Lifesteal to a Shield, up to 165-315 (lvl 1-18).
//       OvershieldCalc (calculation) flat: byLevel[165,165,165,165,165,165,165,165,180,195,210,225,240,255,270,285,300,315]
//   hidden values: {"Threshold":0.7,"DecayTime":25}

const model: ItemModel = {
  itemId: 3072,
  name: 'Bloodthirster',
  reviewedPatch: '16.23.1',
  textHash: 'fcaa1bb1a5a1',
  tunables: {
    shieldCharged: { label: 'Ichorshield charge at the start of a fight', default: 0.75, min: 0, max: 1, step: 0.05, unit: 'share', help: 'Share of the maximum shield you carry into a fight. It fills from life steal while you are at full health (minions and monsters count) and it is used once; it does not refill while you are being hit.' },
  },
  passives: [
    {
      ref: '3072#0', name: 'Ichorshield', kind: 'passive',
      effects: [
        {
          id: 'shield', label: 'Overheal shield up to 165-315', grade: 'B', type: 'shield',
          amount: { base: [165, 165, 165, 165, 165, 165, 165, 165, 180, 195, 210, 225, 240, 255, 270, 285, 300, 315] },
          trigger: { kind: 'oncePerFight' }, effectiveness: { $t: 'shieldCharged' },
          notes: 'Only life steal overheal charges it. The wiki says the shield lasts until destroyed; the game files still carry a 25 s decay value that the tooltip does not mention, so no decay is modelled.',
          sourceKeys: ['OvershieldCalc'],
        },
      ],
    },
  ],
};

export default model;
