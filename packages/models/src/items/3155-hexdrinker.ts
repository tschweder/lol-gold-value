import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Hexdrinker (3155) - epic, 1300 g
// Stats: attackDamage 25, magicResist 25
// Item limit groups: LifelineItems (with Protoplasm Harness, Maw of Malmortius, Sterak's Gage, Seraph's Embrace, Immortal Shieldbow, Archangel's Staff)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3155#0 Lifeline (cooldown 90 s): Taking magic damage that would reduce your Health below 30% grants a 110-280 (lvl 1-18) (melee) / 82.5-210 (lvl 1-18) (ranged) magic damage Shield for 2.5 seconds.
//       Cooldown (constant) value: 90
//       LowHealthThreshold (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       MeleeRangedSplit (meleeRangedSplit) melee: [{"key":"MeleeItemCalcValue","kind":"calculation","flat":{"level1":110,"level18":280,"byLevel":[110,120,130,140,150,160,170,180,190,200,210,220,230,240,250,260,270,280]},"scalesWithLevel":true}], ranged{0: {"key":"RangedItemCalcValue","kind":"calculation","flat":{"level1":82.5,"level18":210,"byLevel":[82.5,90,97.5,105,112.5,120,127.5,135,142.5,150,157.5,165,172.5,180,187.5,195,202.5,210]},"scalesWithLevel":true}}
//       ShieldLifetime (constant) value: 2.5

const model: ItemModel = {
  itemId: 3155,
  name: 'Hexdrinker',
  reviewedPatch: '16.23.1',
  textHash: 'c9bd8c2237dc',
  tunables: {
    magicShieldUsed: { label: 'Share of the Lifeline shield absorbed', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share', help: 'Convention for Lifeline shields that only absorb magic damage: the general 0.8, times 0.75 because enough magic damage has to arrive while it lasts. About 0.8 against magic burst, close to 0 against a physical team.' },
    lifelineChance: { label: 'Share of fights in which Lifeline triggers', default: 0.5, min: 0, max: 1, step: 0.05, unit: 'share of fights', help: 'Convention for every Lifeline item: in about half of your fights you drop below the threshold while the fight is still undecided. The cooldown is counted separately, against the time between fights.' },
  },
  referenceUsers: HINT.fighter,
  passives: [
    {
      ref: '3155#0', name: 'Lifeline', kind: 'passive', uniqueGroup: 'Lifeline',
      effects: [
        {
          id: 'shield', label: 'Lifeline: magic damage shield 110-280 (melee) / 82.5-210 (ranged)', grade: 'B', type: 'shield',
          amount: {
            base: [110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 210, 220, 230, 240, 250, 260, 270, 280],
            ranged: [82.5, 90, 97.5, 105, 112.5, 120, 127.5, 135, 142.5, 150, 157.5, 165, 172.5, 180, 187.5, 195, 202.5, 210],
          },
          trigger: { kind: 'lifeline', cooldown: 90, chance: { $t: 'lifelineChance' } }, duration: 2.5, effectiveness: { $t: 'magicShieldUsed' },
          notes: 'Triggers when magic damage would take you below 30% health, once per 90 s. Physical and true damage go straight through it.',
          sourceKeys: ['MeleeItemCalcValue', 'RangedItemCalcValue', 'ShieldLifetime', 'Cooldown', 'LowHealthThreshold'],
        },
      ],
    },
  ],
};

export default model;
