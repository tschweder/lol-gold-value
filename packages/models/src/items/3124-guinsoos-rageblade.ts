import type { ItemModel } from '../types.ts';

// Guinsoo's Rageblade (3124) - legendary, 3000 g
// Stats: attackDamage 30, abilityPower 30, attackSpeedPercent 25
//
// Passive texts and bin values (data/research/sr-items.json):
//   3124#0 Wrath: Attacks deal 30 bonus magic damage On-Hit.
//       OnHitDamage (constant) value: 30
//   3124#1 Seething Strike: Attacks grant 8% Attack Speed for 4 seconds. (stacks 4 times). / While fully stacked, every third Attack applies On-Hit effects twice.
//       AttackSpeedPerStack (constant) value: 8, raw: 0.08, displayMultiplier: 100
//       BuffDuration (constant) value: 4
//       MaxStacks (constant) value: 4
//   hidden values: {"MythicArmorPen":0,"MythicMagicPen":0,"CritChancePerStep":0,"DamageAmountPerCritStep":0,"MaxDamageFromCrit":0}

const model: ItemModel = {
  itemId: 3124,
  name: "Guinsoo's Rageblade",
  reviewedPatch: '16.23.1',
  textHash: '8f20c87c6055',
  tunables: {
    seethingStacks: { label: 'Average Seething Strike stacks', default: 3.2, min: 0, max: 4, step: 0.1, unit: 'stacks', help: '8% attack speed per stack, 4 stacks, each attack adds one and refreshes the 4 s timer. Starting a 10 s fight at zero, the first four of about twelve attacks are below the cap: 3.2 on average. 4 if you keep the stacks up on minions or monsters.' },
  },
  passives: [
    {
      ref: '3124#0', name: 'Wrath', kind: 'passive',
      effects: [
        {
          id: 'on-hit', label: 'On-hit: 30 magic damage', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: 30 },
          trigger: { kind: 'onHit' },
          sourceKeys: ['OnHitDamage'],
        },
      ],
    },
    {
      ref: '3124#1', name: 'Seething Strike', kind: 'passive',
      effects: [
        {
          id: 'attack-speed', label: '8% attack speed per stack, up to 32%', grade: 'B', type: 'stat',
          stats: { attackSpeedPercent: 8 }, uptime: 1, stacks: { max: 4, average: { $t: 'seethingStacks' } },
          sourceKeys: ['AttackSpeedPerStack', 'MaxStacks', 'BuffDuration'],
        },
        {
          id: 'phantom-hit', label: 'Fully stacked: every third attack applies on-hit effects twice', grade: 'B', type: 'damage', damageType: 'magic',
          // the second application of this item's own Wrath on-hit (30 magic damage)
          amount: { base: 30 },
          trigger: { kind: 'onHit', everyN: 3 },
          notes: 'Only the item\'s own 30 on-hit damage is doubled here. The Phantom Hit also re-applies your champion\'s on-hit effects and those of other items (Blade of the Ruined King, Wit\'s End, Terminus…), which is the main reason to buy the item and is not counted: an amount cannot refer to other on-hit effects. In the other direction, every third attack is counted from the first attack on, while in a fresh fight the first Phantom Hit comes on the seventh attack (about one proc too many per fight).',
          sourceKeys: ['OnHitDamage', 'MaxStacks'],
        },
      ],
    },
  ],
  modelNotes: 'The doubling of on-hit effects that do not belong to this item is not modelled, so the item is undervalued for on-hit champions (Kog\'Maw, Vayne, Kai\'Sa, Master Yi) and in on-hit builds.',
};

export default model;
