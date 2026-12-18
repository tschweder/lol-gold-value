// Standard loadouts (SPEC §6.1): what a champion of an archetype typically owns at a given gold budget.
// Shares are fractions of scenario.baselineGold, converted to stat amounts at the wiki prices.
// The table is rounded from the gold composition of the matching legendary item pools - see docs/scenarios.md.

import type { StatBag, StatKey } from './stat-keys.ts';
import type { Archetype, BuildStyle, ChampionKit } from './kit-types.ts';
import type { StatValueTable } from './types.ts';

export type LoadoutVariant = 'AD' | 'AP';
export type LoadoutTemplate = Partial<Record<StatKey, number>>;

export const LOADOUT_TEMPLATES: Record<Archetype, Record<LoadoutVariant, LoadoutTemplate>> = {
  marksman: {
    AD: { attackDamage: 0.45, critChancePercent: 0.25, attackSpeedPercent: 0.20, armorPenPercent: 0.05, lifeStealPercent: 0.05 },
    AP: { abilityPower: 0.50, attackSpeedPercent: 0.25, abilityHaste: 0.10, magicPenPercent: 0.05, magicPenFlat: 0.05, health: 0.05 },
  },
  mage: {
    AP: { abilityPower: 0.55, abilityHaste: 0.15, health: 0.10, magicPenFlat: 0.08, magicPenPercent: 0.07, mana: 0.05 },
    AD: { attackDamage: 0.55, abilityHaste: 0.15, lethality: 0.15, health: 0.10, mana: 0.05 },
  },
  assassin: {
    AD: { attackDamage: 0.60, lethality: 0.18, abilityHaste: 0.15, health: 0.07 },
    AP: { abilityPower: 0.60, abilityHaste: 0.13, magicPenFlat: 0.10, magicPenPercent: 0.05, health: 0.12 },
  },
  fighter: {
    AD: { attackDamage: 0.38, health: 0.32, abilityHaste: 0.10, attackSpeedPercent: 0.06, armor: 0.08, magicResist: 0.06 },
    AP: { abilityPower: 0.40, health: 0.32, abilityHaste: 0.14, armor: 0.08, magicResist: 0.06 },
  },
  tank: {
    AD: { health: 0.35, armor: 0.25, magicResist: 0.20, abilityHaste: 0.15, attackDamage: 0.05 },
    AP: { health: 0.35, armor: 0.25, magicResist: 0.20, abilityHaste: 0.15, abilityPower: 0.05 },
  },
  enchanter: {
    AP: { abilityPower: 0.30, healShieldPowerPercent: 0.22, abilityHaste: 0.18, baseManaRegenPercent: 0.15, health: 0.12, mana: 0.03 },
    AD: { attackDamage: 0.30, healShieldPowerPercent: 0.22, abilityHaste: 0.18, baseManaRegenPercent: 0.15, health: 0.12, mana: 0.03 },
  },
};

/** Sum of ability / passive ratio coefficients on AP vs AD, weighted by nothing but presence: decides the template variant. */
export function ratioWeights(kit: ChampionKit): { ap: number; ad: number } {
  let ap = 0, ad = 0;
  const visit = (ratios: { stat: string; coeff: number | number[]; coeffScaling?: { stat: string; coeff: number | number[] }[] }[]) => {
    for (const r of ratios) {
      const c = Array.isArray(r.coeff) ? Math.max(0, ...r.coeff) : r.coeff;
      if (r.stat === 'ap') ap += Math.abs(c);
      else if (r.stat === 'ad' || r.stat === 'bonusAd' || r.stat === 'baseAd') ad += Math.abs(c);
      for (const cs of r.coeffScaling ?? []) {
        // coefficient scaling is "per point of stat": count it as a ratio per 100 points so it compares with plain ratios
        const k = (Array.isArray(cs.coeff) ? Math.max(0, ...cs.coeff) : cs.coeff) * 100;
        if (cs.stat === 'ap') ap += Math.abs(k);
        else if (cs.stat === 'ad' || cs.stat === 'bonusAd') ad += Math.abs(k);
      }
    }
  };
  for (const slot of ['Q', 'W', 'E', 'R'] as const) for (const p of kit.abilities[slot].parts) visit(p.ratios);
  for (const p of kit.passive?.parts ?? []) visit(p.ratios);
  return { ap, ad };
}

/**
 * AP or AD template. Rule: compare the kit's summed AP ratios with its summed AD ratios plus the basic-attack share
 * (autoUptime counts as an AD ratio because every attack is 100% AD). Near-ties fall back to the kit's adaptive type.
 */
export function loadoutVariant(kit: ChampionKit): LoadoutVariant {
  const w = ratioWeights(kit);
  const ad = w.ad + kit.autoUptime * 2;      // a fight's worth of attacks is roughly two 100%-AD ability casts at full uptime
  const ap = w.ap;
  if (ap > ad * 1.15) return 'AP';
  if (ad > ap * 1.15) return 'AD';
  return kit.adaptive === 'magic' ? 'AP' : 'AD';
}

/**
 * Standard-loadout templates by build style (release-fixlist D6). A champion whose kit carries `buildStyle` uses these;
 * without it the archetype table above applies with the AD / AP variant read from the ratios.
 * Shares are of scenario.baselineGold, like the archetype templates they are taken from.
 */
export const BUILD_STYLE_TEMPLATES: Record<BuildStyle, { AD: LoadoutTemplate; AP: LoadoutTemplate }> = {
  // crit: the marksman AD template; melee crit champions (Tryndamere, Yasuo, Yone, Master Yi) buy the same stats
  crit: { AD: LOADOUT_TEMPLATES.marksman.AD, AP: LOADOUT_TEMPLATES.marksman.AD },
  // on-hit: attack speed first. AD: Blade of the Ruined King / Guinsoo's / Terminus / Wit's End pool; AP: Nashor's / Guinsoo's
  onhit: {
    AD: { attackDamage: 0.33, attackSpeedPercent: 0.40, lifeStealPercent: 0.05, health: 0.10, magicResist: 0.07, armorPenPercent: 0.05 },
    AP: LOADOUT_TEMPLATES.marksman.AP,
  },
  lethality: { AD: LOADOUT_TEMPLATES.assassin.AD, AP: LOADOUT_TEMPLATES.assassin.AP },
  bruiser: { AD: LOADOUT_TEMPLATES.fighter.AD, AP: LOADOUT_TEMPLATES.fighter.AD },
  'ap-bruiser': { AD: LOADOUT_TEMPLATES.fighter.AP, AP: LOADOUT_TEMPLATES.fighter.AP },
  mage: { AD: LOADOUT_TEMPLATES.mage.AD, AP: LOADOUT_TEMPLATES.mage.AP },
  tank: { AD: LOADOUT_TEMPLATES.tank.AD, AP: LOADOUT_TEMPLATES.tank.AP },
  enchanter: { AD: LOADOUT_TEMPLATES.enchanter.AD, AP: LOADOUT_TEMPLATES.enchanter.AP },
};

/** Build styles whose damage type is fixed by the style itself; for the others the champion's adaptive type decides. */
const STYLE_VARIANT: Partial<Record<BuildStyle, LoadoutVariant>> = { crit: 'AD', bruiser: 'AD', 'ap-bruiser': 'AP' };

export function templateFor(kit: ChampionKit): { variant: LoadoutVariant; template: LoadoutTemplate; style: BuildStyle | Archetype } {
  if (kit.buildStyle && BUILD_STYLE_TEMPLATES[kit.buildStyle]) {
    // The kit's adaptive type is the damage type the champion builds (the kits validator guarantees magic for every mage
    // and ap-bruiser kit and physical for every crit, lethality and bruiser kit): Akali is an AP mage whatever the
    // count of her ratios says, Kayle and Kai'Sa are AP on-hit when adaptive is magic.
    const variant = STYLE_VARIANT[kit.buildStyle] ?? (kit.adaptive === 'magic' ? 'AP' : 'AD');
    return { variant, template: BUILD_STYLE_TEMPLATES[kit.buildStyle][variant], style: kit.buildStyle };
  }
  const variant = loadoutVariant(kit);
  return { variant, template: LOADOUT_TEMPLATES[kit.archetype][variant], style: kit.archetype };
}

/**
 * Default playstyle (EvalContext.offenseShare): how much of the champion's job is output (damage, or healing and
 * shielding for an enchanter) as opposed to staying alive. Judgment values; the UI exposes them as a slider.
 *
 * The build style says what the champion buys and the class (archetype) what it is played for; they are different
 * things (Ezreal buys an AD caster's stats with some health and is still a marksman). The default is the LARGER of the
 * two shares: if either the class or the build says "this champion is there for its output", its output counts in full.
 */
export const DEFAULT_OFFENSE_SHARE: Record<BuildStyle | Archetype, number> = {
  marksman: 0.85, assassin: 0.85, mage: 0.8, fighter: 0.55, tank: 0.3, enchanter: 0.75,
  crit: 0.85, onhit: 0.8, lethality: 0.85, bruiser: 0.55, 'ap-bruiser': 0.6,
};
export function defaultOffenseShare(kit: ChampionKit): number {
  const byClass = DEFAULT_OFFENSE_SHARE[kit.archetype] ?? 0.6;
  const byStyle = kit.buildStyle ? DEFAULT_OFFENSE_SHARE[kit.buildStyle] : undefined;
  return byStyle === undefined ? byClass : Math.max(byClass, byStyle);
}
/** Where the default comes from, in words (ChampionProfile.offenseShareBasis). */
export function offenseShareBasis(kit: ChampionKit): string {
  const byClass = DEFAULT_OFFENSE_SHARE[kit.archetype] ?? 0.6;
  if (!kit.buildStyle) return `class: ${kit.archetype}`;
  const byStyle = DEFAULT_OFFENSE_SHARE[kit.buildStyle];
  if (byStyle === byClass) return `build style: ${kit.buildStyle}`;
  return byStyle > byClass ? `build style: ${kit.buildStyle} (${byStyle}; class ${kit.archetype} alone would be ${byClass})` : `class: ${kit.archetype} (${byClass}; build style ${kit.buildStyle} alone would be ${byStyle})`;
}

/** Bonus stats bought with `gold` on a template, at the wiki prices. */
export function loadoutBag(template: LoadoutTemplate, gold: number, prices: StatValueTable): StatBag {
  const bag: StatBag = {};
  for (const k in template) {
    const key = k as StatKey;
    const price = prices[key]?.goldPerPoint;
    if (!price) continue;
    bag[key] = (template[key] ?? 0) * gold / price;
  }
  return bag;
}
