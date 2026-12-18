import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Bloodsong (3877) - support-quest, 400 g
// Stats: health 200, baseHealthRegenPercent 75, baseManaRegenPercent 75, goldPer10 9
// Item limit groups: GoldItems (with Scorchclaw Pup, Celestial Opposition, Solstice Sleigh, Gustwalker Hatchling, Mosstomper Seedling, Dream Maker, Zaz'Zak's Realmspike, Runic Compass, …); {8b55a7b3} (with Trinity Force, Dusk and Dawn, Iceborn Gauntlet, Sheen, Essence Reaver, Lich Bane); DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3877#0 Spellblade (cooldown 1.5 s): After using an Ability, your next Attack deals 1 x attackDamage:base bonus physical damage On-Hit. If the target is a champion, they take 8% / 5% increased damage for 4 seconds.
//       Cooldown (constant) value: 1.5
//       SpellbladeDamage (calculation) flat: 0, ratios: [{"per":"attackDamage:base","coefficient":1}]
//       MeleeDamageAmp (constant) value: 8, raw: 0.08, displayMultiplier: 100
//       RangedDamageAmp (constant) value: 5, raw: 0.05, displayMultiplier: 100
//       DebuffDuration (constant) value: 4
//   3877#1 [active] Active: Places an Invisible Stealth Ward that grants vision.
//       StealthWardCap (constant) value: 4
//   hidden values: {"IncreasedWardRange":300,"GP10":9,"BaseADRatio":0.1,"SpellbladeCooldown":1.5}

const model: ItemModel = {
  itemId: 3877,
  name: 'Bloodsong',
  reviewedPatch: '16.23.1',
  textHash: 'aa7701ef6f5e',
  tunables: {
    exposeUptime: { label: 'Expose Weakness uptime on your target', default: 0.7, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight your target carries the 4 s mark. It needs an ability followed by a basic attack; a support who keeps attacking holds it most of the fight.' },
    allyExposeUptime: { label: 'Share of allied damage that hits a marked target', default: 0.35, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'The mark is on one enemy. 0.35 = the 70% uptime × half of your allies\' damage landing on that enemy.' },
    wardGold: { label: 'Value of the wards placed', default: 360, min: 0, max: 900, step: 30, unit: 'g', help: 'Judgment call. About 12 Stealth Wards placed over 15 minutes (4 charges per shop visit) at 30 g each, which is 40% of a 75 g Control Ward.' },
  },
  referenceUsers: HINT.support,
  passives: [
    {
      ref: '3877#0', name: 'Spellblade', kind: 'passive', uniqueGroup: 'Spellblade',
      effects: [
        {
          id: 'spellblade', label: 'Spellblade: 100% base AD on the next attack', grade: 'B', type: 'damage', damageType: 'physical',
          amount: { ratios: [{ stat: 'baseAd', coeff: 1 }] },
          trigger: { kind: 'spellblade', cooldown: 1.5 },
          sourceKeys: ['SpellbladeDamage', 'Cooldown'],
        },
        {
          id: 'expose-self', label: 'Expose Weakness: the target takes 8% / 5% more damage from you', grade: 'B', type: 'damageAmp',
          percent: { base: 8, ranged: 5 }, appliesTo: 'all', uptime: { $t: 'exposeUptime' },
          notes: '8% for melee holders, 5% for ranged, for 4 s after a Spellblade attack on a champion.',
          sourceKeys: ['MeleeDamageAmp', 'RangedDamageAmp', 'DebuffDuration'],
        },
        {
          id: 'expose-allies', label: 'Expose Weakness: the target takes 8% / 5% more damage from allies', grade: 'B', type: 'damageAmp', beneficiary: 'ally',
          percent: { base: 8, ranged: 5 }, appliesTo: 'all', uptime: { $t: 'allyExposeUptime' },
          notes: 'The mark increases damage from all sources, so allies hitting the marked enemy gain as well. This is most of the item\'s value on a support who deals little damage.',
          sourceKeys: ['MeleeDamageAmp', 'RangedDamageAmp', 'DebuffDuration'],
        },
      ],
    },
    {
      ref: '3877#1', name: 'Active', kind: 'active',
      effects: [
        {
          id: 'wards', label: 'Stealth Wards (4 charges, refilled at the shop)', grade: 'C', type: 'utility', kind: 'vision', estimateGold: { $t: 'wardGold' },
          rationale: 'Vision is outside the fight the model evaluates, so this is a market comparable. The only ward the shop sells is the Control Ward at 75 g. A Stealth Ward is invisible, but it expires and does not disable enemy wards, so it is counted at 40% of that: 30 g. The item holds 4 charges that refill at the shop; with a visit every 4 to 5 minutes and not every charge used, about 12 wards are placed in the 15 minutes the scenario holds an item: 12 × 30 g = 360 g.',
          sourceKeys: ['StealthWardCap'],
        },
      ],
    },
  ],
  modelNotes: "A free upgrade of the finished support quest item: the 400 g shown is the price of the World Atlas, so the efficiency is not a purchase decision; compare the five upgrades with each other. The gold-per-10 line and the stats are the same on all five. Spellblade does not stack with Sheen, Trinity Force, Iceborn Gauntlet, Lich Bane, Essence Reaver or Dusk and Dawn.",
};

export default model;
