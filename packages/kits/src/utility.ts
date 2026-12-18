// utilityShare for ultimates whose value is mainly NOT damage, healing or shielding (QA second pass, task 4).
//
// MEANING (for the engine; not implemented by the kits package):
//   utilityShare = the fraction of the champion's total fight contribution attributed to this ability when it is available.
//   Treat it as if the ultimate contributed
//        utilityShare × (rest of the champion's offense) ÷ (1 − utilityShare)
//   of additional output, gated by ultimate availability (the same availability factor that gates its damage parts).
//   "Rest of the champion's offense" = everything the rotation model already counts for the champion, including the ultimate's own
//   damage / heal / shield parts. With availability 1 the utility is then exactly `utilityShare` of the new total.
//
// SCALE (judgment, three steps only — see REVIEW.md "Utility ultimates"):
//   0.30  defining     the ultimate is the reason the champion is picked or decides a fight on its own, and little or none of it is
//                      a damage / heal / shield number (global teleport, removing a champion from the fight, team invulnerability)
//   0.20  significant  hard crowd control on several enemies or on a chosen target, a long-range engage, or protection that prevents a
//                      death; pressed in every fight
//   0.10  minor        a real but secondary utility rider (displacement, immunity, repositioning) on an ultimate whose modelled parts
//                      carry most of its value, or utility that mostly happens outside fights (map teleports)
//
// Every entry is a judgment call by the second reviewer; none is derived from game data. One line of rationale each.
export const UTILITY_ULTIMATES: Record<string, [share: 0.1 | 0.2 | 0.3, rationale: string]> = {
  // ---- 0.30 defining
  TwistedFate: [0.3, 'Destiny: global teleport and map-wide vision — his whole map pressure is this cooldown; no damage part'],
  Mordekaiser: [0.3, 'Realm of Death: takes one champion out of the fight for 7 s and steals 10% of their stats; no damage part'],
  Renata: [0.3, 'Hostile Takeover: Berserk on everyone hit — the enemy team attacks itself for 1.25-1.75 s; no damage part of her own'],
  Taric: [0.3, 'Cosmic Radiance: 2.5 s of invulnerability for every nearby ally (replaces the first pass\'s equivalent shield)'],
  Tryndamere: [0.3, 'Undying Rage: cannot die for 5 s and keeps attacking — the value does not scale with his health (replaces the first pass\'s equivalent shield)'],
  Skarner: [0.3, 'Impale: suppresses up to three champions and drags them for 1.5 s; the damage is a small part of it'],
  // ---- 0.20 significant
  Bard: [0.2, 'Tempered Fate: area stasis for 2.5 s on allies, enemies and objectives; no damage part'],
  Kalista: [0.2, 'Fate\'s Call: saves the Oathsworn ally and throws them back in as a knock-up; no damage part'],
  Rengar: [0.2, 'Thrill of the Hunt: camouflage, true sight of the target and a guaranteed leap with armor shred; no damage part'],
  Singed: [0.2, 'Insanity Potion: 25 s of AP, armor, magic resist, move speed and regeneration; a stat steroid with no part'],
  Sivir: [0.2, 'On The Hunt: team-wide move speed for 8-12 s (engage / disengage); no damage part'],
  Sylas: [0.2, 'Hijack: casts a stolen enemy ultimate — worth about one typical ultimate; no parts of its own'],
  Kayle: [0.2, 'Divine Judgment: 2.5 s of invulnerability for herself or an ally (replaces the first pass\'s equivalent shield); the area damage stays a part'],
  Kindred: [0.2, 'Lamb\'s Respite: nobody inside can die for 4 s; only the closing heal is a part'],
  Zilean: [0.2, 'Chronoshift: revive with 3 s of stasis; the revive heal is a part at 50%'],
  Shen: [0.2, 'Stand United: global teleport to the shielded ally — an extra champion in the fight; the shield is a part'],
  Ashe: [0.2, 'Enchanted Crystal Arrow: global stun of up to 3.5 s; the damage is a part'],
  Malphite: [0.2, 'Unstoppable Force: unstoppable area knock-up engage; the damage is a part'],
  Amumu: [0.2, 'Curse of the Sad Mummy: area stun for 1.5 s; the damage is a part'],
  Sejuani: [0.2, 'Glacial Prison: long-range stun plus an area slow; the damage is a part'],
  Leona: [0.2, 'Solar Flare: long-range area stun / slow; the damage is a part'],
  Nautilus: [0.2, 'Depth Charge: point-and-click knock-up and stun that cannot be dodged; the damage is a part'],
  Rell: [0.2, 'Magnet Storm: pulls and drags every nearby enemy for 2 s; the damage is a part'],
  Rakan: [0.2, 'The Quickness: charms everyone he touches — his engage; the damage is a part'],
  Braum: [0.2, 'Glacial Fissure: long line knock-up and slow field; the damage is a part'],
  Ornn: [0.2, 'Call of the Forge God: two-stage long-range knock-up with Brittle; the damage is a part'],
  Maokai: [0.2, 'Nature\'s Grasp: very wide root wall; the damage is a part'],
  Gragas: [0.2, 'Explosive Cask: displaces the whole enemy team; the damage is a part'],
  Vi: [0.2, 'Cease and Desist: unstoppable point-and-click knock-up on a chosen champion; the damage is a part'],
  Lissandra: [0.2, 'Frozen Tomb: 1.5 s stun on a chosen champion or 2.5 s of self-stasis; the damage is a part'],
  Lillia: [0.2, 'Lilting Lullaby: puts every marked enemy to sleep; the damage is a small part'],
  Nami: [0.2, 'Tidal Wave: very long knock-up wave; the damage is a part'],
  Sona: [0.2, 'Crescendo: area stun for 1.5 s; the damage is a part'],
  Seraphine: [0.2, 'Encore: long-range charm that extends through allies; the damage is a part'],
  Azir: [0.2, 'Emperor\'s Divide: a wall of soldiers that throws enemies back and blocks dashes; the damage is a part'],
  Galio: [0.2, 'Hero\'s Entrance: semi-global arrival with an area knock-up and damage reduction for the ally; the damage is a part'],
  Nocturne: [0.2, 'Paranoia: removes enemy vision and dives a chosen champion from 2500-4000 range; the damage is a part'],
  Pantheon: [0.2, 'Grand Starfall: semi-global arrival (5500 range); the damage is a part'],
  Camille: [0.2, 'The Hextech Ultimatum: locks a chosen champion in a zone they cannot leave and knocks everyone else away; the on-hit bonus is a part'],
  Cassiopeia: [0.2, 'Petrifying Gaze: cone stun for 2 s (slow if not facing); the damage is a part'],
  Gnar: [0.2, 'GNAR!: throws every nearby enemy and stuns them against terrain; the damage is a part'],
  Hecarim: [0.2, 'Onslaught of Shadows: long-range unstoppable charge that fears everyone hit; the damage is a part'],
  KSante: [0.2, 'All Out: kicks a chosen champion through a wall and duels them away from their team; the damage is a part'],
  Kled: [0.2, 'Chaaaaaaaarge!!!: long-range team engage with a move-speed trail; shield and damage are parts'],
  LeeSin: [0.2, 'Dragon\'s Rage: kicks a chosen champion away (or into their team as a knock-up); the damage is a part'],
  Malzahar: [0.2, 'Nether Grasp: point-and-click suppression for 2.5 s; the damage is a part'],
  Milio: [0.2, 'Breath of Life: cleanses crowd control from every nearby ally and gives tenacity; the heal is a part'],
  Morgana: [0.2, 'Soul Shackles: area slow, then a stun on everyone still tethered; the damage is a part'],
  Neeko: [0.2, 'Pop Blossom: area knock-up and stun; the damage is a part'],
  Poppy: [0.2, 'Keeper\'s Verdict: knocks enemies out of the fight (or a quick knock-up); the damage is a part'],
  Sion: [0.2, 'Unstoppable Onslaught: long-range unstoppable charge with a knock-up; the damage is a part'],
  Varus: [0.2, 'Chain of Corruption: 2 s root that spreads to nearby champions; the damage is a part'],
  MonkeyKing: [0.2, 'Cyclone: two area knock-ups; the damage is a part'],
  XinZhao: [0.2, 'Crescent Guard: knocks back everyone but the challenged target and blocks damage from outside the zone; the damage is a part'],
  Yone: [0.2, 'Fate Sealed: long line that pulls and knocks up everyone hit; the damage is a part'],
  Qiyana: [0.2, 'Supreme Display of Talent: shockwave that stuns along every wall and river edge; the damage is a part'],
  // ---- 0.10 minor
  Ryze: [0.1, 'Realm Warp: team teleport over 3000 range — map play rather than fight output; no damage part'],
  Taliyah: [0.1, 'Weaver\'s Wall: map-crossing wall ride and terrain — mostly outside fights; no damage part'],
  Olaf: [0.1, 'Ragnarok: immunity to crowd control for the whole fight; the attack-damage bonus stays an equivalent part'],
  Janna: [0.1, 'Monsoon: knocks every nearby enemy away; the heal is a part'],
  Lulu: [0.1, 'Wild Growth: knock-up and slow aura around the enlarged ally; the bonus health is a part'],
  JarvanIV: [0.1, 'Cataclysm: traps the target (and anyone without a dash) in an arena; the damage is a part'],
  Zac: [0.1, 'Let\'s Bounce!: four knock-backs that scatter a team; the damage is a part'],
  Warwick: [0.1, 'Infinite Duress: 1.5 s suppression from a long leap; damage and heal are parts'],
  TahmKench: [0.1, 'Devour: swallows an ally out of danger or an enemy out of position; shield and damage are parts'],
  Kaisa: [0.1, 'Killer Instinct: repositions her next to a marked target from up to 3000 range; the shield is a part'],
  Thresh: [0.1, 'The Box: walls that slow by 99% — zoning; the damage is a part'],
  Trundle: [0.1, 'Subjugate: steals 40% of the target\'s armor and magic resist; drain damage and heal are parts'],
  Tristana: [0.1, 'Buster Shot: knocks a diver away (self-peel); the damage is a part'],
  Sett: [0.1, 'The Show Stopper: carries a front-liner into their own team; the damage is a part'],
  Ivern: [0.1, 'Daisy!: a front-line pet that knocks up; her attacks are parts'],
  Nilah: [0.1, 'Apotheosis: pulls enemies in and heals / shields nearby allies from the damage dealt; only the damage is a part'],
  Volibear: [0.1, 'Stormbringer: disables towers, grants health and leaps unstoppably; the damage is a part'],
  Zyra: [0.1, 'Stranglethorns: area knock-up and enraged plants; the damage is a part'],
  Xayah: [0.1, 'Featherstorm: 1.5 s of untargetability; the damage is a part'],
  Rammus: [0.1, 'Soaring Slam: leap with an area knock-up and slow; the damage is a part'],
  Alistar: [0.1, 'Unbreakable Will: removes all crowd control from himself; the damage reduction stays an equivalent shield'],
  Ahri: [0.1, 'Spirit Rush: three dashes — her mobility in a fight; the bolts are a part'],
  Diana: [0.1, 'Moonfall: pulls in and slows every nearby enemy; the damage is a part'],
  Fizz: [0.1, 'Chum the Waters: knock-up and a 40-80% slow on the marked champion; the damage is a part'],
  Orianna: [0.1, 'Command: Shockwave: pulls every enemy in range to the ball; the damage is a part'],
  Kennen: [0.1, 'Slicing Maelstrom: applies Mark of the Storm stacks for an area stun; the damage is a part'],
  Ambessa: [0.1, 'Public Execution: blinks to a distant champion and suppresses them; the damage is a part'],
  Aurora: [0.1, 'Between Worlds: a zone enemies cannot easily leave; the damage is a part'],
  AurelionSol: [0.1, 'Falling Star: area stun (knock-up as The Skies Descend); the damage is a part'],
  Irelia: [0.1, 'Vanguard\'s Edge: blade wall that slows by 90% and marks for resets; the damage is a part'],
};
