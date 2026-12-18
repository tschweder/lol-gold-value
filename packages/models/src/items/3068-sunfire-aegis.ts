import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Sunfire Aegis (3068) - legendary, 2800 g
// Stats: health 350, armor 50, abilityHaste 10
// Item limit groups: ImmolateItems (with Bami's Cinder, Hollow Radiance)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3068#0 Immolate: After taking or dealing damage, deal 20 + 0.015 x maxHealth:bonus magic damage per second to nearby enemies for 3 seconds.
//       DPS (calculation) flat: 20, ratios: [{"per":"maxHealth:bonus","coefficient":0.015}]
//       AuraDuration (constant) value: 3
//   hidden values: {"Range":300,"MinionMod":0.5,"MaxStacks":1,"DamageAmpPerStack":0,"StackDuration":0,"MonsterMod":0.8,"BaseDamagePerTickTOOLTIPONLY":20,"HPRatioPerTickTOOLTIPONLY":1.5}

const model: ItemModel = {
  itemId: 3068,
  name: 'Sunfire Aegis',
  reviewedPatch: '16.23.1',
  textHash: '657017505893',
  tunables: {
    auraUptime: { label: 'Immolate uptime', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight you are within 300 units of the enemies you are burning. Melee front-liners sit near 0.8; a kited tank much lower.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '3068#0', name: 'Immolate', kind: 'passive', uniqueGroup: 'Immolate',
      effects: [
        {
          id: 'aura', label: 'Burn aura', grade: 'B', type: 'damage', damageType: 'magic', aoe: true,
          amount: { base: 20, ratios: [{ stat: 'bonusHealth', coeff: 0.015 }] },
          trigger: { kind: 'perSecond', uptime: { $t: 'auraUptime' } },
          sourceKeys: ['DPS', 'AuraDuration'],
        },
      ],
    },
  ],
  modelNotes: 'Reduced damage to minions (50%) and monsters (80%) is ignored: only champion fights are valued.',
};

export default model;
