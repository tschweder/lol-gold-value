import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Guardian Angel (3026) - legendary, 3200 g
// Stats: attackDamage 55, armor 45
//
// Passive texts and bin values (data/research/sr-items.json):
//   3026#0 Rebirth (cooldown 300 s): Upon taking lethal damage, restores 50% base Health and 100% max Mana after 4 seconds of Stasis.
//       Cooldown (constant) value: 300
//       Effect1Amount (constant) value: 50, raw: 0.5, displayMultiplier: 100
//       Effect4Amount (constant) value: 100, raw: 1, displayMultiplier: 100
//       Effect2Amount (constant) value: 4

const model: ItemModel = {
  itemId: 3026,
  name: 'Guardian Angel',
  reviewedPatch: '16.23.1',
  textHash: '45037b5cfe50',
  tunables: {
    reviveUsed: { label: 'Share of the revive health that buys time', default: 0.75, min: 0, max: 1, step: 0.05, unit: 'share', help: 'You come back with 50% of your base health. 1 = enemies have to burn all of it again; lower if they usually wait out the 4 s and kill you instantly.' },
    manaRevives: { label: 'Revives per fight where the restored mana gets used', default: 0.1, min: 0, max: 0.3, step: 0.05, unit: 'per fight', help: 'Rebirth is ready for 23% of fights (300 s cooldown, a fight every 90 s on average). 0.1 = in a bit under half of those you were low on mana and live long enough after reviving to spend the refill.' },
    reviveGold: { label: 'Value of the 4 s of Stasis', default: 150, min: 0, max: 800, step: 25, unit: 'g', help: 'Judgment call. The 4 s during which enemies must wait or leave while your team keeps fighting; see the rationale on the effect.' },
  },
  referenceUsers: HINT.fighter,
  passives: [
    {
      ref: '3026#0', name: 'Rebirth', kind: 'passive',
      effects: [
        {
          id: 'revive-health', label: 'Revive with 50% of base health (300 s cooldown)', grade: 'B', type: 'heal',
          amount: { ratios: [{ stat: 'maxHealth', coeff: 0.5 }, { stat: 'bonusHealth', coeff: -0.5 }] },
          trigger: { kind: 'periodic', cooldown: 300 }, effectiveness: { $t: 'reviveUsed' },
          notes: 'Base health is written as max health minus bonus health. A second life is counted as the health enemies have to remove again. With a 300 s cooldown and a fight every 90 s it is ready for 30% of fights.',
          sourceKeys: ['Effect1Amount', 'Cooldown'],
        },
        {
          id: 'revive-mana', label: 'Revive with 100% of max mana', grade: 'B', type: 'resource',
          manaRestore: { ratios: [{ stat: 'maxMana', coeff: 1 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'manaRevives' } },
          notes: 'A full mana bar only matters if you died short of mana and survive long enough to cast with it, so it is counted for a tunable fraction of fights rather than every time Rebirth is ready. Worth nothing to champions without mana.',
          sourceKeys: ['Effect4Amount'],
        },
        {
          id: 'stasis', label: '4 s of Stasis before reviving', grade: 'C', type: 'utility', kind: 'revive', estimateGold: { $t: 'reviveGold' },
          rationale: 'Priced off Zhonya\'s Hourglass, whose 2.5 s Stasis is valued at 350 g while being ready for 43% of fights (120 s cooldown). Rebirth\'s Stasis is 4 s (x 1.6) but ready for only 23% of fights (300 s cooldown: x 0.54), and you choose neither the moment nor the place, so enemies can stand on you (x 0.5): 350 x 1.6 x 0.54 x 0.5 = about 150 g. The health you revive with is valued separately.',
          sourceKeys: ['Effect2Amount', 'Cooldown'],
        },
      ],
    },
  ],
  modelNotes: 'The deterrent effect (enemies choosing another target because you own the item) is not modelled. The wiki notes that the cooldown starts after the resurrection ends (304 s in effect); the bin cooldown of 300 s is used.',
};

export default model;
