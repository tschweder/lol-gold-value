import type { RuneModel } from '../types.ts';

// Presence of Mind (8009) - Precision, row 1, cooldown 8 s
//
// Text (data/generated/runes.json):
//   Damaging an enemy champion restores 6-50 (80% for ranged) mana or 6 energy.
//   Takedowns restore 15% of your maximum mana or energy.
//   Cooldown for damage restoration: 8s
//
// Bin values:
//   PercentManaRestore (constant) value: 0.15, modes: {"ARAM":0.1,"KINGPORO":0.1}
//   CooldownDuration (constant) value: 8
//   MinFlatRestore (constant) value: 6
//   MaxFlatRestore (constant) value: 50
//   EnergyRestore (constant) value: 6
//   RegenAmount (calculation) perLevel: [6, 6.8, 7.6, …, 44], ratios: [], display: "6–44 (based on level)", source: "bin"
//
// End-of-game stats: var1 = Resource Restored (other)

const model: RuneModel = {
  runeId: 8009,
  name: 'Presence of Mind',
  reviewedPatch: '16.23.1',
  textHash: '7f72d2816a37',
  tunables: {
    takedownsPerFight: { label: 'Takedowns per fight', default: 1, min: 0, max: 5, step: 0.25, unit: 'takedowns', help: 'Kills and assists on champions per fight. Each one restores 15% of your maximum mana.' },
    takedownManaUsed: { label: 'Share of the takedown mana you get to use', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share', help: 'Takedowns often come at the end of a fight or just before you recall, when the refill is wasted. 0.5 = half of it is spent before your bar would have been full anyway.' },
  },
  effects: [
    {
      id: 'mana-on-damage', label: 'Damaging a champion restores 6-44 mana (80% for ranged), every 8 s', grade: 'B', type: 'resource',
      manaRestore: {
        base: [6, 6.8, 7.6, 8.4, 9.2, 10, 12, 14, 16, 18, 20, 23.200001, 26.4, 29.6, 32.799999, 36, 40, 44],
        ranged: [4.8, 5.44, 6.08, 6.72, 7.36, 8, 9.6, 11.2, 12.8, 14.4, 16, 18.560001, 21.12, 23.68, 26.239999, 28.8, 32, 35.2],
      },
      trigger: { kind: 'afterHits', hits: 1, from: 'attacksOrAbilities', cooldown: 8 },
      requires: { usesMana: true },
      notes: 'The text says "6-50"; the game files\' level curve runs 6 → 44 over levels 1-18 (MaxFlatRestore 50 is only reached beyond 18), and the wiki agrees with the curve: the curve is used. The bin calculation has no ranged multiplier; the 80% for ranged champions is from the text and the wiki (RESEARCH §5) and is applied here. Only procs inside the fight are counted; poking champions between fights restores more.',
      sourceKeys: ['RegenAmount', 'MinFlatRestore', 'MaxFlatRestore', 'CooldownDuration'],
    },
    {
      id: 'energy', label: 'Or 6 energy', grade: 'C', type: 'ignored',
      reason: 'The model has no energy budget (energy champions are never limited by their resource), so energy restored is worth nothing in it.',
    },
    {
      id: 'mana-on-takedown', label: 'Takedowns restore 15% of maximum mana', grade: 'B', type: 'resource',
      manaRestore: { ratios: [{ stat: 'maxMana', coeff: 0.15 }] },
      trigger: { kind: 'oncePerFight', times: { $t: 'takedownsPerFight' } },
      effectiveness: { $t: 'takedownManaUsed' },
      requires: { usesMana: true },
      notes: 'The energy version (15% of maximum energy) is not modelled, as above.',
      sourceKeys: ['PercentManaRestore'],
    },
  ],
};

export default model;
