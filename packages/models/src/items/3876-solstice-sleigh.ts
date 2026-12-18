import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Solstice Sleigh (3876) - support-quest, 400 g
// Stats: health 200, baseHealthRegenPercent 75, baseManaRegenPercent 75, goldPer10 9
// Item limit groups: GoldItems (with Scorchclaw Pup, Celestial Opposition, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, Dream Maker, Zaz'Zak's Realmspike, Runic Compass, …); DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3876#0 Going Sledding (cooldown 30 s): Slowing or Immobilizing an enemy champion near allies restores 50-230 (lvl 1-18) Health and grants 20% decaying Move Speed for 2.5 seconds to you and a nearby ally.
//       Cooldown (constant) value: 30
//       BonusHealthBuff (calculation) flat: byLevel[50,50,50,50,50,50,65,80,95,110,125,140,155,170,185,200,215,230]
//       MoveSpeedBuff (constant) value: 20, raw: 0.2, displayMultiplier: 100
//       BuffDuration (constant) value: 2.5
//   3876#1 [active] Active: Places an Invisible Stealth Ward that grants vision.
//       StealthWardCap (constant) value: 4
//   hidden values: {"IncreasedWardRange":300,"GP10":9,"MoveSpeedRange":1500,"BonusHealthBuffRatio":0.07}

const model: ItemModel = {
  itemId: 3876,
  name: 'Solstice Sleigh',
  reviewedPatch: '16.23.1',
  textHash: 'bb327b23f8b2',
  tunables: {
    speedUptime: { label: 'Move speed uptime', default: 0.1, min: 0, max: 0.25, step: 0.025, unit: 'share of fight', help: '20% decaying over 2.5 s is about 1.25 s at full strength in a 10 s fight, in the three quarters of the fights where the 30 s cooldown is ready (0.125 x 0.75, rounded).' },
    wardGold: { label: 'Value of the wards placed', default: 360, min: 0, max: 900, step: 30, unit: 'g', help: 'Judgment call. About 12 Stealth Wards placed over 15 minutes (4 charges per shop visit) at 30 g each, which is 40% of a 75 g Control Ward.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '3876#0', name: 'Going Sledding', kind: 'passive',
      effects: [
        {
          id: 'health-self', label: 'You: 50 to 230 health when you slow or immobilise', grade: 'B', type: 'heal',
          amount: { base: [50, 50, 50, 50, 50, 50, 65, 80, 95, 110, 125, 140, 155, 170, 185, 200, 215, 230] },
          trigger: { kind: 'onImmobilize', cooldown: 30 },
          notes: 'The tooltip says "restores"; the wiki describes it as bonus health for 2.5 s. In a fight both act as that much extra health, so it is entered as a heal. The trigger count is the engine\'s estimate of immobilising effects per fight by champion type (slows also trigger it), capped by the 30 s cooldown: once per fight for champions with crowd control.',
          sourceKeys: ['BonusHealthBuff', 'Cooldown', 'BuffDuration'],
        },
        {
          id: 'health-ally', label: 'One nearby ally: the same health', grade: 'B', type: 'heal', beneficiary: 'oneAlly',
          amount: { base: [50, 50, 50, 50, 50, 50, 65, 80, 95, 110, 125, 140, 155, 170, 185, 200, 215, 230] },
          trigger: { kind: 'onImmobilize', cooldown: 30 },
          notes: 'Goes to one ally (the most wounded within 1500 units). Exactly one ally (`oneAlly`), whatever the scenario\'s allies in range.',
          sourceKeys: ['BonusHealthBuff', 'Cooldown', 'MoveSpeedRange'],
        },
        {
          id: 'speed-self', label: 'You: 20% decaying move speed for 2.5 s', grade: 'B', type: 'stat',
          stats: { moveSpeedPercent: 20 }, uptime: { $t: 'speedUptime' },
          notes: 'In-combat move speed convention: the permanent move speed price x the share of the fight it is active x 0.5 (a burst inside a fight gives no map movement; the same factor as the slow yardstick). 20% decaying over 2.5 s is about 1.25 s at full strength: 0.125 of a 10 s fight, once per fight (30 s cooldown).',
          sourceKeys: ['MoveSpeedBuff', 'BuffDuration', 'Cooldown'],
          combatOnly: true,
        },
        {
          id: 'speed-ally', label: 'One nearby ally: 20% decaying move speed for 2.5 s', grade: 'B', type: 'stat', beneficiary: 'oneAlly',
          stats: { moveSpeedPercent: 20 }, uptime: { $t: 'speedUptime' },
          sourceKeys: ['MoveSpeedBuff', 'BuffDuration', 'Cooldown'],
          combatOnly: true,
          notes: 'Exactly one ally (the one nearest to the enemy you slowed or immobilised). In-combat move speed convention: the permanent move speed price x the share of the fight it is active x 0.5 (a burst inside a fight gives no map movement; the same factor as the slow yardstick).',
        },
      ],
    },
    {
      ref: '3876#1', name: 'Active', kind: 'active',
      effects: [
        {
          id: 'wards', label: 'Stealth Wards (4 charges, refilled at the shop)', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'wardGold' },
          rationale: 'Vision is outside the fight the model evaluates, so this is a market comparable. The only ward the shop sells is the Control Ward at 75 g. A Stealth Ward is invisible, but it expires and does not disable enemy wards, so it is counted at 40% of that: 30 g. The item holds 4 charges that refill at the shop; with a visit every 4 to 5 minutes and not every charge used, about 12 wards are placed in the 15 minutes the scenario holds an item: 12 × 30 g = 360 g.',
          sourceKeys: ['StealthWardCap'],
        },
      ],
    },
  ],
  modelNotes: 'A free upgrade of the finished support quest item: the 400 g shown is the price of the World Atlas, so the efficiency is not a purchase decision; compare the five upgrades with each other. The gold-per-10 line and the stats are the same on all five. The passive reaches exactly one ally (`oneAlly`).',
};

export default model;
