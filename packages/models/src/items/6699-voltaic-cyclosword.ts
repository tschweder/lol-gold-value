import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Voltaic Cyclosword (6699) - legendary, 3000 g
// Stats: attackDamage 55, abilityHaste 10, lethality 10
//
// Passive texts and bin values (data/research/sr-items.json):
//   6699#0 Galvanize: Damaging an Enemy Champions with an ability triggers Energized if it is ready.
//   6699#1 Firmament: Your Energized Attack deals 8 (melee) / 6 (ranged)% target's Current Health as bonus physical damage and grants you 15 (melee) / 12 (ranged) Lethality for 4 seconds.
//       PercentHPMeleeRangedSplit (meleeRangedSplit) melee: [{"key":"PercentCurrentHPMelee","kind":"constant","value":8}], ranged{0: {"key":"PercentCurrentHPRanged","kind":"constant","value":6}}
//       LethalityBonusModMeleeRangedSplit (meleeRangedSplit) melee: [{"key":"LethalityBonusModMelee","kind":"constant","value":15}], ranged{0: {"key":"LethalityBonusModRanged","kind":"constant","value":12}}
//       LethalityBonusDuration (constant) value: 4
//   hidden values: {"LethalityAmount":10,"NonChampCap":200}

const model: ItemModel = {
  itemId: 6699,
  name: 'Voltaic Cyclosword',
  reviewedPatch: '16.23.1',
  textHash: 'd0ef4da4baaf',
  tunables: {
    lethalityUptime: { label: 'Firmament lethality uptime', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'The lethality lasts 4 s after each Energized proc. One proc at the start of the fight and a second one a few seconds later cover about 60% of a 10 s fight; fast attackers who keep moving reach more.' },
  },
  referenceUsers: HINT.adAssassin,
  passives: [
    {
      ref: '6699#0', name: 'Galvanize', kind: 'passive',
      effects: [
        {
          id: 'ability-trigger', label: 'Ability damage can deliver the Energized proc', grade: 'B', type: 'ignored',
          reason: 'Counted inside Firmament: this only lets an ability deliver a proc that is already charged, it does not charge Energized faster. It is why the proc is counted in full for champions who rarely basic attack.',
        },
      ],
    },
    {
      ref: '6699#1', name: 'Firmament', kind: 'passive',
      effects: [
        {
          id: 'proc', label: 'Energized proc: 8% (melee) / 6% (ranged) of current health', grade: 'B', type: 'damage', damageType: 'physical',
          amount: {}, targetHealth: { stat: 'targetCurrentHealth', coeff: 0.08, rangedCoeff: 0.06 },
          trigger: { kind: 'energized' },
          notes: 'Current health uses the scenario\'s average target health. The first proc of a fight usually lands on a nearly full target and deals more than that average; later procs deal less.',
          sourceKeys: ['PercentCurrentHPMelee', 'PercentCurrentHPRanged'],
        },
        {
          id: 'lethality', label: 'Energized proc: 15 (melee) / 12 (ranged) lethality for 4 s', grade: 'B', type: 'penetration', kind: 'lethality',
          amount: { base: 15, ranged: 12 }, uptime: { $t: 'lethalityUptime' },
          sourceKeys: ['LethalityBonusModMelee', 'LethalityBonusModRanged', 'LethalityBonusDuration'],
        },
      ],
    },
  ],
  modelNotes: 'The Energized proc count is capped at one per basic attack by the model, although Galvanize lets abilities deliver it too; for champions with very few attacks per fight this slightly undercounts. The 200 damage cap applies to non-champions only.',
};

export default model;
