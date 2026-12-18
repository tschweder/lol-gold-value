import type { ItemModel } from '../types.ts';

// Mosstomper Seedling (1103) - starter, 450 g
// Stats: none
// Item limit groups: GoldItems (with Scorchclaw Pup, Celestial Opposition, Solstice Sleigh, Gustwalker Hatchling, Bloodsong, Dream Maker, Zaz'Zak's Realmspike, Runic Compass, …); HuntersTalismanGroup (with Scorchclaw Pup, Gustwalker Hatchling); DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Gustwalker Hatchling, Bloodsong, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   1103#0 Jungle Companions: Summon a Mosstomper that assists you against monsters. / The companion grows as you hunt monsters, empowering your Smite. When fully grown, it completes your Jungle Quest and grants a Shield while out of combat and after killing large monsters.
//   hidden values: {"AvatarMonsterDR":0,"AvatarDamageCD":10,"TotalCounters":35,"Breakpoint1":20,"ChampKillAmount":1,"MonsterKillAmount":1,"EpicKillAmount":1,"TenacityAmount":0,"FallOffBuffDuration":1.5}

const model: ItemModel = {
  itemId: 1103,
  name: 'Mosstomper Seedling',
  reviewedPatch: '16.23.1',
  textHash: 'cc00330c456f',
  tunables: {
    shieldsPerFight: { label: 'Shields per fight', default: 1, min: 0, max: 2, step: 0.25, unit: 'per fight', help: 'The shield comes back after 10 s without taking damage (or after a monster camp), so you enter a fight with it and it does not return during a 10 s fight. Set 0 for the time before the companion is fully grown (35 treats).' },
    grownShare: { label: 'Share of the time the companion is fully grown', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The shield only exists once the companion is fully grown (35 treats). Over the time a jungler holds the item that is about the second half.' },
  },
  passives: [
    {
      ref: '1103#0', name: 'Jungle Companions', kind: 'passive',
      effects: [
        { id: 'companion', label: 'Companion that fights monsters', grade: 'C', type: 'ignored', reason: 'Monster-only: the companion attacks jungle monsters and heals you while clearing; no value in a champion fight.' },
        { id: 'quest', label: 'Grows with monster kills and upgrades Smite', grade: 'C', type: 'ignored', reason: 'Quest text: the growth (35 treats) and the Smite upgrades are the jungle role itself, not something the fight model can price.' },
        {
          id: 'shield', label: 'Fully grown: 200 to 360 shield when out of combat', grade: 'B', type: 'shield',
          amount: { base: [200, 209.41, 218.82, 228.24, 237.65, 247.06, 256.47, 265.88, 275.29, 284.71, 294.12, 303.53, 312.94, 322.35, 331.76, 341.18, 350.59, 360] },
          trigger: { kind: 'oncePerFight', times: { $t: 'shieldsPerFight' } }, effectiveness: { $t: 'grownShare' },
          notes: 'Only exists once the companion is fully grown; the item is then consumed and the effect stays. The shield amount is NOT in the extracted game constants (the data only has the 10 s out-of-combat timer); 200 to 360 is the live wiki value, spread evenly over levels 1 to 18. The shield lasts until it is broken, so it is counted in full.',
          sourceKeys: ['AvatarDamageCD'],
        },
        { id: 'large-monsters', label: 'Shield refreshes after killing a monster camp', grade: 'C', type: 'ignored', reason: 'Monster-only trigger; the shield is already assumed up at the start of each fight.' },
      ],
    },
  ],
  modelNotes: 'A jungle starter is bought for the jungle role: clear speed, sustain, Smite upgrades and treat gold are not modelled, so the 450 g is not "paid back" by this number. What is valued is the permanent buff you get when the companion is fully grown (35 treats), in champion fights; before that the champion-fight value is zero (set the tunable to 0). The shield amount comes from the wiki, not from the game files. Requires Smite.',
};

export default model;
