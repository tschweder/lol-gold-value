#!/usr/bin/env node
// Second, independent review of hand-built parts (QA second pass, task 2).
//
//   npm run second-review     (inside packages/kits)  -> writes second-review.json, exit 1 if a verdict contradicts the numbers
//
// For every ability below the reviewer recomputed the part(s) from the wiki ability template (packages/kits/wiki-cache, the
// "leveling" lines quoted in `wiki`) and the bin constants, WITHOUT using the arithmetic in the override, and wrote the result in
// `mine` (same notation as the review dump: "damage:magic 225/375/525 + 1.05 ap [share0.8] || ..."). The script then puts three
// numbers side by side at a level-11 stat line (the one scripts/plausibility.ts uses; ultimate rank 2, basic rank 5):
//   firstPass  = the kits file as the first pass left it (first-pass-abilities.json, fixed baseline)
//   mine       = the reviewer's derivation
//   now        = the generated kits file
// and checks that the hand-written verdict is consistent with them:
//   agree        firstPass within 5% of mine
//   assumption   same wiki numbers, different weighting (hit count / landing share); reported, nothing changed
//   fixed        firstPass disagreed with mine (numbers, units, hit counts, targeting or cooldown semantics); `now` is within 5% of mine
//   replaced     an "equivalent part" that was replaced by utilityShare (no number to compare)
// "Amount" = sum over the parts of (base + ratios) x duration (per-second parts) x hits x hitShare x variantWeight (the fight-model amount; calculator fields), on ONE target, damage and heal/shield
// separately. Targeting and cooldown changes are listed in `also` because they do not show in a per-cast amount.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ChampionKit, ChampionKitsFile, EffectPart, Ratio, RatioStat } from '../src/types.ts';
import { describePart } from '../src/lib/heuristics.ts';
import { statLine, partAmount, rankAt } from './plausibility.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(here, '..');
const ROOT = path.resolve(PKG, '..', '..');
const readJson = (p: string): any => JSON.parse(fs.readFileSync(p, 'utf8'));

type Verdict = 'agree' | 'assumption' | 'fixed' | 'replaced';
interface Entry { id: string; wiki: string; how: string; mine: string; verdict: Verdict; note?: string; also?: string }
const E = (id: string, verdict: Verdict, wiki: string, how: string, mine: string, note?: string, also?: string): Entry => ({ id, wiki, how, mine, verdict, ...(note ? { note } : {}), ...(also ? { also } : {}) });

// ------------------------------------------------------------------------------------------------ the derivations
const ENTRIES: Entry[] = [
  // ============ ultimates built by hand in an override (all 60) ============
  E('Aatrox.R', 'agree', 'Bonus Attack Damage 20 to 40% AD, 10 s', 'AD steroid: +20/30/40% AD on about one AD-ratio of attacks and abilities per second (attacks 0.5/s at 65% uptime + Q 4.6 AD x 0.75 per ~8 s + W) for 10 s', 'damage:physical 0.2/0.3/0.4 ad [/s,dur10]', 'equivalent part kept (see REVIEW.md)'),
  E('Ahri.R', 'agree', 'Magic Damage 75 to 175 (+35% AP) per bolt; three casts, up to 3 enemies per cast', 'one bolt per cast on a given enemy, three casts: 3 x (75/125/175 + 0.35 AP); 80% landed', 'damage:magic 225/375/525 + 1.05 ap [share0.8]'),
  E('Akshan.R', 'agree', 'Minimum Physical Damage per Bullet 25 to 45 (+15% AD), x1-x3 by missing health; 5/6/7 bullets', '5/6/7 bullets x 2 (target at half health: +2% per 1% missing) x (25/35/45 + 0.15 AD); 80% landed', 'damage:physical 250/420/630 + 1.5/1.8/2.1 ad [share0.8]', 'the kit splits the same total 70/30 into a part that can crit'),
  E('Alistar.R', 'agree', 'Damage Reduction 55 to 75% for 7 s', 'no damage number: 0.55/0.65/0.75 x 7 s x 8% of max health taken per second', 'shield 0.308/0.364/0.42 maxHealth [self]', 'equivalent shield kept: damage reduction does scale with his health pool (see REVIEW.md)'),
  E('Anivia.R', 'agree', 'Magic Damage per Tick 15 to 30 (+6.25% AP) every 0.5 s; x3 once fully formed (after 1.5 s)', 'per second 30/45/60 + 0.125 AP; a 7 s storm is small for 1.5 s and full for 5.5 s: (1.5 + 5.5 x 3)/7 = 2.57, taken as 2.5', 'damage:magic 75/112.5/150 + 0.3125 ap [/s]'),
  E('Brand.R', 'assumption', 'Magic Damage 100 to 250 (+30% AP) per hit, up to 5 hits; Total Single-Target Damage = 3 hits', 'five bounces between two enemies = 2.5 hits each (3 on a lone target)', 'damage:magic 250/437.5/625 + 0.75 ap', 'first pass: 2 hits per enemy; kept (bounce range is short, enemies spread out)'),
  E('Camille.R', 'fixed', 'Zone Duration 2.5 to 4 s; Bonus Magic Damage 4 to 8% of target\'s current health per attack', 'about 1.2 attacks per second in the zone: 3 / 4 / 5 attacks x 4 / 6 / 8%', 'damage:magic 0.12/0.24/0.4 targetCurrentHealth', 'first pass counted 3 attacks at every rank', 'maxTargets 1 added (one trapped champion)'),
  E('Corki.R', 'agree', 'Physical Damage 100 to 280 (+90% bonus AD); every third missile deals 100% more', '(1 + 1 + 2)/3 = 1.333 x (100/190/280 + 0.9 bonus AD)', 'damage:physical 133.3333/253.3333/373.3333 + 1.2 bonusAd'),
  E('Darius.R', 'agree', 'True Damage 125 to 375 (+75% bonus AD), +20% per Hemorrhage stack up to +100%', 'used as a finisher at about 4 stacks: x1.8', 'damage:true 225/450/675 + 1.35 bonusAd'),
  E('Diana.R', 'agree', 'Magic Damage 200 to 400 (+60% AP), more per extra champion pulled', 'base explosion only', 'damage:magic 200/300/400 + 0.6 ap'),
  E('Draven.R', 'agree', 'Physical Damage 200 to 400 (+110 to 150% bonus AD) per pass, two passes', '1.5 hits (the return pass often misses); 80% landed', 'damage:physical 300/450/600 + 1.65/1.95/2.25 bonusAd [share0.8]'),
  E('Ekko.R', 'agree', 'Magic Damage 200 to 500 (+175% AP); Minimum Heal 100 to 200 (+60% AP), up to x4 by health lost', 'heal at twice the minimum (about a third of his health lost in the last 4 s)', 'damage:magic 200/350/500 + 1.75 ap || heal 200/300/400 + 1.2 ap [self]'),
  E('Fiora.R', 'agree', 'four Vitals (passive: 3% (+4% per 100 bonus AD) of max health true damage each); Heal per Second 80 to 130 (+70% bonus AD) for 5 s', '4 vitals x 3% (+0.04% per bonus AD), 75% hit; heal zone on half of the casts', 'damage:true 0.12(+0.0016/bonusAd) targetMaxHealth [share0.75] || heal 80/105/130 + 0.7 bonusAd [/s,dur5,share0.5,self]', 'overlaps slightly with the per-second vital passive (Duelist\'s Dance shows no new vital on the challenged target)'),
  E('Gangplank.R', 'agree', 'Magic Damage Per Wave 40 to 100 (+10% AP), 12 waves over 8 s', '12 waves, 40% of them on a given champion', 'damage:magic 480/840/1200 + 1.2 ap [share0.4]'),
  E('Gwen.R', 'agree', 'Magic Damage per Needle 30 to 70 (+10% AP) + A Thousand Cuts 1% (+0.6% per 100 AP) of max health; 1 + 3 + 5 needles', '9 needles; 75% landed', 'damage:magic 270/450/630 + 0.9 ap [share0.75] || damage:magic 0.09(+0.00054/ap) targetMaxHealth [share0.75]'),
  E('Heimerdinger.R', 'agree', 'UPGRADE!!! has no numbers of its own; upgraded rockets: bin WUltTotalDamage 503 to 892 (+183% AP)', 'upgraded rocket barrage, half of the maximum landed', 'damage:magic 503/697.5/892 + 1.83 ap [share0.5]'),
  E('Irelia.R', 'agree', 'Magic Damage 125 to 275 (+100% AP); bin ZoneDamage = the same for the blade wall', 'barrage + wall on half of the casts', 'damage:magic 125/200/275 + 1 ap || damage:magic 125/200/275 + 1 ap [share0.5]'),
  E('Ivern.R', 'fixed', 'pet box Daisy: 70 to 130 attack damage (+15% AP), physical, attack speed 0.975-1.2; shockwave (bin) 90/140/190 (+50% AP) every third attack', 'six attacks and two shockwaves in a 10 s fight', 'damage:physical 420/600/780 + 0.9 ap || damage:magic 180/280/380 + 1 ap', 'first pass: four SHOCKWAVES and no attacks (the heuristic part it multiplied was the shockwave, not the attack)', 'maxTargets 1 added (her attacks are single target)'),
  E('Jax.R', 'agree', 'Magic Damage 100 to 250 (+100% AP) active', 'active swing; the third-attack passive is the on-hit passive', 'damage:magic 100/175/250 + 1 ap'),
  E('Jhin.R', 'fixed', 'Minimum Physical Damage per Bullet 64 to 192 (+25% AD), x1-x4 by missing health; fourth shot crits (x2)', '(3 + 2) shots x 2.5 (half health) x (64/128/192 + 0.25 AD); 70% landed', 'damage:physical 800/1600/2400 + 3.125 ad [share0.7]', 'numbers agree; the targeting did not', 'maxTargets 1 added: each shot stops at the first champion (was multiplied by 1.5 targets)'),
  E('Jinx.R', 'agree', 'Maximum Physical Damage 200 to 500 (+120% bonus AD) (+25 to 35% missing health); 10-100% of the flat part by distance', 'flat part at mid distance (55%), missing-health part in full', 'damage:physical 110/192.5/275 + 0.66 bonusAd || damage:physical 0.25/0.3/0.35 targetMissingHealth'),
  E('Karma.R', 'agree', 'Mantra Q: Bonus Magic Damage 40 to 220 (+30% AP); field detonation 40 to 310 (+50% AP)', 'Mantra + Inner Flame; detonation on 60%', 'damage:magic 40/100/160/220 + 0.3 ap || damage:magic 40/130/220/310 + 0.5 ap [share0.6]'),
  E('Kassadin.R', 'fixed', 'Magic Damage 80 to 110 (+50% AP)(+2% max mana); per stack +35 to 55 (+7% AP)(+1% max mana); cost 40 x 2^stacks, 4 stacks, 15 s', 'chain cast on cooldown in a 10 s fight: 3 / 4 / 6 casts -> average stacks 1 / 1.5 / 2.33 and average cost 93.3 / 150 / 313.3', 'damage:magic 115/162.5/238.33 + 0.57/0.605/0.6633 ap + 0.03/0.035/0.0433 maxMana', 'first pass: one stack at every rank and a flat 40 mana per cast', 'cost 40 -> 93.33/150/313.33'),
  E('Katarina.R', 'fixed', 'Magic 25 to 50 (+19% AP) per dagger; Physical Damage Per Dagger 16% (+50% per 100% bonus attack speed) bonus AD; 15 daggers', '15 daggers, 60% channelled; physical part at zero bonus attack speed', 'damage:magic 375/562.5/750 + 2.85 ap [share0.6] || damage:physical 2.4 bonusAd [share0.6]', 'first pass dropped the physical part entirely'),
  E('Kayle.R', 'replaced', 'Magic Damage 200 to 400 (+100% bonus AD)(+70% AP); invulnerability 2.5 s', 'area damage as stated; the invulnerability has no number', 'damage:magic 200/300/400 + 0.7 ap + 1 bonusAd', 'first pass added a shield of 20% of Kayle\'s own max health on an ally (doubled as an area ability); now utilityShare 0.2'),
  E('Kayn.R', 'agree', 'Physical Damage 150 to 350 (+150% bonus AD)', 'base form', 'damage:physical 150/250/350 + 1.5 bonusAd'),
  E('Kennen.R', 'agree', 'Magic Damage Per Bolt 40 to 120 (+25% AP); Total Single-Target Damage x7.5', '7.5 x one bolt; 60% landed', 'damage:magic 300/600/900 + 1.875 ap [share0.6]'),
  E('Khazix.R', 'agree', 'stealth, recast once; Unseen Threat (bin passive) 22-141 by level (+50% bonus AD)', 'two Unseen Threat procs at levels 6 / 11 / 16: 2 x (57/92/127 + 0.5 bonus AD)', 'damage:magic 114/184/254 + 1 bonusAd'),
  E('Kled.R', 'agree', 'Minimum Magic Damage 4 to 8% (+3% per 100 bonus AD) of max health, x3 at full charge; bin MaximumShield 200 to 400 (+300% bonus AD)', 'two thirds of the maximum damage, half of the maximum shield', 'shield 100/150/200 + 1.5 bonusAd [self] || damage:magic 0.08/0.12/0.16(+0.0006/bonusAd) targetMaxHealth'),
  E('Leblanc.R', 'agree', 'Mimic Distortion: Magic Damage 150 to 480 (+90% AP); Mimic Q total 210 to 690 (+120% AP)', 'mimicked Distortion (a mimicked Q with the mark consumed 80% of the time is 182/390/598 + 1.04 AP: within 20%)', 'damage:magic 150/315/480 + 0.9 ap', undefined, 'cooldownIgnoresHaste removed (it came from an internal 5 s ammo flag; the wiki lists a plain 45-25 s cooldown)'),
  E('Lulu.R', 'fixed', 'Bonus Health 275 to 575 (+55% AP) on herself or ONE ally', 'bonus health counted as a heal on one ally', 'heal 275/425/575 + 0.55 ap [ally]', 'numbers agree; the targeting did not', 'targeting aoe -> single (the heal was doubled)'),
  E('MasterYi.R', 'agree', 'Bonus Attack Speed 25 to 65% for 7 s', 'extra attacks per second = 0.25/0.45/0.65 x 0.679 base attack speed, each 100% AD', 'damage:physical 0.17/0.306/0.442 ad [/s,dur7,crit]', 'equivalent part kept'),
  E('Mel.R', 'agree', 'Magic Damage 125 to 275 (+30% AP) + 4 to 10 (+4% AP) per Overwhelm stack', 'five stacks', 'damage:magic 145/235/325 + 0.5 ap', 'five stacks is conservative (every missile of her Q adds one)'),
  E('MonkeyKing.R', 'assumption', 'Total Physical Damage 8 to 16% of max health (+275% AD) per cast, two casts', 'both casts, 70% of the ticks: 2 x (2.75 AD + 8/12/16%) at 0.7', 'damage:physical 5.5 ad + 0.16/0.24/0.32 targetMaxHealth [share0.7]', 'first pass: first cast + half of the second at 80% (1.2 casts instead of 1.4)'),
  E('Olaf.R', 'agree', 'Bonus Attack Damage 10 to 30 (+25% AD)', 'bonus AD x about one AD-ratio of hits per second, kept up for 6 s', 'damage:physical 10/20/30 + 0.25 ad [/s,dur6]', 'equivalent part kept; crowd-control immunity added as utilityShare 0.1'),
  E('Poppy.R', 'agree', 'Physical Damage 100 to 200 (+45% bonus AD) tap; 200 to 400 (+90% bonus AD) charged', 'half tap, half charged', 'damage:physical 150/225/300 + 0.675 bonusAd'),
  E('Renekton.R', 'fixed', 'Magic Damage Per Tick 30 to 120 (+5% bonus AD)(+5% AP) every 0.5 s for 15 s; Bonus Health 300 to 700', 'per second 60/150/240 + 0.1 AP + 0.1 bonus AD for 15 s, 60% uptime on a target; bonus health as a heal', 'damage:magic 60/150/240 + 0.1 ap + 0.1 bonusAd [/s,dur15,share0.6] || heal 300/500/700 [self]', 'first pass carried the per-second number as the 15 s total (15x too small)'),
  E('Rengar.R', 'agree', 'camouflage, true sight, leap; Armor Reduction 15 to 25', 'no damage / heal / shield number of its own', '', 'now utilityShare 0.2'),
  E('Samira.R', 'fixed', 'Physical Damage Per Shot 20 to 60 (+30% AD), 10 shots; static cooldown 5, cost "6 Style"', '10 shots, 70% landed; gated by Style, not by the cooldown', 'damage:physical 200/400/600 + 3 ad [crit,share0.7]', 'the part agrees; the cooldown semantics did not', 'cooldown 5 -> 15 (modelling value): the engine fired three full ultimates per fight'),
  E('Sejuani.R', 'agree', 'Magic Damage 125 to 175 (+40% AP) close; Increased Damage 200 to 400 (+80% AP) at range', 'half close, half at range', 'damage:magic 162.5/225/287.5 + 0.6 ap'),
  E('Sett.R', 'agree', 'Physical Damage 200 to 400 (+120% bonus AD) (+40 to 60% of the primary target\'s bonus health)', '40% of the target\'s max health assumed to be bonus health', 'damage:physical 200/300/400 + 1.2 bonusAd || damage:physical 0.16/0.2/0.24 targetMaxHealth'),
  E('Syndra.R', 'agree', 'Magic Damage per Sphere 80 to 160 (+20% AP); 3 to 7 spheres', 'five spheres', 'damage:magic 400/600/800 + 1 ap'),
  E('TahmKench.R', 'agree', 'Magic Damage 100 to 400 (+15% (+7% per 100 AP) of max health); Shield Strength 650 to 950 (+100% AP)', 'half of the casts on an enemy, half on an ally', 'damage:magic 100/250/400 + 0.15(+0.0007/ap) targetMaxHealth [share0.5] || shield 650/800/950 + 1 ap [share0.5,ally]'),
  E('Taric.R', 'replaced', 'invulnerability 2.5 s for nearby allies; no number', 'no damage / heal / shield number', '', 'first pass: shield of 20% of Taric\'s max health per ally; now utilityShare 0.3'),
  E('Trundle.R', 'fixed', 'Total Magic Damage 20 to 30% (+2% per 100 AP) of max health; heals for the damage dealt', 'heal = post-mitigation damage: 60% of it for a target with about 65 magic resist', 'damage:magic 0.2/0.25/0.3(+0.0002/ap) targetMaxHealth || heal 0.12/0.15/0.18(+0.00012/ap) targetMaxHealth [self]', 'first pass healed for the pre-mitigation amount', 'maxTargets 1 added'),
  E('Tryndamere.R', 'replaced', 'cannot die for 5 s; Fury 50/75/100', 'no damage / heal / shield number', '', 'first pass: shield of 40% of his max health (5 s x 8% per second), which made the ultimate worth more the more health he has; now utilityShare 0.3'),
  E('Twitch.R', 'agree', 'Bonus Attack Damage 30 to 60 for 6 s', 'bonus AD x about one attack per second', 'damage:physical 30/45/60 [/s,dur6,crit]', 'equivalent part kept'),
  E('Udyr.R', 'fixed', 'Magic Damage per Tick 10 to 50 (+17.5% AP) every 0.5 s for 4 s; next two attacks deal 10-40 by level (+35% AP)', 'storm 20-100 + 0.35 AP per second for 4 s at 75%, plus two empowered attacks (bin PulseDamage at levels 1/4/7/10/13/16)', 'damage:magic 20/36/52/68/84/100 + 0.35 ap [/s,dur4,share0.75] || damage:magic 20/30.5882/41.1765/51.7647/62.3529/72.9412 + 0.7 ap [share0.9]', 'first pass had the storm only'),
  E('Varus.R', 'agree', 'Magic Damage 150 to 350 (+100% AP); applies 3 Blight stacks', 'tendril + a 3-stack Blight detonation on 60% of the casts', 'damage:magic 150/250/350 + 1 ap || damage:magic 0.09/0.12/0.135(+0.00045/ap) targetMaxHealth [share0.6]'),
  E('Vayne.R', 'fixed', 'Bonus Attack Damage 35 to 65; Effect Duration 8 to 12 s', 'bonus AD x about one attack per second; 8 s at rank 1, the whole 10 s fight at ranks 2-3', 'damage:physical 28/50/65 [/s,dur10,crit]', 'first pass used 10 s at every rank; equivalent part otherwise kept'),
  E('Viktor.R', 'agree', 'Magic Damage 100 to 250 (+60% AP); per tick 65 to 145 (+35% AP), 6 ticks', 'six ticks, 60% landed', 'damage:magic 100/175/250 + 0.6 ap || damage:magic 390/630/870 + 2.1 ap [dur6.5,share0.6]'),
  E('Warwick.R', 'fixed', 'Total Magic Damage 175 to 525 (+167% bonus AD); heals for 100% of the post-mitigation damage', 'heal = 60% of the pre-mitigation amount', 'damage:magic 175/350/525 + 1.67 bonusAd || heal 105/210/315 + 1.002 bonusAd [self]', 'first pass healed for the pre-mitigation amount', 'maxTargets 1 added'),
  E('Xerath.R', 'agree', 'Magic Damage 170 to 270 (+45% AP) per shot; 4/5/6 shots', 'all shots, 60% landed', 'damage:magic 680/1100/1620 + 1.8/2.25/2.7 ap [share0.6]'),
  E('Yorick.R', 'agree', 'pet box Maiden: 50 to 100 magic damage (+30% bonus AD), attack speed 1.0; mark 2/2.5/3% of max health per Yorick hit', 'six Maiden attacks, five marked hits by Yorick', 'damage:magic 300/450/600 + 1.8 bonusAd || damage:magic 0.1/0.125/0.15 targetMaxHealth'),
  E('Yunara.R', 'fixed', 'Arc of Ruin Base Damage 160 to 480 (bin +120% bonus AD +75% AP); "the upgraded version of Arc of Judgment during Transcendent State", same 10 s cooldown, 80% refund on entering', 'the W slot already counts its casts; the ultimate adds the one cast gained from the refund; 70% landed', 'damage:magic 160/320/480 + 1.2 bonusAd + 0.75 ap [share0.7]', 'first pass added two Arc of Ruin casts on top of the regular W casts'),
  E('Yuumi.R', 'agree', 'Heal per Hit 30 to 70 (+12% AP) x5; Magic Damage per Hit 75 to 175 (+25% AP), later waves reduced (bin TotalSingleTargetDamage = 2 hits)', 'five heals at 80%, two hits worth of damage at 70%', 'damage:magic 150/250/350 + 0.5 ap [share0.7] || heal 150/250/350 + 0.6 ap [share0.8,ally]'),
  E('Zaahen.R', 'fixed', 'Physical Damage 250 to 550 (+200% bonus AD); heals for 33% of the damage dealt to champions', 'heal = 0.33 x post-mitigation (60% of the pre-mitigation amount) = 0.2', 'damage:physical 250/400/550 + 2 bonusAd || heal 50/80/110 + 0.4 bonusAd [self]', 'first pass healed for 33% of the pre-mitigation amount'),
  E('Zac.R', 'agree', 'Magic Damage Per Hit 120 to 260 (+40% AP), 4 bounces, 50% after the first on the same enemy', '1 + 3 x 0.5 = 2.5 hits; 70% landed', 'damage:magic 300/475/650 + 1 ap [share0.7]'),
  E('Zed.R', 'agree', 'Physical Damage 100% AD (+25/40/55% of damage stored)', 'mark = 25/40/55% of a combo of 520 + 220% bonus AD + 300% AD', 'damage:physical 1 ad || damage:physical 130/208/286 + 0.55/0.88/1.21 bonusAd + 0.75/1.2/1.65 ad', 'the assumed combo does not grow with rank (overstated at level 6, about right at 11)'),
  E('Ziggs.R', 'agree', 'Epicenter Magic Damage 300 to 700 (+100% AP); 65% outside the epicenter', 'half epicenter, half outside: x0.825', 'damage:magic 247.5/412.5/577.5 + 0.825 ap'),
  // ============ other ultimates recomputed while reading the ultimate table ============
  E('Annie.R', 'fixed', 'Initial Magic Damage 150 to 400 (+75% AP); pet box Tibbers: 30 to 70 (+10% AP) per attack (0.625 attack speed, 1.736 for five attacks when enraged), aura 2.5-5 (+1% AP) every 0.25 s', 'burst + aura 10/15/20 + 0.04 AP per second (10 s at 60%) + five Tibbers attacks spread over 1.5 targets (3.5 per enemy)', 'damage:magic 150/275/400 + 0.75 ap || damage:magic 10/15/20 + 0.04 ap [/s,dur10,share0.6] || damage:magic 105/175/245 + 0.35 ap', 'first pass left Tibbers\' attacks out (they are worth more than the aura)'),
  E('Aphelios.R', 'fixed', 'bin MaxDamage 125 to 225 (+20% bonus AD)(+100% AP) around the first champion hit, then an attack on everyone hit', 'explosion + one follow-up attack (100% AD)', 'damage:physical 125/175/225 + 0.2 bonusAd + 1 ap || damage:physical 1 ad [crit]', 'first pass: explosion only', 'targeting single -> aoe'),
  E('Belveth.R', 'assumption', 'True Damage 150 to 250 (+150% AP) (+20% of missing health); needs a Void Coral (takedown)', 'explosion in half of the fights', 'damage:true 150/200/250 + 1.5 ap + 0.2 targetMissingHealth [share0.5]', 'first pass counted it in every fight (41% of her offense); changed to 0.5 as a judgment call'),
  E('Urgot.R', 'fixed', 'Physical Damage 100 to 350 (+50% bonus AD); executes below 25% health', 'impact + the execute as the health left (12.5% of max on average) on half of the casts', 'damage:physical 100/225/350 + 0.5 bonusAd || damage:true 0.125 targetMaxHealth [share0.5]', 'first pass: impact only (9% of his offense), on 1.5 targets', 'maxTargets 1 added'),
  E('Nilah.R', 'agree', 'Physical Damage per Tick 15 to 35 (+10% bonus AD) x4; burst (bin) 125 to 325 (+100% bonus AD)', 'four ticks + burst', 'damage:physical 60/100/140 + 0.4 bonusAd [dur1] || damage:physical 125/225/325 + 1 bonusAd'),
  E('RekSai.R', 'agree', 'Physical Damage 150 to 350 (+100% bonus AD) (+15 to 25% of max health)', 'as stated', 'damage:physical 150/250/350 + 1 bonusAd + 0.15/0.2/0.25 targetMaxHealth'),
  E('Galio.R', 'agree', 'Magic Damage 150 to 350 (+70% AP) (+100% bonus magic resistance)', 'as stated', 'damage:magic 150/250/350 + 0.7 ap + 1 bonusMr'),
  E('KSante.R', 'agree', 'Physical Damage 80 to 150; Strike 80 to 150 (+5% of his bonus health)', 'as stated', 'damage:physical 80/115/150 || damage:physical 80/115/150 + 0.05 bonusHealth'),
  E('Janna.R', 'assumption', 'bin TotalHeal 300 to 600 (+150% AP) over a 3 s channel', '70% of the channel completed', 'heal 300/450/600 + 1.5 ap [dur3,share0.7,ally]', 'first pass counted the full channel on every ally (55% of her offense); every other channelled ultimate carries a landing share'),
  E('KogMaw.R', 'fixed', 'Minimum Magic Damage 100 to 180 (+75% bonus AD)(+35-45% AP), x1.5 at 60% missing health, x2 below 40%; cost 40 to 400 by stacks (8 s)', 'target at half health: x1.4-1.5; 60% landed; cost averaged over a chain cast on cooldown', 'damage:magic 150.4167/210.4167/270.4167 + 0.525/0.6/0.675 ap + 1.125 bonusAd [share0.6]', 'the part agrees; the flat 40 mana cost did not', 'cost 40 -> 140/180/236'),
  // ============ basic abilities built by hand ============
  E('Aatrox.Q', 'agree', 'First Cast 10 to 70 (+60 to 90% AD); +25% per recast; sweetspot x1.75', '(1 + 1.25 + 1.5) x 1.375 (half sweetspot) = 5.156 x the first cast; 75% landed', 'damage:physical 51.5625/128.9063/206.25/283.5938/360.9375 + 3.0938/3.4805/3.8672/4.2539/4.6406 ad [share0.75]'),
  E('Ahri.W', 'agree', 'Primary 40 to 120 (+40% AP), subsequent 40%: Total Single-Target x1.8', 'x1.8', 'damage:magic 72/108/144/180/216 + 0.72 ap'),
  E('Anivia.E', 'agree', 'Magic Damage 55 to 155 (+55% AP), doubled on Chilled targets', '75% of casts on Chilled targets: x1.75', 'damage:magic 96.25/140/183.75/227.5/271.25 + 0.9625 ap'),
  E('Ashe.Q', 'agree', 'Total Damage Per Flurry 110 to 130% AD', 'bonus over a normal attack 10-30% AD x 6 attacks', 'damage:physical 0.6/0.9/1.2/1.5/1.8 ad [crit]', 'the attack-speed bonus (20-60%) is not valued'),
  E('Darius.Q', 'agree', 'Blade 50 to 170 (+100 to 140% AD); handle 35%', '80% blade: 0.8 + 0.2 x 0.35 = 0.87', 'damage:physical 43.5/69.6/95.7/121.8/147.9 + 0.87/0.957/1.044/1.131/1.218 ad'),
  E('Evelynn.Q', 'fixed', 'Total Magic Damage 25x4+15x3 to 45x4+55x3 (+175% AP)', 'four spikes + three bonus hits on the marked unit; 80% landed', 'damage:magic 145/195/245/295/345 + 1.75 ap [share0.8]', 'numbers agree; the targeting did not', 'maxTargets 1 added (single-target total was multiplied by 1.5)'),
  E('Fiora.E', 'agree', 'second attack: Critical damage 160 to 200%', 'bonus over a normal attack', 'damage:physical 0.6/0.7/0.8/0.9/1 ad'),
  E('Garen.E', 'agree', 'Per Spin 4 to 16 (+40 to 52% AD), 7 spins, +25% to the nearest enemy', '7 x 1.25; 75% landed', 'damage:physical 35/61.25/87.5/113.75/140 + 3.5/3.7625/4.025/4.2875/4.55 ad [crit,share0.75]'),
  E('Garen.Q', 'agree', 'Bonus Physical Damage 30 to 150 (+50% AD)', 'as stated', 'damage:physical 30/60/90/120/150 + 0.5 ad'),
  E('Kaisa.Q', 'fixed', 'Per Missile 40 to 100 (+55% bonus AD)(+20% AP); Total Single-Target x(1 + 0.25 x 5)', 'x2.25 on one target', 'damage:physical 90/123.75/157.5/191.25/225 + 1.2375 bonusAd + 0.45 ap', 'numbers agree; the targeting did not', 'maxTargets 1 added (the six missiles are split between targets; x1.5 exceeded what six missiles can do)'),
  E('Kalista.E', 'agree', 'First spear 5 to 45 (+70% AD)(+65% AP); per additional spear 7 to 35 (+20 to 50% AD)(+50% AP)', 'five spears; 80%', 'damage:physical 33/71/109/147/185 + 1.5/1.8/2.1/2.4/2.7 ad + 2.65 ap [share0.8]'),
  E('MasterYi.Q', 'agree', 'Primary 20 to 100 (+60% AD); Maximum Single-Target x(1 + 0.25 x 3)', 'x1.75', 'damage:physical 35/70/105/140/175 + 1.05 ad [crit]'),
  E('Nasus.Q', 'agree', 'Bonus Physical Damage 30 to 110 (+100% of stacks)', 'stacks 0/40/90/150/220 by rank', 'damage:physical 30/90/160/240/330', 'stack count is game state (judgment)'),
  E('Riven.Q', 'agree', 'Physical Damage 45 to 165 (+60 to 80% bonus AD) x3', 'three strikes; 85%', 'damage:physical 135/225/315/405/495 + 1.8/1.95/2.1/2.25/2.4 bonusAd [share0.85]'),
  E('Sett.W', 'fixed', 'Damage 80 to 160 (+25% (+25% per 100 bonus AD) of expended Grit); max Grit 50% of max health', 'half Grit expended (25% of max health): 6.25% of max health x (1 + bonus AD / 100); 70% landed; shield at half of the expended Grit', 'damage:true 80/100/120/140/160 + 0.0625(+0.000625/bonusAd) maxHealth [share0.7] || shield 0.125 maxHealth [self]', 'first pass dropped the bonus-AD scaling of the Grit conversion (x2 at 100 bonus AD)'),
  E('Shen.Q', 'fixed', 'per attack 10-40 by level + 2 to 4% (+1.5% per 100 AP) of max health; enhanced 5 to 7% (+2% per 100 AP); three attacks', 'three attacks, half of the casts enhanced', 'damage:magic 30/48/66/84/102 + 0.105/0.12/0.135/0.15/0.165(+0.000525/ap) targetMaxHealth', 'numbers agree; the targeting did not', 'maxTargets 1 added (bonus on his own attacks was multiplied by 1.5 targets: 1355 of his 2115 offense)'),
  E('Sivir.Q', 'agree', 'Physical Damage 60 to 160 (+70% bonus AD)(+60% AP) per pass, two passes', 'both passes; 75%', 'damage:physical 120/170/220/270/320 + 1.4 bonusAd + 1.2 ap [share0.75]', 'the kit splits the same total 60/40 into a part that can crit'),
  E('Talon.Q', 'agree', 'Physical Damage 65 to 145 (+100% bonus AD); x1.5 in melee', 'half of the casts in melee: x1.25', 'damage:physical 81.25/106.25/131.25/156.25/181.25 + 1.25 bonusAd'),
  E('Tristana.E', 'agree', 'Minimum 60 to 160 (+80% bonus AD)(+50% AP); +25% per stack up to x2', '30% minimum, 70% maximum: x1.7', 'damage:physical 102/144.5/187/229.5/272 + 1.36 bonusAd + 0.85 ap', 'the kit splits the same total 60/40 into a part that can crit'),
  E('TwistedFate.W', 'fixed', 'Blue 40 to 120 (+100% AD)(+100% AP); Red 30 to 90 (+100% AD)(+70% AP); Gold 15 to 45 (+100% AD)(+50% AP)', '25% blue, 25% red, 50% gold, bonus over the attack', 'damage:magic 25/37.5/50/62.5/75 + 0.675 ap', 'numbers agree; the targeting did not', 'maxTargets 1 added'),
  E('Vi.E', 'agree', 'Physical Damage 10 to 110 (+110% AD)(+100% AP)', 'bonus over the attack it empowers', 'damage:physical 10/35/60/85/110 + 0.1 ad + 1 ap'),
  E('Volibear.Q', 'agree', 'Bonus Physical Damage 10 to 50 (+160% bonus AD)', 'as stated', 'damage:physical 10/20/30/40/50 + 1.6 bonusAd'),
  E('Xayah.E', 'agree', 'Per Feather 50 to 110 (+40% bonus AD)', 'four feathers; 70%', 'damage:physical 200/260/320/380/440 + 1.6 bonusAd [share0.7]', 'the kit splits the same total 50/50 into a part that can crit; the 5% falloff per feather is ignored'),
  E('Yasuo.E', 'agree', 'Magic Damage 70 to 130 (+20% bonus AD)(+60% AP), +25% per stack', 'one stack: x1.25', 'damage:magic 87.5/106.25/125/143.75/162.5 + 0.25 bonusAd + 0.75 ap'),
  E('Twitch.E', 'agree', 'Base 20 to 60; per stack 15 to 35 (+35% bonus AD) and 35% AP magic', 'five stacks', 'damage:physical 95/130/165/200/235 + 1.75 bonusAd || damage:magic 1.75 ap'),
  E('Gwen.Q', 'agree', 'per Snip 10 to 26 (+5% AP); Final Snip 60 to 160 (+35% AP)', 'three snips + the final one', 'damage:magic 90/127/164/201/238 + 0.5 ap'),
  E('Renekton.Q', 'agree', 'Physical Damage 60 to 180 (+100% bonus AD); Enhanced 90 to 270 (+140% bonus AD)', '40% of casts enhanced', 'damage:physical 72/108/144/180/216 + 1.16 bonusAd || heal 12/20/28/36/44 + 0.17 bonusAd [self]', 'heal: Champion Healing 12 to 44 (+17% bonus AD), un-enhanced value'),
  E('Renekton.E', 'agree', 'Physical Damage 40 to 160 (+90% bonus AD) per dash, two dashes', 'both dashes; 85%', 'damage:physical 80/140/200/260/320 + 1.8 bonusAd [share0.85]'),
  E('Lux.W', 'agree', 'Shield Strength 40 to 100 (+40% AP) per pass, two passes', '1.5 passes', 'shield 60/82.5/105/127.5/150 + 0.6 ap [ally]'),
  E('Chogath.E', 'agree', 'Magic Damage 30 to 110 (+30% AP) (+2.5 to 3.9% of max health) x3', 'three attacks', 'damage:magic 90/150/210/270/330 + 0.9 ap + 0.075/0.0855/0.096/0.1065/0.117 targetMaxHealth'),
  E('Taric.Q', 'fixed', 'bin HealingPerStack 25 (+15% AP)(+1% max health), 1-5 stacks by rank, 15 s per stack; one cast spends all stacks', 'a fight starts with the stacks banked: full-stack heal on the time to recharge all stacks', 'heal 25/50/75/100/125 + 0.15/0.3/0.45/0.6/0.75 ap + 0.01/0.02/0.03/0.04/0.05 maxHealth [ally]', 'first pass: one stack per cast on a 15 s cooldown at every rank', 'cooldown 15 -> 15/30/45/60/75'),
  E('Janna.W', 'fixed', 'Magic Damage 55 to 175 (+50% AP) (+30% bonus movement speed)', 'typical bonus move speed 64-77 (boots + W passive): +19-23', 'damage:magic 74/105/136/167/198 + 0.5 ap', 'first pass applied the 30% to TOTAL move speed (+100 damage); generator mapping removed'),
  // ============ round 2 (audit B3): the kit errors the audit named ============
  E('Karthus.Q', 'fixed', 'Magic Damage 40 to 116 (+35% AP); Isolated Enhanced Damage x2', 'half of the landed blasts hit a lone enemy (x2), half do not (x1): x1.5 on ONE target; 70% landed', 'damage:magic 60/88.5/117/145.5/174 + 0.525 ap [share0.7]', 'the part agrees with the first pass; the targeting did not: the single-target blend was multiplied by the targets hit', 'maxTargets 1 added'),
  E('Jinx.Q', 'fixed', 'Pow-Pow: Maximum Attack Speed 30 to 130% at three stacks; Fishbones: 110% AD in an area for 20 mana per attack', 'minigun at full stacks as extra attacks per second: bonus % x 0.625 attack speed ratio x 100% AD, while the toggle is on', 'damage:physical 0.1875/0.3438/0.5/0.6563/0.8125 ad [/s,crit]', 'first pass: no part at all (Q contributed nothing; W carried 37% of her damage)'),
  E('Jinx.W', 'assumption', 'Physical Damage 10 to 210 (+140% AD); cooldown 8/7/6/5/4', 'numbers and cooldown agree with the bin; a narrow skillshot with a long cast: 60% landed', 'damage:physical 10/60/110/160/210 + 1.4 ad [share0.6]', 'first pass counted every cast as a hit; changed to 0.6 as a judgment call'),
  E('MasterYi.E', 'fixed', 'Bonus True Damage 20 to 40 (+35% bonus AD) on attacks for 5 s; cooldown 14', 'six attacks during the 5 s, as the E\'s own part (attackModifier 6)', 'damage:true 120/150/180/210/240 + 2.1 bonusAd', 'first pass: inside the champion passive at 40% uptime, so the E slot showed 0'),
  E('Teemo.R', 'assumption', 'Magic Damage 200 to 450 (+50% AP) over 4 s; 3-5 charges, recharge 35/30/25 s', 'traps are pre-placed at the rate they recharge; 75% of those are stepped on in a fight', 'damage:magic 200/325/450 + 0.5 ap [dur4,share0.75]', 'first pass: the whole stock thrown in every fight (lockout 0.25 s) at 20% landed', 'cooldown 0.25 -> 35/30/25 (= recharge)'),
  E('Urgot.W', 'agree', 'bin DamagePerShot 12 (+20 to 34% AD), 3 shots per second for 4 s', '12 shots; 80%', 'damage:physical 144 + 2.4/2.82/3.24/3.66/4.08 ad [onhit,share0.8]'),
];

// ------------------------------------------------------------------------------------------------ evaluation
function parsePart(text: string): EffectPart {
  let t = text.trim();
  let flags: string[] = [];
  const fm = /\s*\[([^\]]*)\]\s*$/.exec(t);
  if (fm) { flags = fm[1].split(','); t = t.slice(0, fm.index); }
  const sp = t.indexOf(' ');
  const head = sp < 0 ? t : t.slice(0, sp);
  const rest = sp < 0 ? '' : t.slice(sp + 1);
  const [kind, type] = head.split(':');
  const nums = (s: string): number | number[] => { const a = s.split('/').map(Number); if (a.some(Number.isNaN)) throw new Error(`bad number "${s}" in "${text}"`); return a.length === 1 ? a[0] : a; };
  const part: EffectPart = { kind: kind as EffectPart['kind'], base: [0], ratios: [] };
  if (type) part.damageType = type as EffectPart['damageType'];
  for (const bit of rest.split(' + ').map((x) => x.trim()).filter((x) => x && x !== '0')) {
    const m = /^(-?[\d./-]+)(?:\(\+([^)]*)\))? ([A-Za-z]+)$/.exec(bit);
    if (m) {
      const ratio: Ratio = { stat: m[3] as RatioStat, coeff: nums(m[1]) };
      if (m[2]) ratio.coeffScaling = m[2].split(',').map((s) => { const [c, st] = s.split('/'); return { stat: st as RatioStat, coeff: Number(c) }; });
      part.ratios.push(ratio);
    } else { const b = nums(bit); part.base = Array.isArray(b) ? b : [b]; }
  }
  for (const f of flags) {
    if (f === '/s') part.perSecond = true;
    else if (f.startsWith('dur')) part.duration = Number(f.slice(3));
    else if (f.startsWith('share')) part.hitShare = Number(f.slice(5));
    else if (f === 'crit') part.canCrit = true;
    else if (f === 'onhit') part.appliesOnHit = true;
    else if (f === 'self' || f === 'ally') part.recipient = f;
  }
  return part;
}
const parseParts = (s: string): EffectPart[] => s.split('||').map((x) => x.trim()).filter(Boolean).map(parsePart);

const file: ChampionKitsFile = readJson(path.join(ROOT, 'data/generated/champion-kits.json'));
const first: Record<string, { cooldown?: string; targeting?: string; charges?: string; cost?: string; ignoresHaste?: boolean; parts: string[] }> = readJson(path.join(PKG, 'first-pass-abilities.json')).abilities;
const prices = readJson(path.join(ROOT, 'data/model/stat-values.json')).stats;
const scenarios: any[] = readJson(path.join(ROOT, 'data/model/scenarios.json')).scenarios;
const goldByLevel: Record<number, number> = {};
for (const L of [6, 11, 16]) goldByLevel[L] = scenarios.find((x) => x.level === L).baselineGold;
const kits = new Map(file.kits.map((k) => [k.id, k]));
const r = (x: number) => Math.round(x * 10) / 10;

const problems: string[] = [];
const out = ENTRIES.map((e) => {
  const [id, slot] = e.id.split('.');
  const kit = kits.get(id) as ChampionKit | undefined;
  if (!kit) throw new Error(`unknown champion ${id}`);
  const a = kit.abilities[slot as 'Q' | 'W' | 'E' | 'R'];
  const s = statLine(kit, 11, prices, goldByLevel);
  const idx = Math.max(0, rankAt(slot, a.maxRank, 11) - 1);
  const amount = (parts: EffectPart[]) => {
    let dmg = 0, sup = 0;
    for (const p of parts) {
      const v = partAmount(p, idx, s) * (p.perSecond ? (p.duration ?? 7) : 1) * (p.hitShare ?? 1) * (p.variantWeight ?? 1);
      if (p.kind === 'damage') dmg += v; else sup += v;
    }
    return { damage: r(dmg), healShield: r(sup) };
  };
  const fp = first[e.id];
  const firstAmt = amount((fp?.parts ?? []).map(parsePart));
  const mineAmt = amount(parseParts(e.mine));
  const nowAmt = amount(a.parts);
  const near = (x: { damage: number; healShield: number }, y: { damage: number; healShield: number }) => Math.abs(x.damage - y.damage) <= 0.05 * Math.max(x.damage, y.damage, 1) + 0.5 && Math.abs(x.healShield - y.healShield) <= 0.05 * Math.max(x.healShield, y.healShield, 1) + 0.5;
  const now = { cooldown: a.cooldown.join('/'), targeting: a.targeting + (a.maxTargets !== undefined ? ` (max ${a.maxTargets})` : ''), cost: a.cost.join('/'), ...(a.charges ? { charges: `${a.charges.max} @ ${a.charges.recharge.join('/')}` } : {}), ...(a.cooldownIgnoresHaste ? { ignoresHaste: true } : {}), parts: a.parts.map(describePart), ...(a.utilityShare !== undefined ? { utilityShare: a.utilityShare } : {}) };
  const partsChanged = JSON.stringify(fp?.parts ?? []) !== JSON.stringify(now.parts);
  const otherChanged = fp ? ['cooldown', 'targeting', 'cost', 'charges', 'ignoresHaste'].filter((k) => JSON.stringify((fp as any)[k]) !== JSON.stringify((now as any)[k])) : [];
  if (e.verdict === 'agree') {
    if (!near(firstAmt, mineAmt)) problems.push(`${e.id}: verdict "agree" but first pass ${JSON.stringify(firstAmt)} vs mine ${JSON.stringify(mineAmt)}`);
    if (partsChanged && !near(firstAmt, nowAmt)) problems.push(`${e.id}: verdict "agree" but the parts changed (${JSON.stringify(firstAmt)} -> ${JSON.stringify(nowAmt)})`);
  }
  if (e.verdict === 'fixed') {
    if (!near(nowAmt, mineAmt)) problems.push(`${e.id}: verdict "fixed" but now ${JSON.stringify(nowAmt)} vs mine ${JSON.stringify(mineAmt)}`);
    if (near(firstAmt, mineAmt) && !partsChanged && otherChanged.length === 0) problems.push(`${e.id}: verdict "fixed" but nothing differs from the first pass`);
  }
  if (e.verdict === 'assumption' && near(firstAmt, mineAmt) && !partsChanged) problems.push(`${e.id}: verdict "assumption" but the amounts agree`);
  return {
    id: e.id, name: a.name, isUltimate: slot === 'R', verdict: e.verdict,
    wiki: e.wiki, derivation: e.how, mine: e.mine || '(no part)',
    firstPass: fp ? { parts: fp.parts.join(' || ') || '(no part)', cooldown: fp.cooldown, targeting: fp.targeting, cost: fp.cost } : null,
    now: { parts: now.parts.join(' || ') || '(no part)', cooldown: now.cooldown, targeting: now.targeting, cost: now.cost, ...(now.utilityShare !== undefined ? { utilityShare: now.utilityShare } : {}) },
    amountAtLevel11: { firstPass: firstAmt, mine: mineAmt, now: nowAmt },
    changedSinceFirstPass: [...(partsChanged ? ['parts'] : []), ...otherChanged],
    ...(e.note ? { note: e.note } : {}), ...(e.also ? { also: e.also } : {}),
  };
});
const count = (v: Verdict) => out.filter((x) => x.verdict === v).length;
const report = {
  meta: {
    patch: file.meta.patch, kitsGeneratedAt: file.meta.generatedAt,
    method: 'see the header of scripts/second-review.ts',
    statLine: 'level 11, archetype loadout of scripts/plausibility.ts; ultimate rank 2, basic rank 5; target 2500 HP at half health; amounts are per cast on one target, pre-mitigation, hitShare applied',
    counts: { recomputed: out.length, ultimates: out.filter((x) => x.isUltimate).length, basics: out.filter((x) => !x.isUltimate).length, agree: count('agree'), assumption: count('assumption'), fixed: count('fixed'), replaced: count('replaced') },
  },
  entries: out,
};
fs.writeFileSync(path.join(PKG, 'second-review.json'), JSON.stringify(report, null, 1) + '\n');
console.log(`second-review.json: ${out.length} abilities recomputed (${report.meta.counts.ultimates} ultimates) — agree ${count('agree')}, different assumption ${count('assumption')}, disagreement fixed ${count('fixed')}, equivalent part replaced ${count('replaced')}`);
for (const p of problems) console.error('INCONSISTENT ' + p);
if (problems.length) process.exit(1);
