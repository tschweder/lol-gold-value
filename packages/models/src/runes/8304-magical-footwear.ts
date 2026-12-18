import type { RuneModel } from '../types.ts';

// Magical Footwear (8304) - Inspiration, row 1
//
// Text (data/generated/runes.json):
//   You get free Slightly Magical Footwear at 12 min, but you cannot buy boots before then. For each takedown you acquire the boots 45s sooner.
//   Slightly Magical Footwear grants you an additional 10 Move Speed.
//
// Bin values:
//   GiveBootsAtMinute (constant) value: 12, modes: {"NEXUSBLITZ":6,"URF":6,"ARAM":8,"FIRSTBLOOD":6,"KINGPORO":8,"SWIFTPLAY":8,"{a110bc47}":6,"Ruby":6,"RUBY_TRIAL_1":6,"RUBY_TRIAL_2":6,"RUBY_TRIAL_3":6}
//   {c07791e4} (constant) value: 300
//   SecondsSoonerPerTakedown (constant) value: 45, modes: {"NEXUSBLITZ":30,"URF":30,"ARAM":30,"FIRSTBLOOD":30,"KINGPORO":30,"SWIFTPLAY":30,"{a110bc47}":20}
//   AdditionalMovementSpeed (constant) value: 10
//
// End-of-game stats: var1 = Boots arrival time (minutes) (time); var2 = Boots arrival time (tens of seconds) (time); var3 = Boots arrival time (seconds) (time)

const model: RuneModel = {
  runeId: 8304,
  name: 'Magical Footwear',
  reviewedPatch: '16.23.1',
  textHash: 'be4958ab2642',
  tunables: {
    footwearNet: { label: 'Net gold of the free boots', default: 200, min: 0, max: 300, step: 25, unit: 'g', help: 'Boots (300 g) for free, less the cost of not being allowed to buy boots before they arrive (12 min, 45 s sooner per takedown; most players buy boots at 6 to 9 minutes): about 25 move speed for 3 to 4 minutes, roughly 100 g.' },
  },
  effects: [
    {
      id: 'boots', label: 'Free Slightly Magical Footwear at 12 min (45 s sooner per takedown); no boots before', grade: 'B', type: 'gold',
      flat: { $t: 'footwearNet' },
      notes: 'The boots\' own 25 move speed is the item\'s stat block (they count toward your build as Boots); this line is only the gold saved, net of the restriction.',
      sourceKeys: ['GiveBootsAtMinute', 'SecondsSoonerPerTakedown'],
    },
    {
      id: 'speed', label: 'The boots grant 10 more move speed (kept when upgraded)', grade: 'A', type: 'stat', stats: { moveSpeedFlat: 10 }, uptime: 1,
      sourceKeys: ['AdditionalMovementSpeed'],
    },
  ],
};

export default model;
