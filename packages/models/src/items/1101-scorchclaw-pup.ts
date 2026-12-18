import type { ItemModel } from '../types.ts';

// Scorchclaw Pup (1101) - starter, 450 g
// Stats: none
// Item limit groups: GoldItems (with Celestial Opposition, Solstice Sleigh, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, Dream Maker, Zaz'Zak's Realmspike, Runic Compass, …); HuntersTalismanGroup (with Gustwalker Hatchling, Mosstomper Seedling); DoransItems (with Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Mosstomper Seedling, Bloodsong, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   1101#0 Jungle Companions: Summon a Scorchclaw that assists you against monsters. / The companion grows as you hunt monsters, empowering your Smite. When fully grown, it completes your Jungle Quest and periodically imbues your next Attack or Ability to burn enemies and Slow them. Killing large monsters readies this immediately.
//   hidden values: {"Omnivamp":0.07,"AvatarMonsterDR":0,"AvatarMaxHPBurnTotal":0.05,"AvatarBurnDuration":4,"AvatarSlowAmount":0.3,"AvatarSlowDuration":3,"AvatarDistPerStack":60,"AvatarMaxStacks":100,"AvatarTickRatePerXSeconds":1,"AvatarPassiveHaste":0,"AvatarAoERadius":250,"TotalCounters":35,"Breakpoint1":20,"ChampKillAmount":1,"MonsterKillAmount":1,"EpicKillAmount":1,"StacksPerHalfSec":3}

const model: ItemModel = {
  itemId: 1101,
  name: 'Scorchclaw Pup',
  reviewedPatch: '16.23.1',
  textHash: '387703ae466a',
  tunables: {
    burnsPerFight: { label: 'Ember burns per fight', default: 1, min: 0, max: 2, step: 0.25, unit: 'per fight', help: 'The burn needs 100 Ember stacks at 6 per second (about 17 s), so you enter a fight charged and it fires once in a 10 s fight. Set 0 for the time before the companion is fully grown (35 treats).' },
    slowGold: { label: 'Value of the slow', default: 150, min: 0, max: 500, step: 10, unit: 'g', help: 'Judgment call. A 30% slow for 3 s on the burned target once per fight; see the rationale on the effect. Set 0 before the companion is fully grown.' },
  },
  passives: [
    {
      ref: '1101#0', name: 'Jungle Companions', kind: 'passive',
      effects: [
        { id: 'companion', label: 'Companion that fights monsters', grade: 'C', type: 'ignored', reason: 'Monster-only: the companion attacks jungle monsters and heals you while clearing; no value in a champion fight.' },
        { id: 'quest', label: 'Grows with monster kills and upgrades Smite', grade: 'C', type: 'ignored', reason: 'Quest text: the growth (35 treats) and the Smite upgrades are the jungle role itself, not something the fight model can price.' },
        {
          id: 'burn', label: 'Fully grown: burn for 5% of max health as true damage over 4 s', grade: 'B', type: 'damage', damageType: 'true',
          amount: {}, targetHealth: { stat: 'targetMaxHealth', coeff: 0.05 }, duration: 4,
          trigger: { kind: 'oncePerFight', times: { $t: 'burnsPerFight' } },
          notes: 'Only exists once the companion is fully grown; the item is then consumed and the effect stays. Ember charges 3 stacks per 0.5 s up to 100, so it is ready at the start of a fight and returns after about 17 s. The burn also hits enemies within 250 units of the target; that small splash is not counted.',
          sourceKeys: ['AvatarMaxHPBurnTotal', 'AvatarBurnDuration', 'AvatarMaxStacks', 'StacksPerHalfSec', 'AvatarAoERadius'],
        },
        {
          id: 'slow', label: 'Fully grown: the burn slows by 30% for 3 s', grade: 'C', type: 'utility', kind: 'slow', estimateGold: { $t: 'slowGold' },
          rationale: 'Priced against move speed, the only priced stat a slow trades in. A 30% slow that decays over 3 s is about 15% on average for 30% of a 10 s fight: a 4.5% average move speed edge over the target, about 290 g at the move speed price (65 g per 1%). Counted at 50% of that, 150 g, because it holds against one enemy and only during fights, while bought move speed works everywhere.',
          notes: 'The game constant for the duration is 3 s; the wiki says the slow decays over 2 s. The constant is used.',
          sourceKeys: ['AvatarSlowAmount', 'AvatarSlowDuration'],
        },
        { id: 'large-monsters', label: 'Killing large monsters readies the burn', grade: 'C', type: 'ignored', reason: 'Monster-only trigger; the burn is already assumed ready at the start of each fight.' },
      ],
    },
  ],
  modelNotes: 'A jungle starter is bought for the jungle role: clear speed, sustain, Smite upgrades and treat gold are not modelled, so the 450 g is not "paid back" by this number. What is valued is the permanent buff you get when the companion is fully grown (35 treats), in champion fights; before that the champion-fight value is zero (set the tunables to 0). Requires Smite.',
};

export default model;
