// attackModifier (ADDITIVE, release-fixlist D6): abilities whose damage parts are delivered by the champion's own next basic attack(s).
//   AbilityKit.attackModifier = { attacks: N }  — the ability's parts are the total delivered by the next N basic attacks; the engine
//   limits its hits to attacks the champion actually lands and adds no attacks.
//
// How the list was made (QA second pass, round 2): every ability with a damage part was screened by (a) the bin spell tag
// `PositiveEffect_EmpowerAttack`, (b) "next (N) Attack(s)" / "Attacks deal ..." wording in the tooltip, (c) "next basic attack" /
// "empowers ... next" wording in the cached wiki template — 95 candidates — and then read one by one. N is the number of attacks the
// kit's part already assumes (see the ability's own notes); the evidence column quotes the tooltip or wiki.
// NOT in the list on purpose (documented in REVIEW.md): on-hit effects that live in `passive` (already tied to attacks), abilities that
// only partly ride on an attack (Viktor Q, Jayce W, Udyr R, Alistar E, Ornn W, Zac Q, Nidalee Q, Evelynn Q, Nilah Q), buffs on an
// ALLY's attacks (Nami E, Sona Q) and abilities that are their own strike although the bin tags them as attack resets (Talon Q,
// Hecarim Q, Locke Q / E, Volibear W).
export const ATTACK_MODIFIERS: Record<string, [attacks: number, evidence: string]> = {
  'Ashe.Q': [6, 'tooltip: "her Attacks deal {empowereddamage} damage instead for {buffduration} seconds" — the part is the bonus on six attacks'],
  'Blitzcrank.E': [1, 'tooltip: "causing their next Attack to Knock Up ... and deal {totaldamage}"; bin tag EmpowerAttack'],
  'Briar.W': [1, 'wiki Snack Attack: recast empowers her next attack (bite); bin tag EmpowerAttack'],
  'Camille.Q': [2, 'wiki Precision Protocol: "empowers her next basic attack", recast "mimics the first cast" — two empowered attacks'],
  'Camille.R': [4, 'tooltip: "Her Attacks against the trapped enemy deal an additional ... current Health magic damage" — 3 / 4 / 5 attacks by rank in the part'],
  'Chogath.E': [3, 'tooltip: "Cho\'Gath\'s next 3 Attacks launch spikes"'],
  'Darius.W': [1, 'tooltip: "Darius\' next Attack deals {empoweredattackdamage}"; bin tag EmpowerAttack'],
  'DrMundo.E': [1, 'tooltip: "causing his next Attack to deal an additional {additionaldamage}"; bin tag EmpowerAttack'],
  'Ekko.E': [1, 'tooltip: "empowers his next Attack to ... deal an additional {totaldamage}"'],
  'Fiora.E': [2, 'tooltip: "Attack Speed for her next two Attacks"; wiki: the second attack critically strikes — the part is the bonus of that second attack'],
  'Fizz.W': [4, 'tooltip: "Fizz\'s next Attack deals an additional {activedamage}"; wiki: attacks deal bonus damage on-hit for the next 5 s — empowered attack + three on-hit procs in the parts'],
  'Garen.Q': [1, 'tooltip: "His next Attack Silences ... and does {totaldamage}"; bin tag EmpowerAttack'],
  'Gragas.W': [1, 'tooltip: "empowering his next Attack to deal an additional {totaldamage} plus {maxhppercentdamage}% max Health"; bin tag EmpowerAttack'],
  'Gwen.E': [4, 'tooltip: "empowers her Attacks for {buffduration} seconds"; bin tag EmpowerAttack — four attacks in the part'],
  'Hecarim.E': [1, 'tooltip: "His next Attack Knocks Back and deals between {mindamage} and {maxdamage}"'],
  'Illaoi.W': [1, 'tooltip: "Illaoi\'s next Attack causes her to leap at the target, dealing an additional ..."; bin tag EmpowerAttack'],
  'Jax.W': [1, 'tooltip: "causing his next Attack or Leap Strike to deal an additional {totaldamage}"; bin tag EmpowerAttack'],
  'Kassadin.W': [1, 'wiki Nether Blade active: next basic attack deals bonus magic damage; bin tag EmpowerAttack (the passive on-hit is the champion passive)'],
  'Kayle.E': [1, 'tooltip: "Kayle\'s next attack becomes ranged and deals an additional ... missing Health magic damage"'],
  'Kindred.E': [3, 'tooltip: "Kindred\'s third Attack against the target ... directs Wolf to pounce" — the part needs three attacks'],
  'Kled.W': [4, 'wiki Violent Tendencies: "150% bonus attack speed for 4 seconds, or until he has completed 4 attacks. The fourth attack is empowered"'],
  'Leona.Q': [1, 'tooltip: "Leona\'s next Attack Stuns ... and deals an additional {totaldamagetooltip}"; bin tag EmpowerAttack'],
  'Malphite.W': [3, 'tooltip: "Malphite\'s next Attack deals an additional {totalbonusdamage} ... and creates an aftershock ... On-Hit" — three aftershock attacks in the parts'],
  'MasterYi.E': [6, 'tooltip: "Master Yi\'s Attacks deal an additional {totaldamage} true damage for {duration} seconds" (5 s) — six attacks in the part'],
  'MonkeyKing.Q': [1, 'tooltip: "Wukong and his Clone\'s next Attack ... deals an additional {bonusdamagett}"; bin tag EmpowerAttack'],
  'Nasus.Q': [1, 'tooltip: "Nasus\' next Attack deals {totaldamage}"; bin tag EmpowerAttack'],
  'Nautilus.W': [3, 'tooltip: "While the Shield persists, Nautilus\' Attacks deal an additional {dotdamagecalc} magic damage over 2 seconds" — three attacks in the part (the shield part is not an attack)'],
  'RekSai.Q': [3, 'tooltip: "Rek\'Sai\'s next 3 Attacks ... deal an additional {totaldamagetooltip}"; bin tag EmpowerAttack'],
  'Rell.E': [1, 'tooltip: "Rell\'s next Attack or Shattering Strike explodes in an area"'],
  'Renekton.W': [1, 'tooltip: "Renekton\'s next Attack strikes twice"; bin tag EmpowerAttack'],
  'Rengar.Q': [1, 'wiki Savagery: "His first attack on-hit is empowered to stab the target ... dealing additional physical damage"'],
  'Sett.Q': [2, 'tooltip: "Sett\'s next two Attacks deal an additional {basedamage} plus {maxhealthdamagecalc} max Health"'],
  'Shaco.Q': [1, 'tooltip: "Shaco\'s next Attack while Invisible deals an additional {totaldamage}"'],
  'Shen.Q': [3, 'tooltip: "Shen\'s next {numenhancedattacks} Attacks deal an additional ..." (3)'],
  'Shyvana.Q': [1, 'tooltip: "Shyvana\'s next Attack strikes the target and the surrounding area"; bin tag EmpowerAttack (one attack that strikes twice)'],
  'Skarner.Q': [3, 'tooltip: "empowering his next 3 Attacks"; bin tag EmpowerAttack'],
  'Trundle.Q': [1, 'tooltip: "Trundle\'s next Attack deals {totaldamage}"; bin tag EmpowerAttack'],
  'TwistedFate.W': [1, 'tooltip: "lock in one of three cards and enhance his next Attack"; bin tag EmpowerAttack'],
  'Udyr.Q': [2, 'tooltip: "Udyr\'s next two Attacks in this stance deal a bonus ..."'],
  'Vayne.Q': [1, 'tooltip: "deals an additional {adratiobonus} physical damage on her next Attack"; bin tag EmpowerAttack'],
  'Vi.E': [1, 'tooltip: "Vi\'s next Attack deals {totaldamagetooltip}" (one attack per charge)'],
  'Volibear.Q': [1, 'tooltip: "Volibear\'s next Attack deals {calculateddamage} physical damage and Stuns"'],
  'XinZhao.Q': [3, 'tooltip: "Xin Zhao\'s next 3 Attacks deal an additional {bonusdamage}"'],
  'Yorick.Q': [1, 'tooltip: "Yorick\'s next Attack deals an additional {bonusdamage}"'],
  'Zaahen.Q': [2, 'wiki The Darkin Glaive: "empowers his next basic attack" (two strikes), recast "empowers his next basic attack" again — two empowered attacks'],
  'Zeri.E': [6, 'tooltip: "her shots of Burst Fire ... an additional {bonusdamagetotal} magic damage On-Hit" for 5 s — six Burst Fires in the part'],
};
