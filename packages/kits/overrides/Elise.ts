import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Elise — Human form (Neurotoxin / Volatile Spiderling / Cocoon) and Spider form (Venomous Bite / Skittering Frenzy /
// Rappel) with separate cooldowns. bin: EliseHumanQ (in the slot spell), EliseSpiderQCast (BaseDamage + MissingHPDamage),
// EliseHumanW TotalDamage, EliseR PassiveTotalDamage (Spider-form on-hit) and SpiderlingTotalDamage (per Spiderling attack).
// The wiki's "Toggle" flag on Spider Form is the form swap.
export default {
  id: 'Elise',
  parseQuality: 'partial',
  notes: ['form champion: Q carries Neurotoxin and Venomous Bite together on one 6 s cooldown; Spider-form on-hit and Spiderlings are the on-hit passive'],
  passive: {
    name: 'Spider Form on-hit + Spiderlings (R)', trigger: 'onHit',
    parts: [dmg('magic', 'R:PassiveTotalDamage', { hitShare: 0.5 }), dmg('magic', 'R:SpiderlingTotalDamage', { scale: 2, hitShare: 0.4 })],
    notes: ['Spider form for half of the attacks; two Spiderlings attacking alongside 40% of the time'],
  },
  abilities: {
    Q: { mix: [{ of: [[0, 1]] }], parts: [dmg('magic', 'EliseSpiderQCast:BaseDamage'), dmg('magic', 'EliseSpiderQCast:MissingHPDamage', { ratioOf: 'targetMissingHealth' })], approx: 'Neurotoxin + Venomous Bite per cooldown' },
    W: { patch: { 0: { hitShare: 0.7 } }, notes: ['Volatile Spiderling; Skittering Frenzy (attack speed) not modelled'] },
    R: { isToggle: false, notes: ['form swap (3 s): no parts'] },
  },
} satisfies ChampionOverride;
