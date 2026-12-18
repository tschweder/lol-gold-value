// Reference-user hints (ItemModel.referenceUsers): who realistically buys an item, where the stat block alone picks
// implausible buyers. The engine's generic passive values are the mean over R(item): the top quartile, by the
// champion-adjusted value of the stat block, of the champions these hints leave eligible (model.md, "Reference users").
//
// With a kit that names a build style (ChampionKit.buildStyle) the champion is matched on `buildStyles`, otherwise on
// `archetypes`. `include` names buyers that are always reference users; `everyone` takes the whole eligible pool
// instead of its top quarter (small pools).
//
// A hint narrows the pool; it never adds value. Keep the list short and reviewable: one preset per item family, and a
// one-line `why`. `cli.ts refs` prints the resulting users for every item - read it as a player after changing one.

import type { ReferenceUsersHint } from './types.ts';

export const HINT = {
  /** Attack damage with health (and the bruiser passives that come with it). */
  fighter: {
    archetypes: ['fighter'], buildStyles: ['bruiser'], adaptive: 'physical',
    why: 'An attack damage and health stat block also ranks marksmen with huge AD ratios high; these items are bought by fighters.',
  },
  /** Bruiser items whose passive is melee-only or much stronger on melee champions (Cleave, Lifeline scaling, melee values). */
  fighterMelee: {
    archetypes: ['fighter'], buildStyles: ['bruiser'], adaptive: 'physical', attackType: 'melee',
    why: 'The passive is melee-only or far stronger on melee champions; the stat block alone also ranks ranged marksmen high.',
  },
  /** Lethality and other attack damage burst items. */
  adAssassin: {
    archetypes: ['assassin', 'fighter'], buildStyles: ['lethality', 'bruiser'], adaptive: 'physical',
    why: 'Lethality items are bought by assassins and attack damage casters; the stat block alone ranks crit marksmen high.',
  },
  /** Burst and penetration ability power items. */
  mage: {
    archetypes: ['mage', 'assassin'], buildStyles: ['mage'], adaptive: 'magic',
    why: 'An ability power stat block also ranks enchanters (their heals scale with it) and AP tanks high; these items are bought by mages and AP assassins.',
  },
  /** The same, for items whose value depends on a mana pool. */
  manaMage: {
    archetypes: ['mage', 'assassin'], buildStyles: ['mage'], adaptive: 'magic', usesMana: true,
    why: 'A mana item: champions without mana do not buy it, and enchanters and AP tanks rank high on the stat block alone.',
  },
  /** Ability power with health: battle mages, AP fighters and AP tanks. */
  apBruiser: {
    archetypes: ['mage', 'fighter', 'tank', 'assassin'], buildStyles: ['ap-bruiser', 'mage'], adaptive: 'magic',
    why: 'Ability power with health is bought by battle mages and AP bruisers, not by enchanters, who rank high on the stat block alone.',
  },
  /** Tank items. */
  tank: {
    archetypes: ['tank', 'fighter'], buildStyles: ['tank', 'bruiser', 'ap-bruiser'],
    why: 'Defensive stat blocks also rank a few mages and enchanters with high haste or health fit; these items are bought by tanks and bruisers.',
  },
  /** Tank items with a melee-only or melee-favoured passive. */
  tankMelee: {
    archetypes: ['tank', 'fighter'], buildStyles: ['tank', 'bruiser', 'ap-bruiser'], attackType: 'melee',
    why: 'Bought by melee tanks and bruisers; the passive is melee-only or much stronger on melee champions.',
  },
  /** Tank items built around a mana pool. */
  manaTank: {
    archetypes: ['tank', 'fighter'], buildStyles: ['tank', 'bruiser', 'ap-bruiser'], usesMana: true,
    why: 'A mana item for tanks: champions without mana do not buy it.',
  },
  /** Items whose passive needs a heal or shield for an ally. */
  enchanter: {
    archetypes: ['enchanter'], buildStyles: ['enchanter'], allyHealOrShield: true, everyone: true,
    why: 'The passive needs a heal or shield for an ally and the item is bought by enchanters; the stat block alone ranks mid-lane mages high.',
  },
  /** Support items without that requirement (aura, engage and utility items). */
  support: {
    tags: ['Support'],
    why: 'A support item: the stat block alone ranks solo-lane tanks and mages high.',
  },
  /** Attack damage items built around a mana pool (Manamune line, Essence Reaver). */
  manaAttacker: {
    adaptive: 'physical', usesMana: true, archetypes: ['marksman', 'fighter', 'assassin', 'mage'], buildStyles: ['crit', 'lethality', 'bruiser', 'onhit', 'mage'],
    why: 'Bought by attack damage champions with a mana pool; the mana in the stat block alone ranks mana-hungry mages and tanks high.',
  },
  /** Anyone with a mana pool. */
  mana: {
    usesMana: true,
    why: 'A mana item: champions without mana do not buy it.',
  },
  /** Ability power for champions who attack (on-hit AP). */
  apAttacker: {
    adaptive: 'magic', archetypes: ['fighter', 'marksman', 'mage', 'assassin'], buildStyles: ['onhit', 'ap-bruiser', 'mage'],
    why: 'Ability power with attack speed: bought by magic damage champions; attack damage marksmen rank high on the attack speed alone.',
  },
} as const satisfies Record<string, ReferenceUsersHint>;
