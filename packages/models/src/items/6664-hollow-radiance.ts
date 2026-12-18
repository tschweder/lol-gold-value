import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Hollow Radiance (6664) - legendary, 2800 g
// Stats: health 400, magicResist 40, abilityHaste 10, baseHealthRegenPercent 100
// Item limit groups: ImmolateItems (with Bami's Cinder, Sunfire Aegis)
//
// Passive texts and bin values (data/research/sr-items.json):
//   6664#0 Immolate: After taking or dealing damage, deal 15 + 0.01 x maxHealth:bonus magic damage per second to nearby enemies for 3 seconds.
//       DPS (calculation) flat: 15, ratios: [{"per":"maxHealth:bonus","coefficient":0.01}]
//       AuraDuration (constant) value: 3
//   6664#1 Desolate: Killing an enemy deals 30 + 0.02 x maxHealth:bonus magic damage around them.
//       ProcDamageTOOLTIPONLY (calculation) flat: 30, ratios: [{"per":"maxHealth:bonus","coefficient":0.02}]
//   hidden values: {"MinionMod":0.25,"MonsterMod":0.25,"Range":300,"BaseDamagePerTickTOOLTIPONLY":10,"HPRatioPerTickTOOLTIPONLY":1.75,"Cooldown":12,"ProcAoE":350,"ChampProcDPSMultiplier":4,"TakedownWindow":3,"ChampProcAoE":500}

const model: ItemModel = {
  itemId: 6664,
  name: 'Hollow Radiance',
  reviewedPatch: '16.23.1',
  textHash: 'f6d8684711d3',
  tunables: {
    auraUptime: { label: 'Immolate uptime', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the fight you are within 300 units of the enemies you are burning. Melee front-liners sit near 0.8; a kited tank much lower.' },
    eruptionHits: { label: 'Champions hit by takedown eruptions per fight', default: 1, min: 0, max: 6, step: 0.25, unit: 'hits', help: 'Takedowns you take part in × the other enemy champions within 500 units of the one who died. One takedown with one enemy standing next to it is 1.' },
  },
  referenceUsers: HINT.tank,
  passives: [
    {
      ref: '6664#0', name: 'Immolate', kind: 'passive', uniqueGroup: 'Immolate',
      effects: [
        {
          id: 'aura', label: 'Burn aura: 15 (+1% bonus health) magic damage per second', grade: 'B', type: 'damage', damageType: 'magic', aoe: true,
          amount: { base: 15, ratios: [{ stat: 'bonusHealth', coeff: 0.01 }] },
          trigger: { kind: 'perSecond', uptime: { $t: 'auraUptime' } },
          sourceKeys: ['DPS', 'AuraDuration', 'Range'],
        },
      ],
    },
    {
      ref: '6664#1', name: 'Desolate', kind: 'passive',
      effects: [
        { id: 'unit-kills', label: 'Killing a minion or monster: 30 (+2% bonus health) magic damage around it', grade: 'C', type: 'ignored', reason: 'Wave and camp clear: the eruption from non-champion kills only matters outside champion fights.' },
        {
          id: 'takedown-eruption', label: 'Champion takedown: 60 (+4% bonus health) magic damage around them', grade: 'B', type: 'damage', damageType: 'magic',
          // hidden ChampProcDPSMultiplier 4 × Immolate's 15 (+1% bonus health) per tick
          amount: { base: 60, ratios: [{ stat: 'bonusHealth', coeff: 0.04 }] },
          trigger: { kind: 'oncePerFight', times: { $t: 'eruptionHits' } },
          notes: 'The game tooltip only shows the non-champion eruption (30 + 2% bonus health, twice Immolate). The champion version is four times Immolate (hidden ChampProcDPSMultiplier 4, within 500 units, takedown within 3 s of damaging them), as the wiki also describes. The dying champion is not damaged, so the tunable counts the other enemies hit.',
          sourceKeys: ['ProcDamageTOOLTIPONLY', 'ChampProcDPSMultiplier', 'ChampProcAoE', 'TakedownWindow', 'DPS'],
        },
      ],
    },
  ],
  modelNotes: 'Increased Immolate damage to minions and monsters (125%) is ignored: only champion fights are valued.',
};

export default model;
