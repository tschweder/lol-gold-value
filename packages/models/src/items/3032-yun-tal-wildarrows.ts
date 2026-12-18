import type { ItemModel } from '../types.ts';

// Yun Tal Wildarrows (3032) - legendary, 3000 g
// Stats: attackDamage 50, attackSpeedPercent 45, critChancePercent 0
//
// Passive texts and bin values (data/research/sr-items.json):
//   3032#0 Practice Makes Lethal: On-Attack, gain + 0.4 (melee) / 0.2 (ranged)% Critical Strike Chance permanently up to 25%.
//       CritPerStackCalc (calculation) flat: 0.4, ranged{flat: 0.2}
//       CritMax (constant) value: 25
//   3032#1 Flurry (cooldown 30 s): On-Attacking an enemy champion, gain 30% Attack Speed for 6 seconds. / Attacks reduce this cooldown by 1 second, increased to 2 seconds for Critical Strikes.
//       Cooldown (constant) value: 30
//       ASMod (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       ASDuration (constant) value: 6
//       AACDR (constant) value: 1
//       CritCDR (constant) value: 2

const model: ItemModel = {
  itemId: 3032,
  name: 'Yun Tal Wildarrows',
  reviewedPatch: '16.23.1',
  textHash: '4a9c381f617a',
  tunables: {
    practiceCrit: { label: 'Average crit chance from Practice Makes Lethal', default: 22, min: 0, max: 25, step: 1, unit: '%', help: '0.2% per attack for ranged champions (125 attacks to the 25% cap), 0.4% for melee (63 attacks). The cap takes about three minutes of attacking; 22% is the average over the 15 minutes the item is held.' },
    flurryUptime: { label: 'Flurry uptime', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: '30% attack speed for 6 s from your first attack on a champion: 0.6 of a 10 s fight. Every attack takes 1 s off the 30 s cooldown (critical strikes 2 s), so a fast attacker with high crit gets a second Flurry late in a long fight.' },
  },
  passives: [
    {
      ref: '3032#0', name: 'Practice Makes Lethal', kind: 'passive',
      effects: [
        {
          id: 'crit-stacks', label: 'Up to 25% critical strike chance, gained permanently by attacking', grade: 'B', type: 'stat',
          stats: { critChancePercent: { $t: 'practiceCrit' } }, uptime: 1,
          notes: 'The item\'s stat block shows 0% critical strike chance; all of its crit comes from this passive, so nothing is counted twice.',
          sourceKeys: ['CritPerStackCalc', 'CritMax'],
        },
      ],
    },
    {
      ref: '3032#1', name: 'Flurry', kind: 'passive',
      effects: [
        {
          id: 'flurry', label: '30% attack speed for 6 s after attacking a champion', grade: 'B', type: 'stat',
          stats: { attackSpeedPercent: 30 }, uptime: { $t: 'flurryUptime' },
          sourceKeys: ['ASMod', 'ASDuration', 'Cooldown'],
        },
        { id: 'cooldown', label: 'Attacks shorten the Flurry cooldown', grade: 'B', type: 'ignored', reason: 'Counted inside the Flurry uptime: the 30 s cooldown (1 s less per attack, 2 s per critical strike) is always over before the next fight and only brings a second Flurry at the end of a long one.' },
      ],
    },
  ],
};

export default model;
