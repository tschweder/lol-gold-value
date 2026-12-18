import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Locket of the Iron Solari (3190) - legendary, 2200 g
// Stats: health 200, armor 30, magicResist 30, abilityHaste 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   3190#0 [active] Devotion (cooldown 90 s): Grant nearby allies a 290 - 360 (ally) Shield that decays over 2.5 seconds.
//       Cooldown (constant) value: 90
//       ShieldMinTOOLTIP (constant) value: 290
//       ShieldMaxTOOLTIP (constant) value: 360
//       ShieldDuration (constant) value: 2.5
//   hidden values: {"DiminishedEffectMulitplier":0.25,"DiminishedTimer":20,"ShieldRange":850}

const model: ItemModel = {
  itemId: 3190,
  name: 'Locket of the Iron Solari',
  reviewedPatch: '16.23.1',
  textHash: '2b618e95f9f5',
  tunables: {
    shieldUsed: { label: 'Share of the shield absorbed', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share', help: 'Average over everyone shielded. The shield decays to nothing over 2.5 s: a champion under focus absorbs about two thirds of it, one who is not being hit absorbs none. 0.5 is a well-timed cast with most of the shielded champions under fire.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '3190#0', name: 'Devotion', kind: 'active',
      effects: [
        {
          id: 'shield', label: 'Shield you and nearby allies for 290 to 360', grade: 'B', type: 'shield', beneficiary: 'team',
          // 290 until level 8, then +7 per level from level 9 to 360 at level 18 (wiki: "290 to 360 for 11 | 1;9 to 18")
          amount: { base: [290, 290, 290, 290, 290, 290, 290, 290, 297, 304, 311, 318, 325, 332, 339, 346, 353, 360] },
          trigger: { kind: 'periodic', cooldown: 90 }, duration: 2.5, effectiveness: { $t: 'shieldUsed' },
          notes: "The bin only has the minimum (290) and maximum (360); the per-level curve is the wiki's and follows each ally's own level, while the model uses the holder's level for everyone. Allies within 850 units; the number of allies is the scenario's \"allies affected\".",
          sourceKeys: ['ShieldMinTOOLTIP', 'ShieldMaxTOOLTIP', 'ShieldDuration', 'Cooldown', 'ShieldRange'],
        },
      ],
    },
  ],
  modelNotes: 'The reduced effect on allies shielded by another Locket within 20 s (hidden DiminishedEffectMulitplier 0.25) is not modelled.',
};

export default model;
