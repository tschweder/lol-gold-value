import type { ItemModel } from '../types.ts';

// Hexoptics C44 (2523) - legendary, 2800 g
// Stats: attackDamage 55, critChancePercent 25
//
// Passive texts and bin values (data/research/sr-items.json):
//   2523#0 Magnification: Deal up to 10% increased damage with Attacks, based on how far away the enemy is (max damage at 500 range).
//       MaxDamageAmp (constant) value: 10, raw: 0.1, displayMultiplier: 100
//       MaxRange (constant) value: 500
//   2523#1 Arcane Aim: When a champion that you damaged within 3 seconds dies, gain 100 additional attack range for 8 seconds.
//       TakedownWindow (constant) value: 3
//       ExtraRange (constant) value: 100
//       Duration (constant) value: 8

const model: ItemModel = {
  itemId: 2523,
  name: 'Hexoptics C44',
  reviewedPatch: '16.23.1',
  textHash: '0828171d6fe4',
  tunables: {
    magnificationShare: { label: 'Share of the Magnification bonus reached', default: 0.9, min: 0, max: 1, step: 0.05, unit: 'share', help: 'The bonus grows with the distance to your target. 1 = every attack from the distance assumed for your attack type (500+ units for ranged, about 150 for melee); lower it if enemies are usually on top of you.' },
    arcaneAimGold: { label: 'Value of Arcane Aim (+100 range after a takedown)', default: 150, min: 0, max: 600, step: 25, unit: 'g', help: 'Judgment call. 100 extra attack range for 8 s after a takedown; see the rationale on the effect.' },
  },
  passives: [
    {
      ref: '2523#0', name: 'Magnification', kind: 'passive',
      effects: [
        {
          id: 'amp', label: 'Up to 10% more attack damage with distance', grade: 'B', type: 'damageAmp',
          percent: { base: 3, ranged: 10 }, appliesTo: 'attacks', uptime: { $t: 'magnificationShare' },
          notes: 'Linear from 0% at 0 units to 10% at 500 units, measured edge to edge. A ranged champion attacking from 500 or more gets the full 10%; a melee champion at about 150 units gets 10% × 150 ÷ 500 = 3%. The 3% is that distance assumption, not a game constant.',
          sourceKeys: ['MaxDamageAmp', 'MaxRange'],
        },
      ],
    },
    {
      ref: '2523#1', name: 'Arcane Aim', kind: 'passive',
      effects: [
        {
          id: 'range', label: '+100 attack range for 8 s after a takedown', grade: 'C', type: 'utility', kind: 'range', estimateGold: { $t: 'arcaneAimGold' },
          rationale: 'Range has no gold price. It only starts after the first kill, so it covers roughly the last 30% of a fight. In that window 100 more range (about +18% for a 550-range marksman) lets you reach targets you would otherwise have to walk to: counted as about 7% more attacks in that window, i.e. 0.3 × 7% ≈ 2% more damage over the fight, at about 73 g per 1% of damage ≈ 150 g.',
          sourceKeys: ['ExtraRange', 'Duration', 'TakedownWindow'],
        },
      ],
    },
  ],
  modelNotes: 'Magnification is evaluated at one assumed distance per attack type; the model has no positions. The extra range from Arcane Aim also raises Magnification\'s reach for melee champions; that interaction is not counted.',
};

export default model;
