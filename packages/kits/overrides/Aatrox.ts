import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Aatrox/The Darkin Blade — three casts per cooldown, each +25% (x1 / x1.25 / x1.5 = 3.75 casts),
// sweetspot = bin QEdgeDamage (x1.75). Heuristic part 0 is already the 50/50 blend of QDamage and QEdgeDamage.
// Wiki Deathbringer Stance + bin passive calcs PDamage (4-10% target max health) and PCooldown (22-10 s by level,
// -2 s per champion hit): modelled as damage per second with the cooldown halved by hits.
// World Ender (wiki): +20/30/40% total AD for 10 s — no direct damage in the bin.
export default {
  id: 'Aatrox',
  passive: {
    trigger: 'perSecond',
    // QA round 2 (audit B3 / release-fixlist D6): Aatrox had no self-healing at all. (1) Deathbringer Stance heals for 100% of the damage it deals (wiki: heal modifier 1.0; tooltip
    // "restore {phealingratio}% of damage dealt"): the damage part again as a heal, x0.6 for what gets through magic resistance. (2) Umbral Dash's
    // passive heals for 16% (+1.3% per 100 bonus health) of the damage he deals to champions (bin TotalEVamp = 0.16 + 0.00013 x bonus health): applied
    // to the same one AD-ratio of damage per second that World Ender's equivalent assumes, x0.6 after mitigation = 9.6% AD per second (+0.0078% AD per
    // bonus health). World Ender's +50/75/100% self-healing is not added.
    parts: [
      dmg('magic', 'P:PDamage', { ratioOf: 'targetMaxHealth', divideBy: 'P:PCooldown', scale: 2 }),
      { kind: 'heal', calc: 'P:PDamage', ratioOf: 'targetMaxHealth', divideBy: 'P:PCooldown', scale: 1.2, recipient: 'self' },
      { kind: 'heal', ratios: [{ stat: 'ad', coeff: 0.096, coeffScaling: [{ stat: 'bonusHealth', coeff: 0.000078 }] }], recipient: 'self' },
    ],
    notes: ['Deathbringer Stance proc spread over its cooldown (22-10 s by level), assumed halved by attack/ability hits; arrays are per champion level', 'self-healing per second: 100% of the Deathbringer Stance damage and Umbral Dash\'s 16% (+1.3% per 100 bonus health) of about one AD-ratio of damage per second, both at 60% after mitigation; World Ender\'s healing bonus not added'],
  },
  abilities: {
    Q: { mix: [{ of: [[0, 3.75]], hitShare: 0.75 }], notes: ['all three casts counted (x1, x1.25, x1.5) with half of them on the sweetspot; hitShare 0.75 because landing all three is unrealistic'] },
    R: { parts: [dmg('physical', 'RTotalADAmp', { ratioOf: 'ad', perSecond: true, duration: 10 })], approx: 'World Ender is an AD steroid (+20/30/40% AD for 10 s); expressed as equivalent damage per second assuming about 1.0 AD-ratio worth of attacks and abilities per second' },
  },
} satisfies ChampionOverride;
