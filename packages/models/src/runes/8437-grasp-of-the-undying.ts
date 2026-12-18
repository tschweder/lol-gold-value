import type { RuneModel } from '../types.ts';

// Grasp of the Undying (8437) - Resolve, keystone
//
// Text (data/generated/runes.json):
//   Every 4s in combat, your next basic attack on a champion will:
//   Deal 3.5% maximum health (melee) / 1.4% maximum health (ranged) bonus magic damage.
//   Heal you for 1.3% maximum health (melee) / 0.52% maximum health (ranged) Health.
//   Permanently increase your health by 5 for melee Attacks and 2 for ranged ones.
//
// Bin values:
//   PercentHealthDamage (constant) value: 0.035
//   Window (constant) value: 5
//   TriggerTime (constant) value: 4
//   PercentHealthHeal (constant) value: 0.013
//   MaxHealthPerProc (constant) value: 5, modes: {"NEXUSBLITZ":15,"URF":15,"ARAM":10,"KINGPORO":10}
//   RangedPenaltyMod (constant) value: 0.4
//   RangedHealthPerProc (constant) value: 2, modes: {"NEXUSBLITZ":6,"URF":6,"ARAM":4,"KINGPORO":4}
//   MeleeFlatHeal (constant) value: 0
//   DamageCalc (calculation) perLevel: [0, 0, 0, …, 0], ratios: [{"stat":"maxHealth","coeff":0.035}], display: "3.5% maximum health (melee) / 1.4% maximum health (ranged)", source: "bin", ranged: {"perLevel":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ratios":[{"stat":"maxHealth","coeff":0.014}]}
//   HealCalc (calculation) perLevel: [0, 0, 0, …, 0], ratios: [{"stat":"maxHealth","coeff":0.013}], display: "1.3% maximum health (melee) / 0.52% maximum health (ranged)", source: "bin", ranged: {"perLevel":[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],"ratios":[{"stat":"maxHealth","coeff":0.0052}]}
//
// End-of-game stats: var1 = Total damage (damage); var2 = Total Healing (healing)

const model: RuneModel = {
  runeId: 8437,
  name: 'Grasp of the Undying',
  reviewedPatch: '16.23.1',
  textHash: 'f7edc104ca94',
  tunables: {
    graspProcsSoFar: { label: 'Grasp procs landed so far', default: 21, min: 0, max: 80, step: 1, unit: 'procs', byStage: { early: 9, mid: 21, late: 37, full: 46 }, help: 'Procs before this fight; each added 5 health (melee) / 2 (ranged) permanently. About 1.5 procs a minute for a laner who trades often: 9 at about 6 minutes (early preset), 21 at 14 (mid), 37 at 25 (late), 46 at 31 (full build) - 45 / 105 / 185 / 230 health for a melee holder. A roaming support or a jungler: about half.' },
  },
  effects: [
    {
      id: 'damage', label: 'Charged attack: 3.5% (melee) / 1.4% (ranged) of your maximum health as magic damage', grade: 'B', type: 'damage', damageType: 'magic',
      amount: { ratios: [{ stat: 'maxHealth', coeff: 0.035, rangedCoeff: 0.014 }] },
      trigger: { kind: 'afterHits', hits: 1, from: 'attacks', cooldown: 4, chargeUp: 4 },
      notes: 'Charges after 4 s in combat (chargeUp) and is spent by your next basic attack on a champion, then recharges in 4 s: about 2 procs in a 10 s fight (at 4 s and 8 s). Champions who rarely attack get fewer (the count follows basic attacks).',
      sourceKeys: ['DamageCalc', 'PercentHealthDamage', 'RangedPenaltyMod', 'TriggerTime'],
    },
    {
      id: 'heal', label: 'Charged attack: heal 1.3% (melee) / 0.52% (ranged) of your maximum health', grade: 'B', type: 'heal',
      amount: { ratios: [{ stat: 'maxHealth', coeff: 0.013, rangedCoeff: 0.0052 }] },
      trigger: { kind: 'afterHits', hits: 1, from: 'attacks', cooldown: 4, chargeUp: 4 },
      sourceKeys: ['HealCalc', 'PercentHealthHeal', 'RangedPenaltyMod', 'TriggerTime'],
    },
    {
      id: 'permanent-health', label: 'Permanent health: 5 (melee) / 2 (ranged) per proc', grade: 'B', type: 'stat',
      stats: { health: { base: 5, ranged: 2 } }, uptime: 1,
      stacks: { average: { $t: 'graspProcsSoFar' } },
      notes: 'The health earned before this fight: procs so far (a tunable that follows the scenario stage) × 5 (melee) / 2 (ranged). There is no cap in game.',
      sourceKeys: ['MaxHealthPerProc', 'RangedHealthPerProc'],
    },
  ],
  modelNotes: 'Window (5 s) and MeleeFlatHeal (0) in the bin are not in the text and change nothing. The health gained is valued as health at the scenario\'s stage, not as an average over the game.',
};

export default model;
