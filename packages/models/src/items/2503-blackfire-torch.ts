import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Blackfire Torch (2503) - legendary, 2800 g
// Stats: mana 600, abilityPower 80, abilityHaste 20
//
// Passive texts and bin values (data/research/sr-items.json):
//   2503#0 Baleful Blaze: Damaging Abilities deals 20 + 0.02 x abilityPower:total bonus magic damage per second for 3 seconds.
//       BurnDamagePerSecondCalc (calculation) flat: 20, ratios: [{"per":"abilityPower:total","coefficient":0.02}]
//       BurnDuration (constant) value: 3
//   2503#1 Blackfire: For each enemy champion, epic and large monster affected by your Baleful Blaze, gain 4% Ability Power.
//       APPerStack (constant) value: 4, raw: 0.04, displayMultiplier: 100
//   hidden values: {"MonsterDamageBonus":20,"TickFrequency":0.5,"MinionDPS":20,"MinionAP":0.02,"MonsterDPS":40,"MonsterAP":0.02}

const model: ItemModel = {
  itemId: 2503,
  name: 'Blackfire Torch',
  reviewedPatch: '16.23.1',
  textHash: '2b13b881e141',
  tunables: {
    blackfirePercent: { label: 'Average ability power bonus from Blackfire', default: 5, min: 0, max: 20, step: 1, unit: '%', help: '4% ability power per enemy champion currently burning. 5% = between one and two enemies burning for most of the fight; 20% = the whole enemy team.' },
  },
  referenceUsers: HINT.manaMage,
  passives: [
    {
      ref: '2503#0', name: 'Baleful Blaze', kind: 'passive',
      effects: [
        {
          id: 'burn', label: 'Burn: 20 (+2% AP) per second for 3 s', grade: 'B', type: 'damage', damageType: 'magic',
          // 20 + 2% AP per second for 3 s -> total over the duration
          amount: { base: 60, ratios: [{ stat: 'ap', coeff: 0.06 }] }, duration: 3,
          trigger: { kind: 'onAbilityHit', perTarget: true },
          notes: 'Each damaging ability refreshes the 3 s burn; the engine caps it at the length of the fight. Applies to every enemy your abilities hit.',
          sourceKeys: ['BurnDamagePerSecondCalc', 'BurnDuration'],
        },
      ],
    },
    {
      ref: '2503#1', name: 'Blackfire', kind: 'passive',
      effects: [
        {
          id: 'ap-amp', label: '4% ability power per burning enemy champion', grade: 'B', type: 'statAmp', stat: 'abilityPower', percent: { $t: 'blackfirePercent' }, scope: 'total',
          notes: '4% per burning champion × the average number of champions burning is folded into one tunable. The wiki says it adds to other percent ability power bonuses (Rabadon\'s Deathcap) instead of multiplying them. Epic and large monsters also count; that part is not valued.',
          sourceKeys: ['APPerStack'],
        },
      ],
    },
  ],
  modelNotes: 'The higher burn against monsters and minions (hidden MonsterDPS / MinionDPS) is ignored: only champion fights are valued.',
};

export default model;
