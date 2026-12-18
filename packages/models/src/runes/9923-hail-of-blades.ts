import type { RuneModel } from '../types.ts';

// Hail of Blades (9923) - Domination, keystone, cooldown 10 s
//
// Text (data/generated/runes.json):
//   When you attack an enemy champion, for up to 3 attacks, gain 90% (melee) / 60% (ranged) Attack Speed and deal 2–20 (based on level) (+ 10% AP) (+ 12% bonus AD) bonus true damage.
//   Cooldown: 10s.
//   Basic Attack resets increase the attack limit by +1, up to +2.
//   Allows you to temporarily exceed the Attack Speed limit.
//
// Bin values:
//   NumHits (constant) value: 3
//   Duration (constant) value: 3
//   ASBoost (constant) value: 0.9, modes: {"ARAM":1.2}
//   Cooldown (constant) value: 10
//   ASBoostRanged (constant) value: 0.6, modes: {"ARAM":0.8}
//   BonusDamageMin (constant) value: 2
//   BonusDamageMax (constant) value: 20
//   BonusADRatio (constant) value: 0.12
//   APRatio (constant) value: 0.1
//   MaxBonusHits (constant) value: 2
//   MeleeItemCalcValue (calculation) perLevel: [89.999998, 89.999998, 89.999998, …, 89.999998], ratios: [], display: "90", source: "bin"
//   RangedItemCalcValue (calculation) perLevel: [60.000002, 60.000002, 60.000002, …, 60.000002], ratios: [], display: "60", source: "bin"
//   ChampRange (calculation) perLevel: [1, 1, 1, …, 1], ratios: [], display: "1 (melee) / 2 (ranged)", source: "bin", ranged: {"perLevel":[2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2,2],"ratios":[]}
//   {792cf56b} (calculation) perLevel: [1, 1, 1, …, 1], ratios: [], display: "1", source: "bin"
//   {06387172} (calculation) perLevel: [2, 2, 2, …, 2], ratios: [], display: "2", source: "bin"
//   BonusDamage (calculation) perLevel: [2, 3.058824, 4.117647, …, 20], ratios: [{"stat":"ap","coeff":0.1},{"stat":"bonusAd","coeff":0.12}], display: "2–20 (based on level) (+ 10% AP) (+ 12% bonus AD)", source: "bin"
//
// End-of-game stats: var1 = Attacks made with extra Attack Speed (other); var2 = Damage Dealt (damage)

const model: RuneModel = {
  runeId: 9923,
  name: 'Hail of Blades',
  reviewedPatch: '16.23.1',
  textHash: 'eaabb2583fb5',
  tunables: {
    speedUptime: { label: 'Share of the fight with the Hail of Blades attack speed', default: 0.25, min: 0, max: 0.6, step: 0.05, unit: 'share of fight', help: 'The bonus lasts for three attacks (at most 3 s) and comes back after 10 s. With about one attack per second, three boosted attacks take about 1.7 s; about 1.4 bursts per 10 s fight (the cooldown rule) gives 0.25.' },
  },
  effects: [
    {
      id: 'attack-speed', label: '90% (melee) / 60% (ranged) attack speed for up to 3 attacks', grade: 'B', type: 'stat',
      stats: { attackSpeedPercent: { base: 90, ranged: 60 } }, uptime: { $t: 'speedUptime' },
      notes: 'Priced as attack speed for the share of the fight the burst lasts. The text lets it exceed the attack speed cap; the model caps attack speed at 2.5 as usual.',
      sourceKeys: ['ASBoost', 'ASBoostRanged', 'MeleeItemCalcValue', 'RangedItemCalcValue', 'NumHits', 'Duration', 'Cooldown'],
    },
    {
      id: 'true-damage', label: '2-20 (+10% AP, +12% bonus AD) true damage on each of the 3 attacks', grade: 'B', type: 'damage', damageType: 'true',
      amount: {
        base: [2, 3.058824, 4.117647, 5.176471, 6.235294, 7.294118, 8.352941, 9.411765, 10.470588, 11.529412, 12.588235, 13.647059, 14.705882, 15.764706, 16.823529, 17.882353, 18.941176, 20],
        ratios: [{ stat: 'ap', coeff: 0.1 }, { stat: 'bonusAd', coeff: 0.12 }],
      },
      trigger: { kind: 'firstAttacksAfterCooldown', attacks: 3, cooldown: 10 },
      notes: 'The first three attacks after each 10 s cooldown, never more than the attacks you make in the fight (a champion who rarely attacks gets little). The damage calculator\'s combo adds it to the first three attacks.',
      sourceKeys: ['BonusDamage', 'BonusDamageMin', 'BonusDamageMax', 'APRatio', 'BonusADRatio', 'NumHits', 'Cooldown'],
    },
    {
      id: 'resets', label: 'Attack resets add up to 2 more boosted attacks', grade: 'B', type: 'ignored',
      reason: 'Champion-specific: the kit data does not say which abilities reset the attack timer. Counted for no champion; champions with resets get more than shown.',
    },
  ],
  modelNotes: 'Summoner\'s Rift values; the ARAM attack speed values are not used.',
};

export default model;
