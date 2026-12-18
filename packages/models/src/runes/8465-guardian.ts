import type { RuneModel } from '../types.ts';

// Guardian (8465) - Resolve, keystone, cooldown 75-40 by level s
//
// Text (data/generated/runes.json):
//   Guard allies within 350 units of you, and allies you target with spells for 2.5s. While Guarding, if you or the ally take more than a small amount of damage over the duration of the Guard, both of you gain a shield for 1.5s.
//   Strength: 40–150 (based on level) (+ 20% bonus AP) (+ 6% bonus health) Shield.
//   Damage Threshold: 40–150 (based on level) postmitigation damage.
//   Cooldown: 75–40 (based on level) seconds.
//
// Bin values:
//   SnuggleRange (constant) value: 350
//   ShieldBase (constant) value: 40
//   ShieldMax (constant) value: 150
//   APRatio (constant) value: 0.2
//   HPRatio (constant) value: 0.06
//   ShieldDuration (constant) value: 1.5
//   Cooldown (constant) value: 75, modes: {"ARAM":60}
//   GuardDuration (constant) value: 2.5
//   CooldownMaxLevel (constant) value: 40, modes: {"ARAM":30}
//   ThresholdMin (constant) value: 50
//   ThresholdMax (constant) value: 165
//   ThresholdCalc (calculation) perLevel: [40, 46.470588, 52.941176, …, 150], ratios: [], display: "40–150 (based on level)", source: "bin"
//   ShieldCalc (calculation) perLevel: [40, 46.470588, 52.941176, …, 150], ratios: [{"stat":"bonusAp","coeff":0.2},{"stat":"bonusHealth","coeff":0.06}], display: "40–150 (based on level) (+ 20% bonus AP) (+ 6% bonus health)", source: "bin"
//   CooldownCalc (calculation) perLevel: [75, 72.941176, 70.882353, …, 40], ratios: [], display: "75–40 (based on level)", source: "bin"
//
// End-of-game stats: var1 = Total Shield Strength (shielding)

const model: RuneModel = {
  runeId: 8465,
  name: 'Guardian',
  reviewedPatch: '16.23.1',
  textHash: '37314bd3610d',
  tunables: {
    allyGuarded: { label: 'Share of procs with an ally guarded', default: 0.6, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The ally only gets the shield if they are within 350 units of you or you targeted them with a spell in the last 2.5 s. A support next to the carry: 0.8 or more; a top laner fighting alone: 0.2.' },
  },
  effects: [
    {
      id: 'shield-self', label: 'Shield yourself: 40 to 150 (+20% AP) (+6% bonus health) for 1.5 s', grade: 'B', type: 'shield',
      amount: { base: [40, 46.470588, 52.941176, 59.411765, 65.882353, 72.352941, 78.823529, 85.294118, 91.764706, 98.235294, 104.705882, 111.176471, 117.647059, 124.117647, 130.588235, 137.058824, 143.529412, 150], ratios: [{ stat: 'ap', coeff: 0.2 }, { stat: 'bonusHealth', coeff: 0.06 }] },
      trigger: { kind: 'periodic', cooldown: [75, 72.941176, 70.882353, 68.823529, 66.764706, 64.705882, 62.647059, 60.588235, 58.529412, 56.470588, 54.411765, 52.352941, 50.294118, 48.235294, 46.176471, 44.117647, 42.058824, 40] }, duration: 1.5,
      notes: 'Triggers when you or the guarded ally take more than 50 to 165 post-mitigation damage within the guard (bin constants ThresholdMin / ThresholdMax, the client text and the wiki agree; the tooltip\'s 40 to 150 reuses the shield curve). In a fight that threshold is passed whenever the rune is ready, so it is counted on its cooldown. The shield lasts 1.5 s (bin and tooltip; the wiki says 2 s), so the engine counts it at 75%.',
      sourceKeys: ['ShieldCalc', 'ShieldBase', 'ShieldMax', 'APRatio', 'HPRatio', 'ShieldDuration', 'CooldownCalc', 'Cooldown', 'CooldownMaxLevel', 'ThresholdMin', 'ThresholdMax'],
    },
    {
      id: 'shield-ally', label: 'Shield the guarded ally for the same amount', grade: 'B', type: 'shield', beneficiary: 'oneAlly',
      amount: { base: [40, 46.470588, 52.941176, 59.411765, 65.882353, 72.352941, 78.823529, 85.294118, 91.764706, 98.235294, 104.705882, 111.176471, 117.647059, 124.117647, 130.588235, 137.058824, 143.529412, 150], ratios: [{ stat: 'ap', coeff: 0.2 }, { stat: 'bonusHealth', coeff: 0.06 }] },
      trigger: { kind: 'periodic', cooldown: [75, 72.941176, 70.882353, 68.823529, 66.764706, 64.705882, 62.647059, 60.588235, 58.529412, 56.470588, 54.411765, 52.352941, 50.294118, 48.235294, 46.176471, 44.117647, 42.058824, 40] }, duration: 1.5, effectiveness: { $t: 'allyGuarded' },
      notes: 'Allies within 350 units of you (SnuggleRange) or targeted by your spells in the last 2.5 s (GuardDuration; the wiki says 3 s) are guarded. One ally is counted.',
      sourceKeys: ['ShieldCalc', 'SnuggleRange', 'GuardDuration', 'ShieldDuration'],
    },
  ],
  modelNotes: 'The cooldown falls with level (CooldownCalc, 75 s to 40 s, copied per level).',
};

export default model;
