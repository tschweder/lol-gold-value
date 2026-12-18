import type { ItemModel } from '../types.ts';

// Blade of The Ruined King (3153) - legendary, 3200 g
// Stats: attackDamage 40, attackSpeedPercent 25, lifeStealPercent 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   3153#0 Mist's Edge: Attacks deal 9% (melee) / 6% (ranged) of enemy's current Health as bonus physical damage On-Hit.
//       MeleeItemCalcValue (calculation) flat: 9, unit: "percent"
//       RangedItemCalcValue (calculation) flat: 6, unit: "percent"
//   3153#1 Clawing Shadows (cooldown 15 s): Attacking a champion 3 times Slows them by 30% for 1 second.
//       Cooldown (constant) value: 15
//       MoveSpeedMod (constant) value: 30, raw: -0.3, displayMultiplier: -100
//       MoveSpeedDuration (constant) value: 1
//   hidden values: {"MonsterDamageCap":100,"AttackCounterDuration":6,"RangedMoveSpeedMod":-0.15}

const model: ItemModel = {
  itemId: 3153,
  name: 'Blade of The Ruined King',
  reviewedPatch: '16.23.1',
  textHash: 'ae19194c0c66',
  tunables: {
    slowGold: { label: 'Value of the Clawing Shadows slow', default: 70, min: 0, max: 400, step: 10, unit: 'g', help: 'Judgment call. A 30% slow for 1 s on your third attack, once per fight; see the rationale on the effect.' },
  },
  passives: [
    {
      ref: '3153#0', name: "Mist's Edge", kind: 'passive',
      effects: [
        {
          id: 'on-hit', label: 'On-hit: 9% (melee) / 6% (ranged) of current health as physical damage', grade: 'B', type: 'damage', damageType: 'physical',
          amount: {}, targetHealth: { stat: 'targetCurrentHealth', coeff: 0.09, rangedCoeff: 0.06 },
          trigger: { kind: 'onHit' },
          notes: 'Current health is the scenario\'s average target health (50% of maximum): the proc is larger at the start of a fight and smaller at the end. The cap against minions and monsters is ignored.',
          sourceKeys: ['MeleeItemCalcValue', 'RangedItemCalcValue'],
        },
      ],
    },
    {
      ref: '3153#1', name: 'Clawing Shadows', kind: 'passive',
      effects: [
        {
          id: 'slow', label: 'Third attack on a champion: 30% slow for 1 s (15 s cooldown)', grade: 'C', type: 'utility', kind: 'slow', estimateGold: { $t: 'slowGold' },
          rationale: 'A 30% slow on an enemy moving at about 390 is a 115 move speed swing in your favour; bought as flat move speed (12 g per point) that is about 1400 g if it were permanent. It lasts 1 s of a 10 s fight (× 0.1), once per fight (15 s cooldown, and it needs three attacks on the same champion first), and half of what move speed is bought for is crossing the map, which a slow does not give (× 0.5): about 70 g.',
          notes: 'The 15 s cooldown comes from the game constants and the tooltip header; the wiki text describes the stacks (three attacks within 6 s) but no cooldown.',
          sourceKeys: ['MoveSpeedMod', 'MoveSpeedDuration', 'Cooldown', 'AttackCounterDuration'],
        },
      ],
    },
  ],
  modelNotes: 'The item\'s life steal also heals from the on-hit damage; that extra healing is not counted.',
};

export default model;
