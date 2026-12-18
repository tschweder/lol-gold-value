import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Bami's Cinder (6660) - epic, 900 g
// Stats: health 150, abilityHaste 5
// Item limit groups: ImmolateItems (with Hollow Radiance, Sunfire Aegis)
//
// Passive texts and bin values (data/research/sr-items.json):
//   6660#0 Immolate: After taking or dealing damage, deal 15 magic damage per second to nearby enemies for 3 seconds.
//       DPS (calculation) flat: 15
//       AuraDuration (constant) value: 3
//   hidden values: {"Range":300,"MinionMod":0.5,"Cooldown":12,"MonsterMod":1}

const model: ItemModel = {
  itemId: 6660,
  name: "Bami's Cinder",
  reviewedPatch: '16.23.1',
  textHash: '01fe90024baa',
  tunables: {
    auraUptime: { label: 'Immolate uptime', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight you are within 300 units of the enemies you are burning. Melee front-liners sit near 0.8; a kited tank much lower.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '6660#0', name: 'Immolate', kind: 'passive', uniqueGroup: 'Immolate',
      effects: [
        {
          id: 'aura', label: 'Burn aura: 15 magic damage per second', grade: 'B', type: 'damage', damageType: 'magic', aoe: true,
          amount: { base: 15 },
          trigger: { kind: 'perSecond', uptime: { $t: 'auraUptime' } },
          sourceKeys: ['DPS', 'AuraDuration', 'Range'],
        },
      ],
    },
  ],
  modelNotes: 'Damage to minions and monsters (hidden MinionMod / MonsterMod) is ignored: only champion fights are valued.',
};

export default model;
