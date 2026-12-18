import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Elixir of Sorcery (2139) - consumable, 500 g
// Stats: none
//
// Passive texts and bin values (data/research/sr-items.json):
//   2139#0 [active] Consume: Grants 50 Ability Power and 15% Mana Regen for 3 minutes. While active, damaging a champion or turret deals 25 bonus true damage (5s against champions).
//       Effect2Amount (constant) value: 50
//       Effect6Amount (constant) value: 15, raw: 3, displayMultiplier: 5
//       Effect4Amount (constant) value: 3
//       Effect3Amount (constant) value: 25
//       Effect5Amount (constant) value: 5
//   hidden values: {"RequiredLevel":9,"TOOLTIPMinimumCost":600,"TOOLTIPReductionPerPink":75}

const model: ItemModel = {
  itemId: 2139,
  name: 'Elixir of Sorcery',
  reviewedPatch: '16.23.1',
  textHash: '8406a95df275',
  tunables: {
    elixirUptime: { label: 'Share of the time the elixir is active', default: 0.2, min: 0, max: 1, step: 0.05, unit: 'share of time', help: 'An elixir lasts 3 minutes; the scenario holds an item for 15 minutes, so one elixir is active 20% of that time. Set 1 to see its value while it is running.' },
  },
  referenceUsers: HINT.mage,
  passives: [
    {
      ref: '2139#0', name: 'Consume', kind: 'active',
      effects: [
        {
          id: 'ap', label: '50 ability power for 3 minutes', grade: 'B', type: 'stat',
          stats: { abilityPower: 50 }, uptime: { $t: 'elixirUptime' },
          notes: 'A 3-minute buff valued as its share of the 15 minutes the scenario holds an item.',
          sourceKeys: ['Effect2Amount', 'Effect4Amount'],
        },
        {
          id: 'mana', label: '15 mana per 5 s for 3 minutes', grade: 'B', type: 'resource',
          manaRestore: { base: 3 }, trigger: { kind: 'perSecond', uptime: { $t: 'elixirUptime' } },
          notes: 'The tooltip prints "15% Mana Regen", but the game constant is 3 mana per second shown × 5, and the wiki lists it as 15 flat mana regeneration per 5 s. Encoded as 3 mana per second while the elixir runs.',
          sourceKeys: ['Effect6Amount'],
        },
        {
          id: 'true-damage', label: '25 bonus true damage per champion every 5 s', grade: 'B', type: 'damage', damageType: 'true', aoe: true,
          amount: { base: 5 }, trigger: { kind: 'perSecond', uptime: { $t: 'elixirUptime' } },
          notes: '25 true damage with a 5 s cooldown on each champion is 5 damage per second on every champion you keep damaging; it is counted per second so the elixir uptime applies. Area damage triggers it on each enemy hit.',
          sourceKeys: ['Effect3Amount', 'Effect5Amount'],
        },
        { id: 'turrets', label: 'Bonus true damage to turrets', grade: 'C', type: 'ignored', reason: 'Structure-only: no value in a champion fight.' },
      ],
    },
  ],
  modelNotes: 'Requires level 9. An elixir is temporary: the default counts 3 of the 15 minutes an item is held. In practice elixirs are bought with spare gold at full build and renewed, which the uptime slider can express. Only one elixir can be active.',
};

export default model;
