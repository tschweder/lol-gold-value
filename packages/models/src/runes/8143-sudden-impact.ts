import type { RuneModel } from '../types.ts';

// Sudden Impact (8143) - Domination, row 1, cooldown 10 s
//
// Text (data/generated/runes.json):
//   Damaging basic attacks and abilities deal a bonus 20–80 (based on level) True Damage to enemy champions after using a dash, leap, blink, teleport, or when leaving stealth.
//   Must be used within 4s
//   Cooldown: 10s
//
// Bin values:
//   ArmedDuration (constant) value: 4
//   Cooldown (constant) value: 10
//   MinDamageTooltip (constant) value: 20
//   MaxDamageTooltip (constant) value: 80
//   BaseDamage (calculation) perLevel: [20, 23.529412, 27.058824, …, 80], ratios: [], display: "20–80 (based on level)", source: "bin"
//
// End-of-game stats: var1 = Bonus Damage (damage)

const model: RuneModel = {
  runeId: 8143,
  name: 'Sudden Impact',
  reviewedPatch: '16.23.1',
  textHash: '9f3c39f8a882',
  tunables: {
    procsPerFight: { label: 'Sudden Impact procs per fight (champions with a dash or blink)', default: 1, min: 0, max: 1.4, step: 0.1, unit: 'procs', help: 'You must hit a champion within 4 s of a dash, leap, blink, teleport or leaving stealth; 10 s cooldown, so at most about 1.4 per fight. 1 = one dash into a fight per fight.' },
    procsWithoutDash: { label: 'Sudden Impact procs per fight (no dash in the kit)', default: 0.3, min: 0, max: 1.4, step: 0.1, unit: 'procs', help: 'Champions without a dash or blink still trigger it with Flash, and stealth champions (Twitch) when leaving stealth. 0.3 = Flash into a fight about one fight in three; raise it to 1 for a stealth champion.' },
  },
  effects: [
    {
      id: 'proc', label: '20-80 true damage after a dash, blink or stealth (10 s cooldown)', grade: 'B', type: 'damage', damageType: 'true',
      amount: { base: [20, 23.529412, 27.058824, 30.588235, 34.117647, 37.647059, 41.176471, 44.705882, 48.235294, 51.764706, 55.294118, 58.823529, 62.352941, 65.882353, 69.411765, 72.941176, 76.470588, 80] },
      trigger: { kind: 'oncePerFight', times: { $t: 'procsPerFight' } },
      requires: { hasDash: true },
      notes: 'Champions whose kit has a dash or blink (the kit flag). Stealth is not a kit flag: stealth champions without a dash fall under the line below.',
      sourceKeys: ['BaseDamage', 'MinDamageTooltip', 'MaxDamageTooltip', 'ArmedDuration', 'Cooldown'],
    },
    {
      id: 'proc-no-dash', label: '20-80 true damage after Flash or leaving stealth (no dash in the kit)', grade: 'B', type: 'damage', damageType: 'true',
      amount: { base: [20, 23.529412, 27.058824, 30.588235, 34.117647, 37.647059, 41.176471, 44.705882, 48.235294, 51.764706, 55.294118, 58.823529, 62.352941, 65.882353, 69.411765, 72.941176, 76.470588, 80] },
      trigger: { kind: 'oncePerFight', times: { $t: 'procsWithoutDash' } },
      requires: { hasDash: false },
      notes: 'Flash is a blink every champion has; stealth (Twitch) also triggers it. The kit data has no stealth flag, so this is the tunable count.',
      sourceKeys: ['BaseDamage', 'ArmedDuration', 'Cooldown'],
    },
  ],
};

export default model;
