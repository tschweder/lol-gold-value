import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Frozen Heart (3110) - legendary, 2500 g
// Stats: mana 400, armor 75, abilityHaste 20
//
// Passive texts and bin values (data/research/sr-items.json):
//   3110#0 Winter's Caress: Reduce the Attack Speed of nearby champions by 20%.
//       ASPDSlow (constant) value: 20, raw: -0.2, displayMultiplier: -100
//   hidden values: {"AuraRadius":700}

const model: ItemModel = {
  itemId: 3110,
  name: 'Frozen Heart',
  reviewedPatch: '16.23.1',
  textHash: 'dfa51cace9a1',
  tunables: {
    auraUptime: { label: 'Share of your attackers inside the aura', default: 0.8, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the basic attacks aimed at you that come from enemy champions within 700 units. Melee attackers always are; a long-range marksman often is not.' },
    allyCoverage: { label: "Share of your allies' attackers inside the aura", default: 0.3, min: 0, max: 1, step: 0.05, unit: 'share of fight', help: 'Share of the basic attacks aimed at your allies that come from enemy champions within 700 units of you. High when you stand between the teams or peel, low when you dive.' },
  },
  referenceUsers: { ...HINT.manaTank, include: ['Malphite', 'Rammus', 'Nautilus', 'Leona', 'Ornn'] },
  passives: [
    {
      ref: '3110#0', name: "Winter's Caress", kind: 'passive',
      effects: [
        {
          id: 'cripple-self', label: 'Nearby enemies attack 20% slower: fewer attacks on you', grade: 'B', type: 'damageReduction',
          percent: 20, appliesTo: 'attacks', uptime: { $t: 'auraUptime' },
          notes: '20% less attack speed is counted as 20% less basic-attack damage from the enemies in range. The share of incoming damage that is basic attacks comes from the scenario (physical share × 70%).',
          sourceKeys: ['ASPDSlow', 'AuraRadius'],
        },
        {
          id: 'cripple-allies', label: 'Nearby enemies attack 20% slower: fewer attacks on allies', grade: 'B', type: 'damageReduction', beneficiary: 'ally',
          percent: 20, appliesTo: 'attacks', uptime: { $t: 'allyCoverage' },
          notes: 'Valued as the same percentage of effective health for each ally in the scenario.',
          sourceKeys: ['ASPDSlow', 'AuraRadius'],
        },
      ],
    },
  ],
  modelNotes: 'Abilities and on-hit effects that scale with the enemy\'s attack speed lose more than 20%; attackers at the attack-speed cap lose less. Neither is modelled.',
};

export default model;
