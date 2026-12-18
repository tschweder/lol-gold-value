#!/usr/bin/env node
// Classifies every passive/active in data/research/sr-items.json into effect
// types a valuation engine has to model. Rule based (regex over the resolved
// tooltip text, effect name and the named constants behind it) plus a small,
// explicit table of manual corrections made after reading every entry.
//
//   node scripts/recon/build-taxonomy.mjs
import path from 'node:path';
import { RESEARCH, readJson, writeJson } from './lib/util.mjs';

const src = readJson(path.join(RESEARCH, 'sr-items.json'));

// q: default quantifiability of the category
//   direct            = converts to gold with the stat table alone
//   needs-assumptions = needs a combat model (uptime, hit rate, target stats, fight length)
//   hard              = no defensible closed form; needs a designer judgement or scenario table
const CATEGORIES = [
  { id: 'stat_flat', group: 'stats', label: 'Flat / unconditional stat grant', q: 'direct', def: 'Passive that simply adds a stat that is not in the stat block (always on).', model: 'Add to the stat total and price with the stat table.' },
  { id: 'stat_conditional', group: 'stats', label: 'Conditional or temporary stat grant', q: 'needs-assumptions', def: 'Stat granted only while a condition holds or for a few seconds after a trigger.', model: 'stat value x uptime assumption.' },
  { id: 'stat_stacking_permanent', group: 'stats', label: 'Permanently stacking stat', q: 'needs-assumptions', def: 'Stat that accumulates over the game (takedowns, time, hits, kills) and persists.', model: 'Value at 0 / expected / max stacks; needs game-time or stack-count input.' },
  { id: 'stat_stacking_combat', group: 'stats', label: 'In-combat ramping stacks', q: 'needs-assumptions', def: 'Stacks that build during a fight and fall off (attack-speed stacks, ramping damage amp...).', model: 'Average stacks over an assumed fight length.' },
  { id: 'stat_conversion', group: 'stats', label: 'Stat conversion / scaling from another stat', q: 'needs-assumptions', def: 'Grants stat A as a ratio of stat B (AP from mana, AD from health, haste from AD...).', model: 'Depends on the champion/build stat B: coefficient x B, priced as stat A. Champion specific.' },
  { id: 'stat_amplifier', group: 'stats', label: 'Stat amplifier (%)', q: 'needs-assumptions', def: 'Multiplies a total or bonus stat by a percentage.', model: 'percent x the build total of that stat; grows with the rest of the build.' },
  { id: 'damage_on_hit', group: 'damage', label: 'On-hit / on-attack damage', q: 'needs-assumptions', def: 'Bonus damage on every (or every Nth) basic attack.', model: 'damage x attacks per second -> DPS -> AD/AS equivalent. Champion attack speed matters.' },
  { id: 'damage_spellblade', group: 'damage', label: 'Spellblade (ability-then-attack proc)', q: 'needs-assumptions', def: 'Sheen family: next attack after an ability deals bonus damage, short cooldown.', model: 'proc damage x procs per second (ability cast frequency, capped by 1.5s cd).' },
  { id: 'damage_energized', group: 'damage', label: 'Energized attack', q: 'needs-assumptions', def: 'Charge built by moving/attacking that empowers one attack.', model: 'proc damage / time to charge 100 stacks.' },
  { id: 'damage_proc', group: 'damage', label: 'Triggered damage proc (cooldown gated)', q: 'needs-assumptions', def: 'Burst of bonus damage when a trigger fires, limited by a cooldown or per-target timer.', model: 'damage / max(cooldown, trigger interval); item-haste aware.' },
  { id: 'damage_burn_dot', group: 'damage', label: 'Burn / damage over time', q: 'needs-assumptions', def: 'Applies a damage-over-time effect on ability or attack damage.', model: 'DoT DPS x uptime; refresh rules matter.' },
  { id: 'damage_aura', group: 'damage', label: 'Damage aura (Immolate style)', q: 'needs-assumptions', def: 'Periodic area damage around the holder while in combat.', model: 'DPS x number of targets x combat uptime.' },
  { id: 'damage_aoe_splash', group: 'damage', label: 'Cleave / splash / extra targets', q: 'needs-assumptions', def: 'Attacks or procs hit additional enemies.', model: 'Extra-target damage; value mostly in wave clear -> highly scenario dependent.' },
  { id: 'damage_percent_health', group: 'damage', label: '%-health damage (target or own)', q: 'needs-assumptions', def: 'Damage expressed as % of target max/current/missing health or of own max health.', model: 'Needs a reference target health (or own health) curve.' },
  { id: 'damage_amp', group: 'damage', label: 'Damage amplification (%)', q: 'needs-assumptions', def: 'Multiplies damage dealt (all, ability, or vs a condition) or makes a target take more damage.', model: 'percent x champion damage output; equivalent to a % of all offensive stats owned.' },
  { id: 'damage_execute_threshold', group: 'damage', label: 'Execute / health-threshold effects', q: 'needs-assumptions', def: 'Effect that depends on the target being below/above a health threshold or on missing health.', model: 'Expected value over a target health distribution.' },
  { id: 'crit_modifier', group: 'damage', label: 'Critical strike modifier', q: 'needs-assumptions', def: 'Changes crit damage, forces crits, lets non-attacks crit, or reduces crit damage taken.', model: 'Needs crit chance of the build / enemy.' },
  { id: 'penetration_shred', group: 'damage', label: 'Penetration / resistance shred', q: 'needs-assumptions', def: 'Reduces target armor/MR or grants temporary penetration/lethality.', model: 'Needs target resist assumption; shred also benefits allies.' },
  { id: 'heal', group: 'sustain', label: 'Heal / health restore', q: 'needs-assumptions', def: 'Restores health to self or allies (burst, over time, regeneration).', model: 'health restored per minute -> health / regen gold equivalent.' },
  { id: 'shield', group: 'sustain', label: 'Shield (incl. Lifeline)', q: 'needs-assumptions', def: 'Grants a damage-absorbing shield to self or allies.', model: 'shield size as effective health x (1 / cooldown share of fights).' },
  { id: 'vamp', group: 'sustain', label: 'Lifesteal-like sustain (omnivamp / physical vamp)', q: 'needs-assumptions', def: 'Temporary or stacking vamp granted by a passive (not the stat block).', model: 'vamp % x damage dealt; price with lifesteal/omnivamp stat values x uptime.' },
  { id: 'heal_shield_amp', group: 'sustain', label: 'Heal & shield amplification', q: 'needs-assumptions', def: 'Increases heals/shields received or given beyond the Heal and Shield Power stat.', model: 'percent x healing/shielding throughput.' },
  { id: 'anti_heal', group: 'utility', label: 'Anti-heal (Grievous Wounds)', q: 'hard', def: 'Applies Wounds, reducing enemy healing.', model: 'Value depends entirely on enemy sustain; price as a flat utility premium or scenario input.' },
  { id: 'anti_shield', group: 'utility', label: 'Anti-shield', q: 'hard', def: 'Reduces shields on or gained by enemies.', model: 'Depends on enemy shields; scenario input.' },
  { id: 'damage_reduction', group: 'defense', label: 'Damage reduction / mitigation', q: 'needs-assumptions', def: 'Reduces, delays or redirects incoming damage (flat or %).', model: 'Convert to effective-health multiplier vs the relevant damage source share.' },
  { id: 'survivability_special', group: 'defense', label: 'Revive / stasis / spell shield', q: 'hard', def: 'Guardian Angel revive, Zhonya-style stasis, Banshee-style spell shield.', model: 'No stat equivalent; use a designer-set premium (cost minus stat value is the market price of the effect).' },
  { id: 'cleanse_tenacity', group: 'defense', label: 'Cleanse / tenacity / slow resist', q: 'hard', def: 'Removes or shortens crowd control (QSS, Mikael\'s, slow resist, temporary tenacity).', model: 'Tenacity/slow resist have stat prices; cleanse is a premium.' },
  { id: 'movement_speed', group: 'utility', label: 'Movement speed / ghosting / dash', q: 'needs-assumptions', def: 'Conditional or active movement speed, ghosting, dashes.', model: 'MS stat price x uptime; dashes are premium.' },
  { id: 'slow_cc', group: 'utility', label: 'Slow / crowd control applied to enemies', q: 'hard', def: 'Slows or otherwise impairs enemies (incl. attack-speed slow).', model: 'No stat equivalent; scenario premium.' },
  { id: 'haste_ultimate', group: 'haste', label: 'Ultimate haste / ultimate cooldown refund', q: 'needs-assumptions', def: 'Haste that only affects the ultimate, or refunds ultimate cooldown.', model: 'CHAMPION SPECIFIC: value = share of champion power in R x cooldown shortening. Headline feature.' },
  { id: 'haste_basic_ability', group: 'haste', label: 'Basic-ability haste / cooldown refund', q: 'needs-assumptions', def: 'Haste or cooldown reduction that only affects Q/W/E.', model: 'Champion specific: share of power in basic abilities.' },
  { id: 'haste_summoner', group: 'haste', label: 'Summoner spell haste', q: 'needs-assumptions', def: 'Haste for summoner spells.', model: 'Fixed premium per haste point (independent of champion kit).' },
  { id: 'haste_conditional', group: 'haste', label: 'Conditional / derived ability haste', q: 'needs-assumptions', def: 'Ability haste granted only for some abilities, temporarily, or derived from another stat.', model: 'Ability haste price x applicability x uptime.' },
  { id: 'attack_speed_buff', group: 'stats', label: 'Temporary attack speed', q: 'needs-assumptions', def: 'Attack speed gained for a duration after a trigger.', model: 'AS price x uptime.' },
  { id: 'range_modifier', group: 'utility', label: 'Attack range modifier', q: 'hard', def: 'Extends attack range (energized attack, on takedown).', model: 'Range has no gold value in the wiki table; premium.' },
  { id: 'mana_resource', group: 'resource', label: 'Mana / resource effects', q: 'needs-assumptions', def: 'Mana restore, max-mana growth, mana refund, cost changes.', model: 'mana restored per minute -> mana regen equivalent. Worthless on manaless champions (champion specific).' },
  { id: 'gold_income', group: 'economy', label: 'Gold generation / income', q: 'needs-assumptions', def: 'Generates gold (support quest, Cull, kill bonuses).', model: 'Direct gold; needs time/kill assumptions.' },
  { id: 'ally_buff_aura', group: 'team', label: 'Ally buff / aura / team utility', q: 'hard', def: 'Benefit is delivered to allies (or debuffs enemies for the team).', model: 'Value scales with number/quality of allies affected; scenario input (0-4 allies).' },
  { id: 'vision_wards', group: 'utility', label: 'Wards / vision / reveal', q: 'hard', def: 'Places wards, reveals wards or enemies.', model: 'No stat equivalent; premium.' },
  { id: 'objective_minion', group: 'utility', label: 'Minion / monster / structure specific', q: 'hard', def: 'Bonus that only applies to minions, monsters, epic monsters or structures.', model: 'Laning/objective value; outside champion-combat efficiency.' },
  { id: 'quest_transform', group: 'meta', label: 'Quest / transformation / upgrade rule', q: 'hard', def: 'Text that describes how the item evolves or is obtained rather than a combat effect.', model: 'Not valued itself; value the end state and discount by time-to-complete.' },
  { id: 'jungle_companion', group: 'meta', label: 'Jungle companion', q: 'hard', def: 'Jungle pet package (smite upgrades, quest, treats).', model: 'Role mandatory; exclude from efficiency comparisons.' },
  { id: 'misc_cosmetic', group: 'meta', label: 'Size / cosmetic / informational', q: 'hard', def: 'No direct combat value (size increase, notes).', model: 'Ignore (0 gold) unless designers want otherwise.' },
];
const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

const TRIGGERS = [
  ['active_cast', /./, (p) => p.kind === 'active'],
  ['on_attack', /on-hit|on-attack|attacks? |attacking|basic attacks?/],
  ['on_ability_damage', /damaging abilit|ability damage|dealing damage with abilities|landing abilities|after using an ability|casting an ability|magic or true damage to champions|with an ability/],
  ['on_ultimate_cast', /casting your ultimate|with your ultimate/],
  ['on_takedown', /takedown|champion that you damaged within|champion kills|killing an enemy|per champion killed/],
  ['on_cc_applied', /immobiliz|slowing or|slowing \(/],
  ['on_heal_shield_ally', /healing or shielding|healed or shielded/],
  ['on_damage_taken', /taking damage|after taking|when struck|when hit|damage taken|taking magic damage|incoming/],
  ['low_health_threshold', /health below|below half health|lethal damage/],
  ['in_combat_ramp', /for each second in combat|after \d+ seconds of champion combat|while in combat/],
  ['out_of_combat', /out of combat|not taken damage|unseen/],
  ['periodic', /every \d+ seconds|per second|every second|periodically/],
];

// [category, test(text, name, passive, item)] - order = priority for "primary".
const has = (re) => (t) => re.test(t);
const RULES = [
  ['jungle_companion', (t, n) => /jungle companions/.test(n)],
  ['quest_transform', (t, n) => /support quest|^upgrade$|shattered time/.test(n) || /transforms into|can be upgraded into|transform it into/.test(t)],
  ['anti_heal', has(/wounds/)],
  ['anti_shield', has(/reduces shields|reduce shields/)],
  ['survivability_special', (t) => /spell shield|enter stasis|upon taking lethal damage/.test(t)],
  ['cleanse_tenacity', has(/remove all crowd control|effectiveness of slows|tenacity/)],
  ['vision_wards', has(/ward|reveal|grants vision/)],
  ['haste_ultimate', has(/ultimate ability haste|ultimate ability's total cooldown/)],
  ['haste_summoner', has(/summoner spell haste/)],
  ['haste_basic_ability', has(/basic ability haste|basic ability cooldowns/)],
  ['haste_conditional', (t) => /ability haste/.test(t) && !/ultimate ability haste|basic ability haste/.test(t)],
  ['damage_spellblade', (t, n) => n === 'spellblade'],
  ['damage_energized', has(/energized/)],
  ['damage_aura', (t) => /damage per second to nearby enem|deal .* magic damage to nearby enemy champions|summon the storm/.test(t)],
  ['damage_burn_dot', (t) => /burn|damage per second for|magic damage over \d+ seconds|dealing .* magic damage per second and reducing/.test(t) && !/to nearby enem/.test(t)],
  ['damage_aoe_splash', has(/to nearby enemies\.$|enemies behind the target|additional enemies|chain lightning|enemies around you|damage around (you|them)|nearby enemies and|damages nearby enemies/)],
  ['damage_on_hit', (t) => /(bonus|additional) (physical|magic|true) damage on-hit|damage on-hit|physical damage on hit|magic damage on-hit|every third attack deals|attacks deal \d+ bonus|attacks deal an additional|your next attack .* deals|next attack against them deals|every fifth attack/.test(t)],
  ['damage_proc', (t, n, p) => /deals? (an additional )?[^.]*?(magic|physical|true) damage/.test(t) && !!p.cooldown && p.kind !== 'active'],
  ['damage_proc', (t, n, p) => p.kind === 'active' && /deal[s]? [^.]*damage|dealing [^.]*damage/.test(t)],
  ['damage_percent_health', (t) => /(max|maximum|current|missing) health[^.]*damage|damage[^.]*% (of )?(max|current|missing)|maxhealth:(total|bonus)[^.]*(physical|magic|true) damage|% of your max health as bonus/.test(t)],
  ['damage_execute_threshold', has(/execut|below \d+% health|missing health|above half health|below half health/)],
  ['crit_modifier', has(/critical(ly)? strike/)],
  ['penetration_shred', has(/reduces the target's armor|reduces their magic resist|reducing their magic resist|armor penetration and magic penetration|\) lethality for/)],
  ['damage_amp', has(/% (bonus|increased) damage|increased damage|% more magic damage|vulnerable|increased ability damage|ability and passive damage by|% increased attack damage based/)],
  ['damage_reduction', has(/reduces? incoming|less damage|of damage taken is dealt|take \d+% of the damage they receive|damage they take is reduced/)],
  ['shield', (t) => /shield/.test(t) && !/spell shield|reduce shields|reduces shields|heal and shield power|healing or shielding (an|another) ally (grants|enhances|blows|chains)|shields on you/.test(t)],
  ['heal_shield_amp', has(/heals and shields on you are increased|increased healing, shielding|healing 30% or shielding/)],
  ['vamp', has(/omnivamp|physical vamp|life steal applies/)],
  ['heal', (t) => /restore[s]? [^.]*health|heal(s|ing)? (for|you|the lowest)|heals you|and heal for|heal \d|then heal|restores [\d.x% a-z:]+ (plus|health)/.test(t) && !/heal and shield power/.test(t.replace(/restore[^.]*health/, ''))],
  ['mana_resource', (t) => /max mana|restores? [^.]*mana|mana per second|as mana|grants [^.]*mana on-hit|cost \d+% more mana|restore \d+ mana/.test(t)],
  ['gold_income', has(/gold/)],
  ['stat_stacking_permanent', (t) => /permanently|glory|every 60 seconds up to|grants \d+% of the damage as max health|grants \d+ max mana/.test(t)],
  ['stat_stacking_combat', (t) => /\(stacks \d+ times\)|stacking up to|for each second in combat|plus .* per champion killed/.test(t)],
  ['stat_amplifier', (t) => /increases your total|increase your bonus armor and magic resist by|gain bonus health equal to \d+% of your item|gain \d+% ability power\.?$/.test(t)],
  ['stat_conversion', (t) => /gain [^.]*(resource\(mana\)|maxhealth:|attackdamage:|movespeed|armor:)[^.]*(ability power|attack damage|health|ability haste|heal and shield power|adaptive)|% of your bonus health as|equal to \d+% bonus mana|per 100% base mana regen|% of your move speed as/.test(t)],
  ['attack_speed_buff', (t) => /attack speed/.test(t) && !/reduce the attack speed/.test(t)],
  ['range_modifier', has(/attack range/)],
  ['movement_speed', has(/move(ment)? speed|ghost|dash in/)],
  ['slow_cc', (t) => !/effectiveness of slows/.test(t) && /slow(s|ing)? (them|enemies|nearby|by)|slows by|and slow nearby|slowing them|slow enemies|reduce the attack speed of nearby/.test(t)],
  ['ally_buff_aura', (t) => /all(y|ies)|nearby enemy champions take|worthy/.test(t) && !/while near an ally champion, damage/.test(t)],
  ['objective_minion', has(/minion|turret|epic monster|monsters\.|structure/)],
  ['stat_conditional', (t) => !/shield/.test(t) && /^gain [^.]* (while|after|for \d)|grants? [^.]*for \d+ seconds|gain [\d.]+ magic resist/.test(t)],
  ['stat_flat', (t) => /^gain \d+/.test(t)],
  ['misc_cosmetic', has(/increased size|^become ghosted/)],
];

// Manual corrections after reading every entry (key = "<itemId>:<effect name>").
// add = extra categories, remove = categories to drop, primary = force primary,
// q = override quantifiability, why = hard-to-quantify reason.
const OVERRIDES = {
  '1101:Jungle Companions': { set: ['jungle_companion', 'damage_burn_dot', 'slow_cc'] },
  '1102:Jungle Companions': { set: ['jungle_companion', 'movement_speed'] },
  '1103:Jungle Companions': { set: ['jungle_companion', 'shield'] },
  '2421:Shattered Time': { set: ['quest_transform'] },
  '3046:Spectral Waltz': { set: ['movement_speed'], q: 'hard', why: 'Ghosting (unit collision removal) has no stat equivalent.' },
  '3084:Goliath': { set: ['misc_cosmetic'] },
  '3084:Colossal Consumption': { set: ['damage_proc', 'damage_percent_health', 'stat_stacking_permanent'], q: 'needs-assumptions' },
  '6676:Death': { set: ['damage_execute_threshold'], q: 'needs-assumptions' },
  '6676:Taxes': { set: ['gold_income'] },
  '3110:Winter\'s Caress': { set: ['slow_cc', 'ally_buff_aura'], q: 'hard', why: 'Enemy attack-speed reduction aura: value depends on enemy auto-attackers in range.' },
  '8020:Unmake': { set: ['damage_amp', 'ally_buff_aura'], q: 'needs-assumptions' },
  '3109:Sacrifice': { set: ['damage_reduction', 'ally_buff_aura', 'heal'], q: 'hard', why: 'Redirects ally damage to the holder; value is on the partner.' },
  '3109:Pledge': { set: ['ally_buff_aura'], q: 'hard', why: 'Enabler for Sacrifice; no value alone.' },
  '3599:Active - Consume': { set: ['ally_buff_aura', 'quest_transform'], q: 'hard', why: 'Kalista kit enabler.' },
  '3600:Active - Consume': { set: ['ally_buff_aura', 'quest_transform'], q: 'hard', why: 'Kalista kit enabler.' },
  '3330:Active - Trinket': { set: ['vision_wards'] },
  '2138:Consume': { set: ['stat_conditional', 'cleanse_tenacity', 'ally_buff_aura', 'movement_speed'], q: 'needs-assumptions' },
  '2139:Consume': { set: ['stat_conditional', 'damage_proc', 'mana_resource', 'objective_minion'], q: 'needs-assumptions' },
  '2140:Consume': { set: ['stat_conditional', 'vamp'], q: 'needs-assumptions' },
  '2003:Consume': { set: ['heal'] },
  '2031:Active': { set: ['heal'] },
  '2055:Consume': { set: ['vision_wards'] },
  '3742:Shipwrecker': { set: ['movement_speed', 'damage_proc'], q: 'needs-assumptions' },
  '3179:Nightstalker': { set: ['damage_proc'], q: 'needs-assumptions' },
  '3179:Blackout': { set: ['vision_wards'] },
  '4628:Hypershot': { set: ['damage_amp', 'vision_wards'], q: 'needs-assumptions' },
  '4628:Focus': { set: ['vision_wards'] },
  '4646:Stormraider': { set: ['damage_proc', 'damage_execute_threshold'], q: 'needs-assumptions' },
  '4646:Squall': { set: ['damage_proc', 'damage_aoe_splash'], q: 'needs-assumptions' },
  '6655:Echo': { set: ['damage_proc', 'damage_aoe_splash'] },
  '6692:Ever Rising Moon': { set: ['damage_proc', 'damage_percent_health', 'shield'] },
  '3153:Mist\'s Edge': { set: ['damage_on_hit', 'damage_percent_health'] },
  '3153:Clawing Shadows': { set: ['slow_cc'], q: 'hard' },
  '6699:Galvanize': { set: ['damage_energized'] },
  '6699:Firmament': { set: ['damage_energized', 'damage_percent_health', 'penetration_shred'] },
  '3095:Energized': { set: ['damage_energized'] },
  '3095:Bolt': { set: ['damage_energized', 'movement_speed'] },
  '3094:Sharpshooter': { set: ['damage_energized', 'range_modifier'] },
  '3087:Electrospark': { set: ['damage_energized', 'damage_aoe_splash', 'objective_minion'] },
  '3087:Electroshock': { set: ['damage_energized'] },
  '3085:Wind\'s Fury': { set: ['damage_aoe_splash'] },
  '3074:Cleave': { set: ['damage_aoe_splash'] },
  '3077:Cleave': { set: ['damage_aoe_splash'] },
  '6631:Cleave': { set: ['damage_aoe_splash'] },
  '6698:Cleave': { set: ['damage_aoe_splash'] },
  '3748:Cleave': { set: ['damage_on_hit', 'damage_aoe_splash', 'damage_percent_health'] },
  '3748:Titanic Crescent': { set: ['damage_proc', 'damage_aoe_splash', 'damage_percent_health'] },
  '3074:Ravenous Crescent': { set: ['damage_proc', 'damage_aoe_splash', 'vamp'] },
  '3077:Crescent': { set: ['damage_proc', 'damage_aoe_splash'] },
  '6698:Heretical Cleave': { set: ['damage_proc', 'damage_aoe_splash'] },
  '6631:Breaking Shockwave': { set: ['damage_proc', 'damage_aoe_splash', 'slow_cc', 'movement_speed'] },
  '6664:Desolate': { set: ['damage_aoe_splash', 'objective_minion'], q: 'hard', why: 'Triggers on killing any enemy: wave-clear value.' },
  '3181:Skipper': { set: ['damage_on_hit', 'damage_percent_health', 'objective_minion'] },
  '3181:Boarding Party': { set: ['objective_minion', 'ally_buff_aura'], q: 'hard', why: 'Buffs siege minions: split-push value only.' },
  '2520:Sabotage': { set: ['objective_minion', 'damage_proc'], q: 'hard', why: 'Bonus true damage only to turrets / epic monsters after a takedown.' },
  '2520:Shaped Charge': { set: ['damage_proc'] },
  '2508:Inflame': { set: ['damage_burn_dot', 'objective_minion'] },
  '6653:Torment': { set: ['damage_burn_dot', 'damage_percent_health'] },
  '6653:Suffering': { set: ['damage_amp', 'stat_stacking_combat'] },
  '3147:Madness': { set: ['damage_amp', 'stat_stacking_combat'] },
  '4633:Void Corruption': { set: ['damage_amp', 'stat_stacking_combat', 'vamp'] },
  '4633:Void Infusion': { set: ['stat_conversion'] },
  '3161:Focused Will': { set: ['damage_amp', 'stat_stacking_combat'] },
  '3036:Giant Slayer': { set: ['damage_amp'], q: 'needs-assumptions' },
  '2523:Magnification': { set: ['damage_amp'], q: 'needs-assumptions' },
  '2523:Arcane Aim': { set: ['range_modifier'] },
  '2501:Tyranny': { set: ['stat_conversion'] },
  '2501:Retribution': { set: ['stat_conditional', 'damage_execute_threshold'], q: 'needs-assumptions' },
  '3168:Now and Forever': { set: ['damage_amp', 'heal_shield_amp', 'damage_execute_threshold'] },
  '3168:Slay': { set: ['vamp', 'stat_stacking_permanent'] },
  '3008:Slay': { set: ['vamp', 'stat_stacking_permanent'] },
  '2517:Famine': { set: ['stat_conversion', 'haste_conditional'] },
  '2517:Feast': { set: ['vamp'] },
  '3156:Lifeline': { set: ['shield', 'vamp'] },
  '2525:Lifeline': { set: ['heal', 'stat_conditional', 'cleanse_tenacity', 'movement_speed'], q: 'needs-assumptions' },
  '3040:Lifeline': { set: ['shield', 'stat_conversion'] },
  '3121:Everlasting': { set: ['shield'] },
  '3072:Ichorshield': { set: ['shield'] },
  '2504:Magebane': { set: ['shield'] },
  '3190:Devotion': { set: ['shield', 'ally_buff_aura'] },
  '3107:Intervention': { set: ['heal', 'ally_buff_aura', 'damage_percent_health'] },
  '3222:Purify': { set: ['cleanse_tenacity', 'heal', 'ally_buff_aura'] },
  '3139:Quicksilver': { set: ['cleanse_tenacity', 'movement_speed'] },
  '3140:Quicksilver': { set: ['cleanse_tenacity'] },
  '2065:Inspiring Speech': { set: ['movement_speed', 'ally_buff_aura'] },
  '3504:Sanctify': { set: ['ally_buff_aura', 'attack_speed_buff', 'damage_on_hit'] },
  '6616:Rapids': { set: ['ally_buff_aura', 'stat_conditional', 'haste_conditional'] },
  '6617:Starlit Grace': { set: ['heal_shield_amp', 'ally_buff_aura'] },
  '6620:Soul Siphon': { set: ['heal', 'ally_buff_aura'] },
  '2530:Consonance': { set: ['heal', 'ally_buff_aura', 'stat_conversion'] },
  '2530:Harmony': { set: ['stat_conversion'] },
  '2526:Harmony': { set: ['stat_conversion'] },
  '6621:First Light': { set: ['stat_conversion'] },
  '2524:Fanfare': { set: ['attack_speed_buff', 'ally_buff_aura', 'movement_speed'] },
  '3870:Dream Maker': { set: ['ally_buff_aura', 'damage_proc', 'damage_reduction'] },
  '3876:Going Sledding': { set: ['heal', 'movement_speed', 'ally_buff_aura'] },
  '3869:Blessing of the Mountain': { set: ['damage_reduction', 'slow_cc'] },
  '3871:Void Explosion': { set: ['damage_proc', 'damage_percent_health'] },
  '3877:Spellblade': { set: ['damage_spellblade', 'damage_amp', 'ally_buff_aura'] },
  '4005:Control': { set: ['haste_conditional'], q: 'needs-assumptions' },
  '4005:Command': { set: ['damage_amp', 'ally_buff_aura'] },
  '3050:Frostfire Tempest': { set: ['damage_aura', 'slow_cc'] },
  '2502:Anguish': { set: ['damage_aura', 'heal'] },
  '3118:Hatefog': { set: ['damage_burn_dot', 'penetration_shred'] },
  '2503:Blackfire': { set: ['stat_amplifier', 'stat_conditional'] },
  '2503:Baleful Blaze': { set: ['damage_burn_dot'] },
  '3071:Carve': { set: ['penetration_shred', 'stat_stacking_combat'] },
  '8010:Vile Decay': { set: ['penetration_shred', 'stat_stacking_combat'] },
  '3302:Juxtaposition': { set: ['penetration_shred', 'stat_stacking_combat', 'stat_conditional'] },
  '3302:Shadow': { set: ['damage_on_hit'] },
  '3124:Seething Strike': { set: ['attack_speed_buff', 'stat_stacking_combat', 'damage_on_hit'] },
  '3032:Practice Makes Lethal': { set: ['stat_stacking_permanent', 'crit_modifier'] },
  '3032:Flurry': { set: ['attack_speed_buff'] },
  '2512:Opening Barrage': { set: ['attack_speed_buff', 'crit_modifier'] },
  '3073:Overdrive': { set: ['attack_speed_buff', 'movement_speed'] },
  '6610:Lightshield Strike': { set: ['crit_modifier', 'heal', 'damage_execute_threshold'] },
  '4645:Cinderbloom': { set: ['crit_modifier', 'damage_amp', 'damage_execute_threshold'] },
  '3143:Resilience': { set: ['damage_reduction', 'crit_modifier'] },
  '3143:Humility': { set: ['slow_cc'] },
  '6694:Bitter Cold': { set: ['slow_cc', 'damage_execute_threshold'] },
  '3116:Rimefrost': { set: ['slow_cc'] },
  '6662:Spellblade': { set: ['damage_spellblade', 'slow_cc'] },
  '2510:Spellblade': { set: ['damage_spellblade', 'heal', 'damage_on_hit'] },
  '3508:Spellblade': { set: ['damage_spellblade', 'mana_resource'] },
  '3100:Spellblade': { set: ['damage_spellblade', 'attack_speed_buff'] },
  '3146:Lightning Bolt': { set: ['damage_proc', 'slow_cc'] },
  '3152:Supersonic': { set: ['movement_speed', 'damage_proc'], q: 'hard', why: 'Dash (mobility) has no stat equivalent.' },
  '3142:Wraith Step': { set: ['movement_speed'] },
  '3142:Haunt': { set: ['movement_speed'] },
  '4401:Steadfast': { set: ['stat_conditional', 'movement_speed'] },
  '6665:Voidborn Resilience': { set: ['stat_amplifier', 'stat_conditional'] },
  '3083:Warmog\'s Heart': { set: ['heal'] },
  '3083:Warmog\'s Vitality': { set: ['stat_amplifier'] },
  '3089:Magical Opus': { set: ['stat_amplifier'] },
  '3053:The Claws that Catch': { set: ['stat_conversion'] },
  '3170:Noxian Fervor': { set: ['stat_conversion'] },
  '3171:Noxian Haste': { set: ['movement_speed'] },
  '3173:Noxian Persistence': { set: ['shield'] },
  '3174:Noxian Endurance': { set: ['shield'] },
  '6333:Ignore Pain': { set: ['damage_reduction'] },
  '6333:Defy': { set: ['heal', 'damage_reduction'] },
  '3137:Life from Death': { set: ['heal', 'ally_buff_aura'] },
  '6696:Flux': { set: ['haste_ultimate'] },
  '6697:Eminence': { set: ['stat_conditional', 'stat_stacking_permanent'] },
  '6675:Transcendence': { set: ['haste_basic_ability'] },
  '2522:Mana Made Real': { set: ['damage_amp', 'heal_shield_amp', 'haste_basic_ability', 'mana_resource'], q: 'needs-assumptions' },
  '3003:Awe': { set: ['stat_conversion'] },
  '3004:Awe': { set: ['stat_conversion'] },
  '3040:Awe': { set: ['stat_conversion'] },
  '3042:Awe': { set: ['stat_conversion'] },
  '3119:Awe': { set: ['stat_conversion'] },
  '3121:Awe': { set: ['stat_conversion'] },
  '3042:Shock': { set: ['damage_on_hit', 'damage_proc', 'stat_conversion'] },
  '3070:Manaflow': { set: ['stat_stacking_permanent', 'mana_resource'] },
  '3003:Manaflow': { set: ['stat_stacking_permanent', 'mana_resource', 'quest_transform'] },
  '3004:Manaflow': { set: ['stat_stacking_permanent', 'mana_resource', 'quest_transform'] },
  '3119:Manaflow': { set: ['stat_stacking_permanent', 'mana_resource', 'quest_transform'] },
  '2526:Manaflow': { set: ['stat_stacking_permanent', 'mana_resource', 'quest_transform'] },
  '6657:Timeless': { set: ['stat_stacking_permanent'] },
  '6657:Eternity': { set: ['mana_resource', 'heal'] },
  '3803:Eternity': { set: ['mana_resource', 'heal'] },
  '3802:Enlighten': { set: ['mana_resource'] },
  '1056:Drain': { set: ['mana_resource', 'heal'] },
  '1054:Enduring Focus': { set: ['heal'] },
  '1083:Reap': { set: ['gold_income', 'heal'] },
  '1082:Glory': { set: ['stat_stacking_permanent'] },
  '3041:Glory': { set: ['stat_stacking_permanent', 'movement_speed'] },
  '3865:Shared Riches': { set: ['gold_income'] },
  '3866:Shared Riches': { set: ['gold_income'] },
  '3075:Thorns': { set: ['damage_proc', 'anti_heal'], q: 'needs-assumptions' },
  '3076:Thorns': { set: ['damage_proc', 'anti_heal'], q: 'needs-assumptions' },
  '3082:Rock Solid': { set: ['damage_reduction'] },
  '3047:Plating': { set: ['damage_reduction'] },
  '3174:Plating': { set: ['damage_reduction'] },
  '6672:Bring It Down': { set: ['damage_on_hit', 'damage_execute_threshold'] },
  '3065:Boundless Vitality': { set: ['heal_shield_amp'] },
  '6695:Shield Reaver': { set: ['anti_shield'] },
  '3044:Rage': { set: ['movement_speed'] },
  '3071:Fervor': { set: ['movement_speed'] },
  '3078:Quicken': { set: ['movement_speed'] },
  '4629:Spelldance': { set: ['movement_speed'] },
  '3144:Bullseye': { set: ['damage_proc'] },
  '3145:Revved': { set: ['damage_proc'] },
  '2420:Time Stop': { set: ['survivability_special'] },
  '3157:Time Stop': { set: ['survivability_special'] },
  '3026:Rebirth': { set: ['survivability_special'] },
};

const HARD_REASONS = {
  anti_heal: 'Worth nothing vs teams without healing, a lot vs sustain comps.',
  anti_shield: 'Only matters vs shield-heavy enemies.',
  survivability_special: 'Binary life-saving effect; no stat equivalent.',
  cleanse_tenacity: 'Cleanse value depends on enemy crowd control.',
  slow_cc: 'Crowd control has no entry in the gold-per-stat table.',
  ally_buff_aura: 'Value accrues to allies; depends on team composition and positioning.',
  vision_wards: 'Vision is strategic, not a combat stat.',
  objective_minion: 'Only affects minions/monsters/structures.',
  quest_transform: 'Describes progression, not an effect.',
  jungle_companion: 'Mandatory role package.',
  misc_cosmetic: 'No combat value.',
  range_modifier: 'Attack range has no gold value in the stat table.',
};

const entries = [];
const usedOverrides = new Set();
for (const item of src.items) {
  item.passives.forEach((p, index) => {
    const name = (p.name || '').toLowerCase();
    const text = [p.header, p.text].filter(Boolean).join(' ').toLowerCase().replace(/\s+/g, ' ');
    let cats = [];
    for (const [cat, test] of RULES) if (!cats.includes(cat) && test(text, name, p, item)) cats.push(cat);
    const key = `${item.id}:${p.name ?? ''}`;
    const ov = OVERRIDES[key];
    let curated = false;
    if (ov?.set) {
      cats = [...ov.set];
      curated = true;
    }
    if (!curated && cats.includes('damage_spellblade')) cats = cats.filter((c) => c !== 'damage_on_hit' && c !== 'damage_proc');
    if (!curated && name === 'helping hand') cats = ['objective_minion', 'damage_on_hit'];
    if (ov) usedOverrides.add(key);
    if (!cats.length) cats = ['misc_cosmetic'];
    const triggers = TRIGGERS.filter(([, re, fn]) => (fn ? fn(p) : re.test(text))).map(([id]) => id);
    if (!triggers.length) triggers.push('always_on');
    // quantifiability: worst of member categories unless overridden
    const rank = { direct: 0, 'needs-assumptions': 1, hard: 2 };
    let q = cats.map((c) => CAT[c].q).sort((a, b) => rank[b] - rank[a])[0];
    // a mostly-quantifiable effect with one hard side effect is still modelable
    if (q === 'hard' && rank[CAT[cats[0]].q] < 2) q = 'needs-assumptions';
    if (ov?.q) q = ov.q;
    const hardWhy = q === 'hard' ? ov?.why ?? cats.map((c) => HARD_REASONS[c]).find(Boolean) ?? null : null;
    const sideHard = cats.filter((c) => CAT[c].q === 'hard' && q !== 'hard');
    entries.push({
      ref: `${item.id}#${index}`,
      itemId: item.id,
      item: item.name,
      itemClass: item.class,
      name: p.name,
      kind: p.kind,
      unique: p.unique,
      cooldown: p.cooldown?.seconds ?? null,
      categories: cats,
      primary: cats[0],
      triggers,
      quantifiability: q,
      ...(hardWhy ? { hardReason: hardWhy } : {}),
      ...(sideHard.length ? { hardSideEffects: sideHard } : {}),
      classifiedBy: curated ? 'manual-review' : 'rules',
      numericValueCount: (p.values || []).length,
      hasLevelScaling: JSON.stringify(p.values || []).includes('"scalesWithLevel":true'),
      hasMeleeRangedSplit: JSON.stringify(p.values || []).includes('"ranged"') || /\(melee\)/.test(p.text || ''),
      championStatDependent: [...new Set((JSON.stringify(p.values || []).match(/"per":"([^"]+)"/g) || []).map((x) => x.slice(7, -1)))],
      text: p.text,
    });
  });
}

const unusedOverrides = Object.keys(OVERRIDES).filter((k) => !usedOverrides.has(k));
if (unusedOverrides.length) console.warn('OVERRIDES not matched:', unusedOverrides);
const byCat = {};
for (const c of CATEGORIES) byCat[c.id] = { ...c, count: 0, primaryCount: 0, items: [], passives: [] };
for (const e of entries)
  e.categories.forEach((c, i) => {
    const b = byCat[c];
    b.count++;
    if (i === 0) b.primaryCount++;
    if (!b.items.includes(e.item)) b.items.push(e.item);
    b.passives.push(`${e.item}: ${e.name ?? '(unnamed)'}`);
  });
for (const b of Object.values(byCat)) b.itemCount = b.items.length;

const byTrigger = {};
for (const e of entries) for (const t of e.triggers) (byTrigger[t] ??= { count: 0, passives: [] }), byTrigger[t].count++, byTrigger[t].passives.push(e.ref);
const countBy = (arr, f) => arr.reduce((acc, x) => ((acc[f(x)] = (acc[f(x)] || 0) + 1), acc), {});

const out = {
  meta: {
    generatedBy: 'scripts/recon/build-taxonomy.mjs',
    generatedAt: new Date().toISOString(),
    source: 'data/research/sr-items.json',
    patch: src.meta.patch,
    method: 'Multi-label. Each passive/active gets 1..n categories; categories[0] is the primary one. Counts per category are membership counts (a passive is counted in every category it belongs to); primaryCount counts it once. Rules are regexes over the resolved tooltip text; 150+ entries were then corrected by hand (classifiedBy = "manual-review").',
    totals: {
      passives: entries.length,
      items: new Set(entries.map((e) => e.itemId)).size,
      categories: CATEGORIES.length,
      categoriesUsed: Object.values(byCat).filter((b) => b.count).length,
      byQuantifiability: countBy(entries, (e) => e.quantifiability),
      byKind: countBy(entries, (e) => e.kind),
      classifiedBy: countBy(entries, (e) => e.classifiedBy),
      withMeleeRangedSplit: entries.filter((e) => e.hasMeleeRangedSplit).length,
      withLevelScaling: entries.filter((e) => e.hasLevelScaling).length,
      scalingWithChampionStats: entries.filter((e) => e.championStatDependent.length).length,
    },
    quantifiabilityLegend: {
      direct: 'convert with the gold-per-stat table alone',
      'needs-assumptions': 'needs a combat model (uptime, hit rate, target stats, fight length, champion stats)',
      hard: 'no defensible closed form; designer premium or scenario table',
    },
  },
  categories: Object.values(byCat).map(({ passives, items, ...c }) => ({ ...c, items, passives })),
  triggers: byTrigger,
  hardToQuantify: entries.filter((e) => e.quantifiability === 'hard').map((e) => ({ ref: e.ref, item: e.item, name: e.name, categories: e.categories, reason: e.hardReason })),
  passives: entries,
};
writeJson(path.join(RESEARCH, 'passive-taxonomy.json'), out);
console.log(JSON.stringify(out.meta.totals, null, 1));
for (const c of out.categories) console.log(String(c.count).padStart(3), String(c.primaryCount).padStart(3), String(c.itemCount).padStart(3), c.id);
