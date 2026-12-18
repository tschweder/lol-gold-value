// Rune data contract — docs/SPEC-runes.md §1. RuneRecord, RuneTree and RunePage are kept exactly as in the contract; the
// fields marked ADDITIVE extend them (reported to the orchestrator).

export type TreeName = 'Precision' | 'Domination' | 'Sorcery' | 'Resolve' | 'Inspiration' | 'Shards';

/** A bin constant (PerkScriptData.mEffectAmount), Summoner's Rift value. */
export interface ConstantValue {
  key: string;
  kind: 'constant';
  value: number;
  /** ADDITIVE: the same constant in other game modes (mEffectAmountGameMode), for reference; the generic data is Summoner's Rift */
  modes?: Record<string, number>;
}
/** One scaling term of a calculation: coefficient x the holder's stat (per champion level when an array of 18). */
export interface CalcRatio { stat: string; coeff: number | number[] }
/** A bin calculation (PerkScriptData.mCalculations) evaluated per champion level, or a level curve the tooltip derives from two constants. */
export interface CalculationValue {
  key: string;
  kind: 'calculation';
  /** flat part per champion level, index 0 = level 1 (18 entries) */
  perLevel: number[];
  ratios: CalcRatio[];
  /** the value is a fraction shown as a percentage (mDisplayAsPercent) */
  percent?: boolean;
  /** ranged champions' value when the bin has a separate one (mRangedMultiplier / IsRangedCastRequirement) */
  ranged?: { perLevel: number[]; ratios: CalcRatio[] };
  /** player language, e.g. "70–240 (based on level) + 10% bonus AD + 5% AP" */
  display: string;
  /**
   * ADDITIVE: where the curve comes from: 'bin' = a GameCalculation of the perk; 'linear' / 'stat-progression' = derived here
   * from two constants (the game applies them in the perk script, which is not in the data) — RESEARCH.md says how it was checked
   */
  source?: 'bin' | 'derived-linear' | 'derived-stat-progression';
  /** ADDITIVE: terms the evaluator could not express (unknown stats), verbatim */
  opaque?: string[];
}
export type RuneValue = ConstantValue | CalculationValue;

export interface EndOfGameStat {
  var: 1 | 2 | 3;
  label: string;
  meaning?: 'damage' | 'healing' | 'shielding' | 'mitigated' | 'gold' | 'time' | 'stacks' | 'other';
  /** ADDITIVE: how to read the number (units, m:s pairs, verification on the match fixtures) */
  note?: string;
}

export interface RuneRecord {
  id: number; key: string; name: string;
  tree: TreeName;
  treeId: number; row: 0 | 1 | 2 | 3;          // 0 = keystone; shards: row 0 offense, 1 flex, 2 defense
  icon: string;                                 // file under apps/web/public/img/rune/
  text: string; rawText: string; textHash: string;
  values: RuneValue[];
  cooldown?: number | number[];
  endOfGameStats?: EndOfGameStat[];
  /** ADDITIVE: shards that sit in more than one shard row list every row here (`row` is the first) */
  shardRows?: number[];
  /** ADDITIVE: the client's short description (perks.json shortDesc), player language */
  shortText?: string;
  /** ADDITIVE: the bin's Perk object path, for traceability */
  binPath?: string;
}

export interface RuneTree { id: number; name: string; icon: string; rows: number[][] }

export interface RunePage { primaryStyle: number; subStyle: number; perks: number[] /* 6: keystone, 3 primary, 2 secondary */; shards: number[] /* 3 */ }

export interface RunesFile {
  meta: {
    patch: string; generatedAt: string; sources: Record<string, string>;
    counts: { runes: number; byTree: Record<string, number>; shards: number; keystones: number; withEndOfGameStats: number };
    /** the rules of a legal page, in words and as data */
    legality: {
      rules: string[];
      primaryRows: 4; secondaryPicks: 2; shardRows: 3;
    };
    conventions: string[];
  };
  trees: RuneTree[];
  /** the three stat-shard rows (offense, flex, defense), rune ids */
  shardRows: number[][];
  runes: RuneRecord[];
}

/**
 * data/generated/rune-pages.json = { [championId]: RunePage } exactly as in the contract (keyed by Data Dragon champion id, e.g.
 * "Aatrox"); the per-page fields below are ADDITIVE provenance.
 */
export type DefaultRunePage = RunePage & {
  source: string;                 // file + recommendationId the page was taken from
  position: string;               // the client's position for it (TOP / JUNGLE / MIDDLE / BOTTOM / UTILITY)
  championKey: number;
  alternatives?: (RunePage & { position: string; recommendationId: string })[];
};
export type RunePagesFile = Record<string, DefaultRunePage>;
