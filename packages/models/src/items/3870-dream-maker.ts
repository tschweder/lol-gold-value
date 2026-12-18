import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Dream Maker (3870) - support-quest, 400 g
// Stats: health 200, baseHealthRegenPercent 75, baseManaRegenPercent 75, goldPer10 9
// Item limit groups: GoldItems (with Scorchclaw Pup, Celestial Opposition, Solstice Sleigh, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, Zaz'Zak's Realmspike, Runic Compass, …); DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3870#0 Dream Maker (cooldown 8 s): Healing or Shielding another ally blows Dream Bubbles to them for 3 seconds. Their next damaging attack or ability deals 40-160 (lvl 1-18) bonus magic damage and the next instance of damage they take is reduced by 50-194 (lvl 1-18).
//       Cooldown (constant) value: 8
//       ProcDmg (calculation) flat: byLevel[40,40,40,40,40,40,50,60,70,80,90,100,110,120,130,140,150,160]
//       FlatDR (calculation) flat: byLevel[50,50,50,50,50,50,62,74,86,98,110,122,134,146,158,170,182,194]
//   3870#1 [active] Active: Places an Invisible Stealth Ward that grants vision.
//       StealthWardCap (constant) value: 4
//   hidden values: {"IncreasedWardRange":300,"GP10":9,"RechargeTime":8,"MaxBubbleStack":2,"BubbleDuration":3,"PurpleBubbleAoEMod":0.333,"MinHealAmount":20}

const model: ItemModel = {
  itemId: 3870,
  name: 'Dream Maker',
  reviewedPatch: '16.23.1',
  textHash: '62a0dea45989',
  tunables: {
    bubblesPerAlly: { label: 'Dream Bubbles per ally per fight', default: 1, min: 0, max: 2, step: 0.25, unit: 'per fight', help: 'You hold up to 2 pairs of bubbles and gain a pair every 8 s, so 2 to 3 pairs go out in a 10 s fight. The scenario counts 2 allies in range, so 1 pair each.' },
    blockUsed: { label: 'Share of the damage block that is used', default: 0.7, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The blue bubble removes up to its amount from the next hit only. A small hit (a basic attack, one tick of a burn) wastes part of it, and the bubble expires after 3 s.' },
    wardGold: { label: 'Value of the wards placed', default: 360, min: 0, max: 900, step: 30, unit: 'g', help: 'Judgment call. About 12 Stealth Wards placed over 15 minutes (4 charges per shop visit) at 30 g each, which is 40% of a 75 g Control Ward.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '3870#0', name: 'Dream Maker', kind: 'passive',
      effects: [
        {
          id: 'purple-bubble', label: "Ally's next hit deals 40 to 160 bonus magic damage", grade: 'B', type: 'damage', damageType: 'magic', beneficiary: 'ally',
          amount: { base: [40, 40, 40, 40, 40, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160] },
          trigger: { kind: 'oncePerFight', times: { $t: 'bubblesPerAlly' } },
          notes: 'Only allies get the bubbles, never you. Valued as if each ally in range landed the bonus damage with your penetration, which is how the engine prices damage given to allies. Needs a heal or shield on another ally: nothing on a champion without one.',
          sourceKeys: ['ProcDmg', 'Cooldown', 'RechargeTime', 'MaxBubbleStack', 'BubbleDuration'],
        },
        {
          id: 'blue-bubble', label: 'The next hit on the ally is reduced by 50 to 194', grade: 'B', type: 'shield', beneficiary: 'ally',
          amount: { base: [50, 50, 50, 50, 50, 50, 62, 74, 86, 98, 110, 122, 134, 146, 158, 170, 182, 194] },
          trigger: { kind: 'oncePerFight', times: { $t: 'bubblesPerAlly' } }, effectiveness: { $t: 'blockUsed' },
          notes: 'A flat reduction of one incoming hit works like a small shield that only that hit can use; entered as a shield with a share used. Heal and shield power is applied by the engine, although in the game it does not change the bubble.',
          sourceKeys: ['FlatDR', 'Cooldown', 'RechargeTime', 'MaxBubbleStack', 'BubbleDuration'],
        },
      ],
    },
    {
      ref: '3870#1', name: 'Active', kind: 'active',
      effects: [
        {
          id: 'wards', label: 'Stealth Wards (4 charges, refilled at the shop)', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'wardGold' },
          rationale: 'Vision is outside the fight the model evaluates, so this is a market comparable. The only ward the shop sells is the Control Ward at 75 g. A Stealth Ward is invisible, but it expires and does not disable enemy wards, so it is counted at 40% of that: 30 g. The item holds 4 charges that refill at the shop; with a visit every 4 to 5 minutes and not every charge used, about 12 wards are placed in the 15 minutes the scenario holds an item: 12 × 30 g = 360 g.',
          sourceKeys: ['StealthWardCap'],
        },
      ],
    },
  ],
  modelNotes: "A free upgrade of the finished support quest item: the 400 g shown is the price of the World Atlas, so the efficiency is not a purchase decision; compare the five upgrades with each other. The gold-per-10 line and the stats are the same on all five. The passive needs a heal or shield you can put on another ally; the model does not check that your kit has one, so the number is only meaningful for enchanters and other champions with ally heals or shields.",
};

export default model;
