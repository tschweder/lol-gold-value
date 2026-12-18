import type { ItemModel } from '../types.ts';

// Fiendhunter Bolts (2512) - legendary, 2650 g
// Stats: attackSpeedPercent 45, critChancePercent 25, moveSpeedPercent 4
//
// Passive texts and bin values (data/research/sr-items.json):
//   2512#0 Night Vigil: Gain 30 Ultimate Ability Haste.
//       UltimateHaste (constant) value: 30
//   2512#1 Opening Barrage (cooldown 45 s): After casting your Ultimate, your next 3 basic attacks within 8 seconds gain 50% Attack Speed and Critically Strike for 80% of your normal Critical Strike damage. If an attack would already Critically Strike, it deals normal Critical Strike damage and also deals 15% bonus true damage.
//       Cooldown (constant) value: 45
//       NumberOfAttacks (constant) value: 3
//       Duration (constant) value: 8
//       BonusAS (constant) value: 50, raw: 0.5, displayMultiplier: 100
//       CritModifier (constant) value: 80, raw: 0.8, displayMultiplier: 100
//       BonusTrueDamage (constant) value: 15, raw: 0.15, displayMultiplier: 100

const model: ItemModel = {
  itemId: 2512,
  name: 'Fiendhunter Bolts',
  reviewedPatch: '16.23.1',
  textHash: 'd23ebcf2601e',
  tunables: {
    barrageNonCrits: { label: 'Barrage attacks that would not have crit', default: 1.5, min: 0, max: 3, step: 0.25, unit: 'attacks per barrage', help: 'Of the 3 empowered attacks after your ultimate, how many would have been normal hits: 3 × (1 − your crit chance). 1.5 = 50% crit chance. How often the barrage happens is counted separately: once per ultimate cast, in the fights where the ultimate is ready.' },
    barrageCrits: { label: 'Barrage attacks that would have crit anyway', default: 1.5, min: 0, max: 3, step: 0.25, unit: 'attacks per barrage', help: '3 × your crit chance. Together with the number above this adds up to 3 per ultimate cast.' },
    barrageUptime: { label: 'Opening Barrage attack speed uptime', default: 0.1, min: 0, max: 0.4, step: 0.05, unit: 'share of fight', help: 'The 50% attack speed lasts for three attacks, about 2 s of a 10 s fight (0.2), in the fights where the ultimate is ready. An 80 to 100 s ultimate is ready in about half of the fights (fight interval / (fight interval + cooldown)): 0.2 x 0.5. Raise it towards 0.2 for a short-cooldown ultimate.' },
  },
  passives: [
    {
      ref: '2512#0', name: 'Night Vigil', kind: 'passive',
      effects: [
        { id: 'ult-haste', label: '30 ultimate haste', grade: 'A', type: 'stat', stats: { ultimateHaste: 30 }, uptime: 1, sourceKeys: ['UltimateHaste'] },
      ],
    },
    {
      ref: '2512#1', name: 'Opening Barrage', kind: 'passive',
      effects: [
        {
          id: 'barrage-speed', label: '50% attack speed for the 3 attacks after your ultimate', grade: 'B', type: 'stat',
          stats: { attackSpeedPercent: 50 }, uptime: { $t: 'barrageUptime' },
          notes: 'The buff ends with the third attack (or after 8 s). It needs an ultimate cast, so the uptime carries the share of fights in which the ultimate is ready (tunable).',
          sourceKeys: ['BonusAS', 'NumberOfAttacks', 'Duration', 'Cooldown'],
        },
        {
          id: 'barrage-crit', label: 'Barrage attacks that would not crit strike for 80% of a critical strike', grade: 'B', type: 'damage', damageType: 'physical',
          // 80% of a 200% critical strike = 160% AD, i.e. 60% AD more than the normal hit it replaces
          amount: { ratios: [{ stat: 'ad', coeff: 0.6 }], scale: { $t: 'barrageNonCrits' } },
          trigger: { kind: 'onUltimate', cooldown: 45 }, maxTargets: 1,
          notes: '80% of a 200% critical strike is 160% AD, 60% AD more than the normal hit it replaces. With bonus critical strike damage (Infinity Edge) it is 0.8 × the bonus more; that part is not counted. The crit chance sits in the tunable because an amount cannot be scaled by (1 − crit chance). Triggers on any ultimate cast, including ultimates that deal no damage, in the fights where the ultimate is ready; the 45 s cooldown limits ultimates with very short cooldowns. The attacks hit one target, whatever the ultimate hits.',
          sourceKeys: ['CritModifier', 'NumberOfAttacks', 'Cooldown'],
        },
        {
          id: 'barrage-true', label: 'Barrage attacks that crit anyway deal 15% bonus true damage', grade: 'B', type: 'damage', damageType: 'true',
          // 15% of the attack's pre-mitigation damage; a critical strike deals 200% AD -> 30% AD
          amount: { ratios: [{ stat: 'ad', coeff: 0.3 }], scale: { $t: 'barrageCrits' } },
          trigger: { kind: 'onUltimate', cooldown: 45 }, maxTargets: 1,
          notes: '15% of the critical strike\'s damage before armor: 30% AD at the base 200% critical strike damage (more with Infinity Edge; not counted).',
          sourceKeys: ['BonusTrueDamage', 'NumberOfAttacks'],
        },
      ],
    },
  ],
  modelNotes: 'Opening Barrage is counted once per ultimate cast, in the fights where the ultimate is ready (and at most as often as its own 45 s cooldown allows); the attack speed line carries the same availability in its uptime tunable. Bonus critical strike damage is not applied to the barrage numbers.',
};

export default model;
