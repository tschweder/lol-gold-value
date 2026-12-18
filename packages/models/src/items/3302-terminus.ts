import type { ItemModel } from '../types.ts';

// Terminus (3302) - legendary, 3000 g
// Stats: attackDamage 30, attackSpeedPercent 35
// Item limit groups: LastWhisper (with Black Cleaver, Mortal Reminder, Last Whisper, Lord Dominik's Regards, Serylda's Grudge); VoidPen (with Cryptbloom, Blighting Jewel, Bloodletter's Curse, Void Staff)
//
// Passive texts and bin values (data/research/sr-items.json):
//   3302#0 Shadow: Attacks deal 30 + 0.1 x attackDamage:bonus + 0.1 x abilityPower:total bonus magic damage On-Hit.
//       OnHitDamage (calculation) flat: 30, ratios: [{"per":"attackDamage:bonus","coefficient":0.1},{"per":"abilityPower:total","coefficient":0.1}]
//   3302#1 Juxtaposition: Alternate between Light and Dark Attacks against champions: / - Light Attacks grant 6-8 (lvl 1-18) Armor and Magic Resist (up to 18-24 (lvl 1-18)) for 5s. / - Dark Attacks grant 10% Armor Penetration and Magic Penetration (up to 30%) for 5s.
//       ARMRPerHitScaling (calculation) flat: byLevel[6,6,6,6,6,6,6,6,6,6,7,7,7,8,8,8,8,8]
//       ARMRMaxScaling (calculation) flat: byLevel[18,18,18,18,18,18,18,18,18,18,21,21,21,24,24,24,24,24]
//       BuffDuration (constant) value: 5
//       PenPerHit (constant) value: 10, raw: 0.1, displayMultiplier: 100
//       PenMax (constant) value: 30, raw: 0.3, displayMultiplier: 100
//       BuffDuration (constant) value: 5
//   hidden values: {"DebuffDuration":5}

const model: ItemModel = {
  itemId: 3302,
  name: 'Terminus',
  reviewedPatch: '16.23.1',
  textHash: '1bc01875dfc3',
  passives: [
    {
      ref: '3302#0', name: 'Shadow', kind: 'passive',
      effects: [
        {
          id: 'on-hit', label: 'On-hit: 30 (+10% bonus AD) (+10% AP) magic damage', grade: 'B', type: 'damage', damageType: 'magic',
          amount: { base: 30, ratios: [{ stat: 'bonusAd', coeff: 0.1 }, { stat: 'ap', coeff: 0.1 }] },
          trigger: { kind: 'onHit' },
          notes: 'Bonus AD includes the item\'s own 30. The magic penetration from the Dark stacks below is not applied to this proc.',
          sourceKeys: ['OnHitDamage'],
        },
      ],
    },
    {
      ref: '3302#1', name: 'Juxtaposition', kind: 'passive',
      effects: [
        {
          id: 'light', label: 'Light attacks: 6 to 8 armor and magic resist per stack, up to 3 stacks', grade: 'B', type: 'stat',
          stats: {
            armor: { base: [6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 7, 7, 7, 8, 8, 8, 8, 8] },
            magicResist: { base: [6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 7, 7, 7, 8, 8, 8, 8, 8] },
          },
          uptime: 1, stacks: { max: 3, ramp: { stacks: 3, hitsPerStack: 2, hits: 'attacks' } },
          sourceKeys: ['ARMRPerHitScaling', 'ARMRMaxScaling', 'BuffDuration'],
          notes: 'Every second attack on a champion is a Light attack, so a stack takes two attacks. The average number of stacks follows the holder\'s own attack count (ramp): a champion who rarely attacks never stacks it.',
        },
        {
          id: 'dark-armor-pen', label: 'Dark attacks: 10% armor penetration per stack, up to 30%', grade: 'B', type: 'penetration', kind: 'armorPenPercent',
          amount: 30, uptime: 1, ramp: { stacks: 3, hitsPerStack: 2, hits: 'attacks' },
          sourceKeys: ['PenPerHit', 'PenMax', 'BuffDuration'],
          notes: '30% at three Dark stacks; every second attack is a Dark attack, so a stack takes two attacks. The average follows the holder\'s own attack count (ramp).',
        },
        {
          id: 'dark-magic-pen', label: 'Dark attacks: 10% magic penetration per stack, up to 30%', grade: 'B', type: 'penetration', kind: 'magicPenPercent',
          amount: 30, uptime: 1, ramp: { stacks: 3, hitsPerStack: 2, hits: 'attacks' },
          notes: 'Applies to your champion\'s own magic damage, at the stacks the holder\'s own attack count builds (ramp): a champion who rarely attacks gets almost none. The item\'s own magic on-hit damage (and that of other items) would benefit too; that is not counted.',
          sourceKeys: ['PenPerHit', 'PenMax', 'BuffDuration'],
        },
      ],
    },
  ],
  modelNotes: 'Light and Dark stacks only build on attacks against champions; the two stack tunables assume a champion who attacks about once a second and do not follow the holder\'s attack count, so a caster is credited with penetration and resistances it would not really stack. Terminus cannot be owned with the Last Whisper or Void Staff families (item limit groups).',
};

export default model;
