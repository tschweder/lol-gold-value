import type { ItemModel } from '../types.ts';

// Mercurial Scimitar (3139) - legendary, 3200 g
// Stats: attackDamage 50, magicResist 35, lifeStealPercent 10
// Item limit groups: Quicksilver (with Quicksilver Sash)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3139#0 [active] Quicksilver (cooldown 90 s): Activate to remove all crowd control debuffs (excluding Airborne) and gain 50% Move Speed for 2 seconds.
//       Cooldown (constant) value: 90
//       MoveSpeed (constant) value: 50, raw: 0.5, displayMultiplier: 100
//       MSDuration (constant) value: 2

const model: ItemModel = {
  itemId: 3139,
  name: 'Mercurial Scimitar',
  reviewedPatch: '16.23.1',
  textHash: 'fa666b2e1d06',
  tunables: {
    cleanseGold: { label: 'Value of removing crowd control', default: 600, min: 0, max: 2000, step: 50, unit: 'g', help: 'Judgment call. One cleanse per fight (90 s cooldown); worth nothing if the enemy has no crowd control worth removing. See the rationale on the effect.' },
    speedUptime: { label: 'Share of the fight with the 50% move speed', default: 0.1, min: 0, max: 0.2, step: 0.05, unit: 'share of fight', help: '2 s of a 10 s fight, in the fights where the active is ready: with a 90 s cooldown and a fight every 90 s on average that is half of them (0.2 x 0.5). Raise it to 0.2 if you have it for every fight.' },
  },
  passives: [
    {
      ref: '3139#0', name: 'Quicksilver', kind: 'active', uniqueGroup: 'Quicksilver',
      effects: [
        {
          id: 'cleanse', label: 'Remove all crowd control (except Airborne)', grade: 'C', type: 'utility', kind: 'cleanse', estimateGold: { $t: 'cleanseGold' },
          rationale: 'Two priced comparisons. Market: Quicksilver Sash costs 1300 g for 30 magic resist (600 g) and the same cleanse, so the game sells the active for 700 g. Tenacity: 30% tenacity costs 310 g and shortens every crowd control by 30%; if you are hit by about 1.5 hard crowd controls per fight that removes 0.45 of one, while the cleanse removes about 0.8 of one (it comes after your reaction time) and also works on Suppression: 0.8 ÷ 0.45 × 310 ≈ 550 g. Taken as 600 g.',
          sourceKeys: ['Cooldown'],
        },
        {
          id: 'move-speed', label: '50% move speed for 2 s', grade: 'B', type: 'stat',
          stats: { moveSpeedPercent: 50 }, uptime: { $t: 'speedUptime' },
          notes: 'In-combat move speed convention: the permanent move speed price x the share of the fight it is active x 0.5. 2 s of a 10 s fight, ready in half of the fights (90 s cooldown). Ghosting (walking through units) is not valued.',
          sourceKeys: ['MoveSpeed', 'MSDuration'],
          combatOnly: true,
        },
      ],
    },
  ],
};

export default model;
