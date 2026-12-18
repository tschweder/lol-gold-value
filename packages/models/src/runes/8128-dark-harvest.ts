import type { RuneModel } from '../types.ts';

// Dark Harvest (8128) - Domination, keystone, cooldown 35 s
//
// Text (data/generated/runes.json):
//   Damaging a champion below 50% health deals 30 (+ 5% AP) (+ 10% bonus AD) (+11 per soul) adaptive damage and harvests their soul, permanently increasing Dark Harvest's damage by 11. Cooldown: 35s (resets to 1s on takedown)
//
// Bin values:
//   HarvestThreshold (constant) value: 0.5
//   Cooldown (constant) value: 35, modes: {"URF":12}
//   BaseDamage (constant) value: 30, modes: {"NEXUSBLITZ":15,"URF":10}
//   ADRatio (constant) value: 0.1, modes: {"URF":0.2}
//   APRatio (constant) value: 0.05, modes: {"URF":0.1}
//   DamagePerSoulEssence (constant) value: 11, modes: {"NEXUSBLITZ":2,"URF":2,"ARAM":5}
//   CooldownResetValue (constant) value: 1
//   TotalDamage (calculation) perLevel: [30, 30, 30, …, 30], ratios: [{"stat":"ap","coeff":0.05},{"stat":"bonusAd","coeff":0.1}], display: "30 (+ 5% AP) (+ 10% bonus AD)", source: "bin"
//
// End-of-game stats: var1 = Total Damage Dealt (damage); var2 = Total Souls Harvested (stacks)

const model: RuneModel = {
  runeId: 8128,
  name: 'Dark Harvest',
  reviewedPatch: '16.23.1',
  textHash: '3a562b501733',
  tunables: {
    souls: { label: 'Souls harvested', default: 10, byStage: { early: 3, mid: 10, late: 18, full: 24 }, min: 0, max: 40, step: 1, unit: 'souls', help: 'One soul per harvest, kept for the rest of the game, so it follows the game stage: early presets (about minute 7) 3, mid (about minute 17) 10, late (about minute 27) 18, full build (about minute 35) 24.' },
    resetHarvests: { label: 'Extra harvests per fight from takedown resets', default: 0.25, min: 0, max: 3, step: 0.25, unit: 'harvests', help: 'A takedown resets the cooldown to 1 s; a second enemy below half health can then be harvested in the same fight. 0.25 = once every four fights.' },
  },
  effects: [
    {
      id: 'harvest', label: 'Damaging a champion below 50% health: 30 (+5% AP, +10% bonus AD) adaptive damage', grade: 'B', type: 'damage', damageType: 'adaptive',
      amount: { base: 30, ratios: [{ stat: 'ap', coeff: 0.05 }, { stat: 'bonusAd', coeff: 0.1 }] },
      trigger: { kind: 'afterHits', hits: 1, from: 'attacksOrAbilities', cooldown: 35 },
      onlyBelowTargetHealthPercent: 50,
      notes: 'Physical or magic, whichever of bonus AD and AP you have more of. Ready in the fights its 35 s cooldown allows.',
      sourceKeys: ['TotalDamage', 'BaseDamage', 'APRatio', 'ADRatio', 'HarvestThreshold', 'Cooldown'],
    },
    {
      id: 'souls', label: '+11 damage per soul harvested', grade: 'B', type: 'damage', damageType: 'adaptive',
      amount: { base: 11, scale: { $t: 'souls' } },
      trigger: { kind: 'afterHits', hits: 1, from: 'attacksOrAbilities', cooldown: 35 },
      onlyBelowTargetHealthPercent: 50,
      notes: 'The same proc as above; the souls part is a separate line because the soul count is a tunable.',
      sourceKeys: ['DamagePerSoulEssence'],
    },
    {
      id: 'reset', label: 'Takedowns reset the cooldown to 1 s', grade: 'B', type: 'damage', damageType: 'adaptive',
      amount: { base: 30, ratios: [{ stat: 'ap', coeff: 0.05 }, { stat: 'bonusAd', coeff: 0.1 }] },
      trigger: { kind: 'oncePerFight', times: { $t: 'resetHarvests' } },
      onlyBelowTargetHealthPercent: 50,
      notes: 'Extra harvests after a reset, at the base damage; their souls part is not added (a small undercount).',
      sourceKeys: ['CooldownResetValue'],
    },
  ],
  modelNotes: 'Summoner\'s Rift values; URF, ARAM and Nexus Blitz overrides are not used. The damage calculator delays the proc to the first hit that starts with the target below 50%.',
};

export default model;
