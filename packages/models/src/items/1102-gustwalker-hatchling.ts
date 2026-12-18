import type { ItemModel } from '../types.ts';

// Gustwalker Hatchling (1102) - starter, 450 g
// Stats: none
// Item limit groups: GoldItems (with Scorchclaw Pup, Celestial Opposition, Solstice Sleigh, Mosstomper Seedling, Bloodsong, Dream Maker, Zaz'Zak's Realmspike, Runic Compass, …); HuntersTalismanGroup (with Scorchclaw Pup, Mosstomper Seedling); DoransItems (with Scorchclaw Pup, Celestial Opposition, Doran's Shield, Doran's Blade, Solstice Sleigh, Doran's Ring, Mosstomper Seedling, Bloodsong, …)
//
// Passive texts and bin values (data/research/sr-items.json):
//   1102#0 Jungle Companions: Summon a Gustwalker that assists you against monsters. / The companion grows as you hunt monsters, empowering your Smite. When fully grown, it completes your Jungle Quest and grants Move Speed upon entering brush, increased when killing large monsters.
//   hidden values: {"Omnivamp":0.07,"AvatarCampMoveSpeed":0.3,"CampMSDuration":1.5,"AvatarMonsterDR":0,"TotalCounters":35,"Breakpoint1":20,"ChampKillAmount":1,"MonsterKillAmount":1,"EpicKillAmount":1,"AvatarEnhancedCampMS":0.45}

const model: ItemModel = {
  itemId: 1102,
  name: 'Gustwalker Hatchling',
  reviewedPatch: '16.23.1',
  textHash: '9c2946cd5fa7',
  tunables: {
    brushUptime: { label: 'Share of the time in (or just out of) a brush', default: 0.15, min: 0, max: 0.6, step: 0.05, unit: 'share of time', help: 'The 30% move speed holds while you stand in a brush and decays over 1.5 s after you leave it. 0.15 is a jungler pathing through the jungle and river. Set 0 for the time before the companion is fully grown (35 treats).' },
    campSpeedUptime: { label: 'Effective uptime of the speed after large monsters', default: 0.04, min: 0, max: 0.2, step: 0.01, unit: 'share of time', help: '45% move speed decaying over 1.5 s is worth about 0.75 s at full strength per large monster; about 3 large monsters a minute while clearing gives 0.04. Set 0 before the companion is fully grown.' },
  },
  passives: [
    {
      ref: '1102#0', name: 'Jungle Companions', kind: 'passive',
      effects: [
        { id: 'companion', label: 'Companion that fights monsters', grade: 'C', type: 'ignored', reason: 'Monster-only: the companion attacks jungle monsters and heals you while clearing; no value in a champion fight.' },
        { id: 'quest', label: 'Grows with monster kills and upgrades Smite', grade: 'C', type: 'ignored', reason: 'Quest text: the growth (35 treats) and the Smite upgrades are the jungle role itself, not something the fight model can price.' },
        {
          id: 'brush-speed', label: 'Fully grown: 30% move speed in brush', grade: 'B', type: 'stat',
          stats: { moveSpeedPercent: 30 }, uptime: { $t: 'brushUptime' },
          notes: 'Only exists once the companion is fully grown; the item is then consumed and the effect stays. Move speed is priced as a permanent stat, so the uptime is a share of all time, not of a fight.',
          sourceKeys: ['AvatarCampMoveSpeed', 'CampMSDuration'],
        },
        {
          id: 'camp-speed', label: 'Fully grown: 45% move speed after killing a large monster', grade: 'B', type: 'stat',
          stats: { moveSpeedPercent: 45 }, uptime: { $t: 'campSpeedUptime' },
          notes: 'Triggered by monsters, but it is ordinary move speed (faster pathing between camps), so it is priced as move speed at a small uptime rather than ignored.',
          sourceKeys: ['AvatarEnhancedCampMS', 'CampMSDuration'],
        },
      ],
    },
  ],
  modelNotes: 'A jungle starter is bought for the jungle role: clear speed, sustain, Smite upgrades and treat gold are not modelled, so the 450 g is not "paid back" by this number. What is valued is the permanent buff you get when the companion is fully grown (35 treats); before that the value is zero (set the tunables to 0). The value is entirely the two uptimes. Requires Smite.',
};

export default model;
