import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Malignance (3118) - legendary, 2700 g
// Stats: mana 600, abilityPower 90, abilityHaste 15
//
// Passive texts and bin values (data/research/sr-items.json):
//   3118#0 Scorn: Gain 20 Ultimate Ability Haste.
//       UltimateHaste (constant) value: 20
//   3118#1 Hatefog: Damaging a champion with your Ultimate burns the ground beneath them for 3s, dealing 60 + 0.05 x abilityPower:total magic damage per second and reducing their Magic Resist by 10.
//       GroundDuration (constant) value: 3
//       GroundBurnDamagePerTickTooltipOnly (calculation) flat: 60, ratios: [{"per":"abilityPower:total","coefficient":0.05}]
//       MagicResistanceShred (calculation) flat: 10
//   hidden values: {"AOESize":250,"MaxRadius":550}

const model: ItemModel = {
  itemId: 3118,
  name: 'Malignance',
  reviewedPatch: '16.23.1',
  textHash: 'fc9b2a5c7168',
  tunables: {
    shredUptime: { label: 'Magic resist shred uptime', default: 0.15, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight the target stands in the 3 s zone your ultimate leaves: 3 s of a 10 s fight (0.3), in the fights where the ultimate is ready. An 80 to 100 s ultimate is ready in about half of the fights (fight interval / (fight interval + cooldown)): 0.3 x 0.5. Raise it for a short-cooldown ultimate, lower it if targets walk out early.' },
    zoneShare: { label: 'Share of the burning ground the target stands in', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The ground burns for 3 s. 1 = the target stays for all of it (rooted or stunned); 0.6 = a target that walks out after about 2 s.' },
  },
  referenceUsers: HINT.manaMage,
  passives: [
    {
      ref: '3118#0', name: 'Scorn', kind: 'passive',
      effects: [
        { id: 'ult-haste', label: '20 ultimate haste', grade: 'A', type: 'stat', stats: { ultimateHaste: 20 }, uptime: 1, sourceKeys: ['UltimateHaste'] },
      ],
    },
    {
      ref: '3118#1', name: 'Hatefog', kind: 'passive',
      effects: [
        {
          id: 'burn', label: 'Burning ground after the ultimate', grade: 'B', type: 'damage', damageType: 'magic',
          // 60 + 5% AP per second for 3 s -> total over the duration
          amount: { base: 180, ratios: [{ stat: 'ap', coeff: 0.15 }], scale: { $t: 'zoneShare' } }, duration: 3,
          trigger: { kind: 'onUltimate', requiresDamage: true },
          notes: 'The ground burns for 3 s; enemies walk out of it, so only a share of the burn is taken (tunable). The engine counts it once per enemy the ultimate hits, and only for ultimates that deal damage.',
          sourceKeys: ['GroundBurnDamagePerTickTooltipOnly', 'GroundDuration'],
        },
        {
          id: 'mr-shred', label: '10 magic resist reduction in the zone', grade: 'B', type: 'penetration', kind: 'mrShredFlat',
          amount: 10, uptime: { $t: 'shredUptime' }, sharedWithAllies: true,
          sourceKeys: ['MagicResistanceShred'],
        },
      ],
    },
  ],
  modelNotes: 'The zone radius growth (hidden AOESize / MaxRadius) is not modelled.',
};

export default model;
