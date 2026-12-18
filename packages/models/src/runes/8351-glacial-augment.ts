import type { RuneModel } from '../types.ts';

// Glacial Augment (8351) - Inspiration, keystone, cooldown 25 s
//
// Text (data/generated/runes.json):
//   Immobilizing an enemy champion will cause 3 glacial rays to emanate from them towards you and other nearby champions, creating frozen zones for 3 (+ the immobilizing effect's duration) seconds
//   Frozen zones Slow enemies by 20% (+ 6% per 100 AP) (+ 7% per 100 bonus AD) (+ 9% per 10% heal and shield power) and reduce their damage by 15% against your allies (not including yourself).
//   Cooldown: 25s
//
// Bin values:
//   SlowZoneDuration (constant) value: 3
//   SlowZoneSlowBase (constant) value: 20
//   SlowZoneLength (constant) value: 700
//   SlowZoneWidth (constant) value: 80
//   RayCount (constant) value: 3
//   Cooldown (constant) value: 25, modes: {"URF":15}
//   BeamPosIndent (constant) value: 100
//   CCCarryOverRatio (constant) value: 100
//   DmgReduction (constant) value: 0.15
//   SlowZoneSlowAPRatio (constant) value: 0.06
//   SlowZoneSlowbADRatio (constant) value: 0.07
//   SlowZoneSlowHealShieldRatio (constant) value: 90
//   SlowZoneCalc (calculation) perLevel: [0.2, 0.2, 0.2, …, 0.2], ratios: [{"stat":"ap","coeff":0.0006},{"stat":"bonusAd","coeff":0.0007},{"stat":"healShieldPower","coeff":0.9}], percent: true, display: "20% (+ 6% per 100 AP) (+ 7% per 100 bonus AD) (+ 9% per 10% heal and shield power)", source: "bin"
//
// End-of-game stats: var1 = Duration enemy champions slowed (seconds) (time); var2 = Damage Reduced (mitigated)

const model: RuneModel = {
  runeId: 8351,
  name: 'Glacial Augment',
  reviewedPatch: '16.23.1',
  textHash: '033317a02233',
  tunables: {
    glacialSlowGold: { label: 'Value of the frozen-zone slow', default: 90, min: 0, max: 400, step: 10, unit: 'g', help: 'Judgment call; see the rationale. Needs an immobilising ability; worth nothing without one.' },
    zoneUptime: { label: 'Enemy time inside the frozen zones', default: 0.15, min: 0, max: 0.5, step: 0.05, unit: 'share of fight', help: 'The zones last 3 s + the immobilise, are 80 units wide and come every 25 s (ready in about 80% of fights): enemies stand in them for about 1.5 to 2 s of a 10 s fight.' },
  },
  effects: [
    {
      id: 'slow', label: 'Frozen zones slow enemies by 20% (+6% per 100 AP) (+7% per 100 bonus AD) (+9% per 10% heal and shield power)', grade: 'C', type: 'utility', kind: 'slow', requires: { hasImmobilize: true },
      estimateGold: { $t: 'glacialSlowGold' },
      rationale: 'Slow yardstick: slow % × the target\'s move speed (about 390) × 12 g × share of the fight × 0.5. About 25% (20% base plus a little from AP or heal and shield power) on the enemies inside the zones for 15% of the fight: 0.25 × 390 × 12 × 0.15 × 0.5 ≈ 90 g. Zones that catch two enemies, or a long immobilise (it extends the zones), are worth more.',
      sourceKeys: ['SlowZoneCalc', 'SlowZoneSlowBase', 'SlowZoneSlowAPRatio', 'SlowZoneSlowbADRatio', 'SlowZoneSlowHealShieldRatio', 'SlowZoneDuration', 'RayCount', 'Cooldown'],
    },
    {
      id: 'damage-reduction', label: 'Enemies in the zones deal 15% less damage to your allies', grade: 'B', type: 'damageReduction', beneficiary: 'ally', requires: { hasImmobilize: true },
      percent: 15, appliesTo: 'all', uptime: { $t: 'zoneUptime' },
      notes: 'Allies only (not you), as the text says. The uptime is the share of the fight enemies stand in a zone.',
      sourceKeys: ['DmgReduction', 'SlowZoneDuration', 'Cooldown'],
    },
  ],
  modelNotes: 'Both effects need an immobilising ability (requires hasImmobilize, from the kit). The slow\'s scaling with ability power, bonus AD and heal and shield power is folded into the estimate.',
};

export default model;
