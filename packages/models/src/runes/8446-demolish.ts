import type { RuneModel } from '../types.ts';

// Demolish (8446) - Resolve, row 1, cooldown 30 s
//
// Text (data/generated/runes.json):
//   Your third attack against towers deals 85 (+ 28% maximum health) (melee) / 50 (+ 20% maximum health) (ranged) bonus physical damage.
//   Cooldown: 30s
//
// Bin values:
//   CooldownSeconds (constant) value: 30, modes: {"NEXUSBLITZ":30,"URF":30}
//   {8d810998} (constant) value: 8
//   {97664ba4} (constant) value: 3
//   BaseDamageMelee (constant) value: 85
//   BaseDamageRanged (constant) value: 50
//   HPRatioMelee (constant) value: 0.28
//   HPRatioRanged (constant) value: 0.2
//   DamageCalc (calculation) perLevel: [85, 85, 85, …, 85], ratios: [{"stat":"maxHealth","coeff":0.28}], display: "85 (+ 28% maximum health) (melee) / 50 (+ 20% maximum health) (ranged)", source: "bin", ranged: {"perLevel":[50,50,50,50,50,50,50,50,50,50,50,50,50,50,50,50,50,50],"ratios":[{"stat":"maxHealth","coeff":0.2}]}
//   {4e3f20aa} (calculation) perLevel: [50, 50, 50, …, 50], ratios: [{"stat":"maxHealth","coeff":0.2}], display: "50 (+ 20% maximum health)", source: "bin"
//   {5fecac03} (calculation) perLevel: [85, 85, 85, …, 85], ratios: [{"stat":"maxHealth","coeff":0.28}], display: "85 (+ 28% maximum health)", source: "bin"
//
// End-of-game stats: var1 = Total Bonus Damage (damage)

const model: RuneModel = {
  runeId: 8446,
  name: 'Demolish',
  reviewedPatch: '16.23.1',
  textHash: 'f6b9906b6214',
  effects: [
    { id: 'tower-damage', label: 'Third attack on a tower: 85 (+28% maximum health) / 50 (+20%) physical damage', grade: 'C', type: 'ignored', reason: 'Structure-only: towers are not part of the champion fight the model values.' },
  ],
  modelNotes: 'The rune is worth nothing in the fight model; its value (taking towers faster when you push) is outside what the tool measures. The unnamed bin constants (8 and 3) are the charge range and hit count for the tower hits.',
};

export default model;
