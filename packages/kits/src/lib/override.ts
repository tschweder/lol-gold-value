// Override format. One file per champion in packages/kits/overrides/<ChampionId>.ts:
//
//   import type { ChampionOverride } from '../src/lib/override.ts';
//   export default { id: 'Karthus', ... } satisfies ChampionOverride;
//
// Numbers are NOT typed into overrides when the bin has them: a part references a named
// calculation or data value (`calc`), and the generator resolves it from the snapshot.
// Literal `base` / `ratios` are allowed only with an evidence comment (wiki section).
import type { AbilityKit, ChampionKit, EffectPart, Ratio, RatioStat } from '../types.ts';

export type Slot = 'Q' | 'W' | 'E' | 'R';

/**
 * Reference to a bin value: "Name" (calculation or data value of the slot's root spell),
 * "Q:Name" / "W:" / "E:" / "R:" / "P:" (root spell of another slot, P = passive spell) or
 * "SpellObjectName:Name" (any SpellObject of the champion, e.g. a transformed form).
 * A [ref, weight] tuple multiplies the term; a list of terms is summed.
 */
export type CalcRef = string | [string, number];

export interface PartSpec {
  kind: 'damage' | 'heal' | 'shield';
  damageType?: 'physical' | 'magic' | 'true';
  calc?: CalcRef | CalcRef[];
  /** multiplies base and every ratio (number of hits, blend weight ...); per rank if an array */
  scale?: number | number[];
  /** the referenced value is a fraction (or, with percentPoints, a percentage) of this stat / health pool, e.g. ratioOf: 'targetMaxHealth' or 'ad' */
  ratioOf?: RatioStat;
  /** divide by a bin value per rank (e.g. an internal cooldown) — reference syntax as `calc` */
  divideBy?: string;
  percentPoints?: boolean;
  /** literal values — need an evidence comment */
  base?: number[];
  ratios?: Ratio[];
  /** for references to a spell ranked by something else: source rank to read for each rank of this slot */
  ranks?: number[];
  /** drop ratio terms on these raw bin keys instead of failing (e.g. 'buffStacks(...)') */
  ignore?: string[];
  perSecond?: boolean;
  duration?: number;
  appliesOnHit?: boolean;
  canCrit?: boolean;
  recipient?: 'enemy' | 'self' | 'ally';
  hitShare?: number;
}

export interface AbilityOverride {
  name?: string;
  /** replace all heuristic parts */
  parts?: PartSpec[];
  /** append to the heuristic parts */
  addParts?: PartSpec[];
  /**
   * Build the parts from the heuristic parts by index: each output part = Σ weight × heuristic part[index]
   * (kind / damage type / flags are taken from the first listed part, then overridden by the given flags);
   * `add` adds literal base / ratios (e.g. { ratios: [{ stat: 'ad', coeff: -1 }] } to remove the basic attack an
   * empowered-attack formula includes). Replaces all heuristic parts. Indices refer to the heuristic draft,
   * which is pinned by overrides/heuristic-lock.json.
   */
  mix?: (Partial<Omit<EffectPart, 'base' | 'ratios'>> & { of: [number, number | number[]][]; add?: { base?: number[]; ratios?: Ratio[] } })[];
  /** drop heuristic parts by index (before addParts) */
  drop?: number[];
  /** patch heuristic parts by index: flags, or `scale` to multiply */
  patch?: Record<number, Partial<Omit<EffectPart, 'base' | 'ratios'>> & { scale?: number | number[] }>;
  cooldown?: number[];
  cooldownStartsOnEnd?: boolean;
  cooldownIgnoresHaste?: boolean;
  cost?: number[];
  costPerSecond?: number[] | string; // literal or bin data value name
  costType?: AbilityKit['costType'];
  isToggle?: boolean;
  charges?: AbilityKit['charges'] | null;
  targeting?: AbilityKit['targeting'];
  maxTargets?: number;
  notes?: string[];
  /** value that is not damage / heal / shield (see AbilityKit.utilityShare); normally set through src/utility.ts */
  utilityShare?: number;
  utilityRationale?: string;
  /** damage delivered by the next N basic attacks (see AbilityKit.attackModifier); normally set through src/attack-modifiers.ts */
  attackModifier?: { attacks: number } | null;
  /** health paid per cast (see AbilityKit.healthCost); literal values need an evidence comment (wiki cost line) */
  healthCost?: AbilityKit['healthCost'] | null;
  /** keep the ability flagged as approximate (reason is added to notes and makes the champion 'partial') */
  approx?: string;
  /** heuristic result was reviewed and is trusted as is: clears heuristic issues */
  trusted?: boolean;
}

export interface ChampionOverride {
  id: string;
  archetype?: ChampionKit['archetype'];
  adaptive?: ChampionKit['adaptive'];
  autoUptime?: number;
  attackType?: ChampionKit['attackType'];
  attackRange?: number;
  passive?: { name?: string; trigger: 'onHit' | 'perSecond' | 'onAbility' | 'none'; parts: PartSpec[]; notes?: string[] } | null;
  abilities?: Partial<Record<Slot, AbilityOverride>>;
  parseQuality?: ChampionKit['parseQuality'];
  notes?: string[];
  /** settle the build style by hand when the sources disagree (needs the reason in `buildStyleWhy`) */
  buildStyle?: ChampionKit['buildStyle'];
  buildStyleWhy?: string;
  /** in-fight energy income per second on top of the bin's base regeneration (kit refunds), with the derivation */
  resourceRefundPerSecond?: number;
  resourceRefundWhy?: string;
}

// ---- tiny helpers so override files stay readable -------------------------------------
type Extra = Omit<PartSpec, 'kind' | 'damageType' | 'calc'>;
export const dmg = (damageType: 'physical' | 'magic' | 'true', calc: PartSpec['calc'], extra: Extra = {}): PartSpec => ({ kind: 'damage', damageType, calc, ...extra });
export const heal = (calc: PartSpec['calc'], extra: Extra = {}): PartSpec => ({ kind: 'heal', calc, recipient: 'self', ...extra });
export const shield = (calc: PartSpec['calc'], extra: Extra = {}): PartSpec => ({ kind: 'shield', calc, recipient: 'self', ...extra });
