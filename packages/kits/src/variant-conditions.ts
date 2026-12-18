// When does each alternative of a `variantOf` group apply? (EffectPart.variantCondition, coordinator follow-up 2026-12-05.)
// Keyed by "<Champion>.<slot>.<group>", one condition per alternative in the order the parts appear in the kit.
// The fight model ignores these (it keeps variantWeight); the damage calculator uses them to pick the alternative for its dummy.
//
// Conventions:
//   - a step condition ("below 30% of their maximum health") is targetHealthBelowPercent on the stronger alternative and
//     targetHealthAbovePercent on the other one, same threshold;
//   - a value that grows LINEARLY with the target's missing health has two end points: the minimum carries
//     targetHealthAbovePercent: 100 (= at full health) and the maximum targetHealthBelowPercent: X, the health at which the
//     maximum is reached (0 when the scaling runs all the way to 0% health); in between the game value is linear in the
//     target's missing health, so the calculator can interpolate between the two alternatives;
//   - health that is not the dummy's (the caster's own, an ally's) is only described in `note`.
// Thresholds and stack counts are from the wiki ability templates (wiki-cache / wiki-live, data only), checked against the bin.
import type { EffectPart } from './types.ts';

type C = NonNullable<EffectPart['variantCondition']>;
const linear = (atMax: number, per: string): [C, C] => [
  { targetHealthAbovePercent: 100, note: `at full health; ${per}` },
  { targetHealthBelowPercent: atMax, note: atMax > 0 ? `reached at ${atMax}% health or below` : 'reached at 0% health (the scaling runs to the end)' },
];
const n = (...notes: string[]): C[] => notes.map((note) => ({ note }));
const emp = (normal: string, empowered: string): C[] => [{ empowered: false, note: normal }, { empowered: true, note: empowered }];

export const VARIANT_CONDITIONS: Record<string, C[]> = {
  // ---- selected by the target's health
  'Akali.R.recast': linear(30, '+2.86% per 1% missing health, capped at 70% missing health'),
  'Akshan.R.execute': linear(0, '+2% per 1% missing health per bullet'),
  'Akshan.R.execute-crit': linear(0, '+2% per 1% missing health per bullet'),
  'Aurora.Q.missing-health': linear(0, 'the recast bolt grows with the target\'s missing health up to +50%'),
  'Belveth.E.missing-health': linear(0, '+1% per 1% missing health per strike'),
  'Evelynn.R.execute': [{ targetHealthAbovePercent: 30 }, { targetHealthBelowPercent: 30, note: '240% damage below 30% of maximum health' }],
  'Jhin.R.shots': linear(0, '+3% per 1% missing health per shot'),
  'Jhin.R.fourth-shot': linear(0, '+3% per 1% missing health'),
  'KogMaw.R.missing-health': [{ targetHealthAbovePercent: 40, note: 'above 40% health the damage rises from x1 (full health) to x1.5 (0.833% per 1% missing health)' }, { targetHealthBelowPercent: 40, note: 'doubled below 40% of maximum health' }],
  'LeeSin.Q.missing-health': linear(0, '+1% per 1% missing health'),
  'Locke.P.missing-health': linear(30, '+7.14% per 5% missing health, capped at 70% missing health'),
  'Morgana.W.missing-health': linear(0, '+1% per 1% missing health'),
  'Naafiri.Q.missing-health': linear(0, 'the bonus grows with the target\'s missing health, capped at 100% missing health'),
  'Riven.R.missing-health': linear(25, '+2.667% per 1% missing health, capped at +200% at 75% missing health'),
  'Seraphine.Q.missing-health': linear(25, '+1% per 1% missing health, capped at 75% missing health'),
  'Shaco.E.execute': [{ targetHealthAbovePercent: 30 }, { targetHealthBelowPercent: 30, note: '+50% below 30% of maximum health' }],
  'Veigar.R.missing-health': linear(33.33, '+1.5% per 1% missing health, capped at 66.67% missing health'),
  // ---- selected by something else: the caster's or an ally's health, stacks, charge, position, empowerment
  'Aatrox.Q.cast-1': n('edge of the blade', 'sweet spot'),
  'Aatrox.Q.cast-2': n('edge of the blade', 'sweet spot'),
  'Aatrox.Q.cast-3': n('edge of the blade', 'sweet spot'),
  'Anivia.E.chilled': n('target not Chilled', 'target Chilled (double damage)'),
  'Anivia.R.formed': n('while the storm forms (first 1.5 s)', 'fully formed storm'),
  'Bard.W.charge': n('shrine just placed', 'shrine fully charged'),
  'Brand.W.ablaze': n('target not Ablaze', 'target Ablaze (+25%)'),
  'Corki.R.missile': n('normal missile', 'every third missile is a Big One'),
  'Darius.Q.zone': n('hit by the blade (outer ring)', 'hit by the handle (inner ring)'),
  'Darius.R.stacks': [{ stacks: 0, note: 'no Hemorrhage stacks' }, { stacks: 5, note: '+20% per Hemorrhage stack, capped at 5' }],
  'DrMundo.E.missing-health': n('Dr. Mundo at full health', "grows with Dr. Mundo's OWN missing health, capped at 70% missing health"),
  'Ekko.R.damage-taken': n('no damage taken in the last 4 s', 'heal grows with the damage taken in the last 4 s'),
  'Evelynn.E.empowered': emp('normal cast', 'empowered after Demon Shade'),
  'Fiddlesticks.Q.feared': n('target not feared', 'target already feared (double damage)'),
  'Fizz.R.shark': n('cast at short range (Guppy)', 'cast at long range (Gigalodon)'),
  'Galio.W.charge': n('released at once', 'fully charged'),
  'Gnar.R.wall': n('no wall behind the target', 'target knocked into a wall'),
  'Gragas.Q.ferment': n('detonated at once', 'fully fermented barrel'),
  'Hecarim.E.distance': n('charge just started', 'full charge distance'),
  'Irelia.W.charge': n('released at once', 'fully charged'),
  'Janna.Q.charge': n('released at once', 'fully charged'),
  'Jax.E.dodged': n('no attacks dodged', 'maximum attacks dodged'),
  'Jayce.Q.gate': n('Shock Blast', 'Shock Blast through the Acceleration Gate'),
  'Jinx.R.distance': n('point blank', 'full distance'),
  'Karthus.Q.isolated': n('several enemies hit', 'single enemy hit (isolated)'),
  'Khazix.Q.isolated': n('target not isolated', 'target isolated'),
  'Kled.R.charge': n('short charge', 'full charge distance'),
  'Lillia.W.sweet-spot': n('edge of the area', 'centre (sweet spot)'),
  'Lulu.E.target': n('cast on an ally (shield)', 'cast on an enemy (damage)'),
  'Maokai.E.brush': n('sapling outside brush', 'sapling in brush (empowered)'),
  'Mel.W.bolt': n('the first reflected bolt', 'every further reflected bolt'),
  'Mordekaiser.Q.isolated': n('several enemies hit', 'single enemy hit (isolated)'),
  'Mordekaiser.W.stored': n('little damage stored', 'maximum damage stored'),
  'Nidalee.Q.distance': n('thrown at short range', 'thrown at maximum range'),
  'Nidalee.E.missing-health': n('healed target at full health', "grows with the healed target's missing health (Nidalee or an ally), up to 95% missing health"),
  'Nunu.W.size': n('snowball released at once', 'snowball at maximum size'),
  'Olaf.W.missing-health': n('Olaf at full health', "grows with Olaf's OWN missing health, maximum at 70% missing health"),
  'Poppy.R.charge': n('fully charged', 'released at once'),
  'RekSai.E.fury': emp('without full Fury', 'at full Fury (true damage)'),
  'Renekton.Q.fury': emp('without Fury', 'empowered by Fury'),
  'Rumble.Q.heat': emp('below 50 Heat', 'Danger Zone (50+ Heat)'),
  'Rumble.W.heat': emp('below 50 Heat', 'Danger Zone (50+ Heat)'),
  'Rumble.E.heat': emp('below 50 Heat', 'Danger Zone (50+ Heat)'),
  'Sejuani.R.range': n('cast at short range', 'travelled its full range (increased)'),
  'Shen.R.missing-health': n('ally at full health', "grows with the shielded ALLY's missing health, capped at 60% missing health"),
  'Sion.Q.charge': n('released at once', 'fully charged'),
  'Sion.R.distance': n('short charge', 'full charge distance'),
  'Smolder.R.sweet-spot': n('outside the sweet spot', 'sweet spot'),
  'Soraka.R.low-health': n('ally above 40% health', 'ally below 40% of maximum health (+50%)'),
  'Sylas.W.missing-health': n('Sylas at full health', "grows with Sylas' OWN missing health, capped at 60% missing health"),
  'Talon.Q.range': n('cast from range (dash)', 'cast in melee range (critical strike)'),
  'Tristana.E.stacks': [{ stacks: 0, note: 'detonated without extra stacks' }, { stacks: 4, note: '+25% per stack, up to 4 stacks' }],
  'Tristana.E.stacks-crit': [{ stacks: 0, note: 'detonated without extra stacks' }, { stacks: 4, note: '+25% per stack, up to 4 stacks' }],
  'TwistedFate.W.card': n('Blue Card', 'Red Card', 'Gold Card'),
  'Varus.Q.charge': n('released at once', 'fully charged'),
  'Vi.Q.charge': n('released at once', 'fully charged'),
  'Vladimir.Q.empowered': emp('normal Transfusion', 'empowered Transfusion'),
  'Vladimir.Q.empowered-heal': emp('normal Transfusion', 'empowered Transfusion'),
  'Vladimir.E.charge': n('released at once', 'fully charged'),
  'Xerath.W.sweet-spot': n('outer area', 'centre'),
  'Yuumi.Q.empowered': emp('short flight', 'empowered (flew long enough)'),
  'Zaahen.E.edge': n('inner area', 'edge'),
  'Ziggs.R.zone': n('epicenter', 'outer blast zone'),
  'Zoe.Q.distance': n('short travel', 'maximum travel distance'),
};
