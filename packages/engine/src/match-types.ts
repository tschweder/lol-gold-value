// Match analysis (docs/SPEC-match.md §2): the Riot Match-V5 / Timeline fields the engine reads, and what it returns.
// RiotMatch / RiotTimeline are the SUBSET of Riot's DTOs that analyzeMatch uses (docs/research/riot-api.md §2-3).
// Riot omits numeric fields that are 0 ("Any numeric field that isn't returned can be assumed to be 0"), so every
// number here is optional on input and read as 0 when missing.

import type { Step } from './types.ts';
import type { RiotPerks, RunePage } from './rune-types.ts';

// ---------------------------------------------------------------- input: Riot DTO subset

export interface RiotParticipant {
  participantId: number;
  puuid?: string;
  riotIdGameName?: string; riotIdTagline?: string;
  championName: string;            // Data Dragon id, e.g. "MonkeyKing"
  championId: number;              // Data Dragon key
  teamId: number;                  // 100 / 200
  teamPosition?: string;
  champLevel?: number;
  win?: boolean;
  timePlayed?: number;             // s
  kills?: number; deaths?: number; assists?: number;
  goldEarned?: number; goldSpent?: number;
  item0?: number; item1?: number; item2?: number; item3?: number; item4?: number; item5?: number; item6?: number;
  totalDamageDealtToChampions?: number;
  physicalDamageDealtToChampions?: number; magicDamageDealtToChampions?: number; trueDamageDealtToChampions?: number;
  totalDamageTaken?: number;
  physicalDamageTaken?: number; magicDamageTaken?: number; trueDamageTaken?: number;
  damageSelfMitigated?: number;
  totalHeal?: number;
  totalHealsOnTeammates?: number;
  totalDamageShieldedOnTeammates?: number;
  challenges?: { HealFromMapSources?: number; effectiveHealAndShielding?: number; [k: string]: unknown };
  /** ADDITIVE (runes): the rune page and the end-of-game var1..3 values per rune */
  perks?: RiotPerks;
}

export interface RiotMatch {
  metadata: { matchId: string; participants?: string[] };
  info: {
    gameVersion: string;           // "16.16.804.9184": the first two parts are the patch
    gameDuration: number;          // s (after patch 11.20)
    gameCreation?: number; gameStartTimestamp?: number; gameEndTimestamp?: number;
    queueId?: number; mapId?: number; platformId?: string;
    participants: RiotParticipant[];
  };
}

/** championStats of a timeline frame: TOTAL stats (base + level + items + runes + buffs) at that moment. */
export interface RiotChampionStats {
  abilityHaste?: number; abilityPower?: number; armor?: number; armorPen?: number; armorPenPercent?: number;
  attackDamage?: number; attackSpeed?: number /* attacks per second × 100 */; bonusArmorPenPercent?: number;
  bonusMagicPenPercent?: number; ccReduction?: number; cooldownReduction?: number; health?: number; healthMax?: number;
  healthRegen?: number; lifesteal?: number; magicPen?: number; magicPenPercent?: number; magicResist?: number;
  movementSpeed?: number; omnivamp?: number; physicalVamp?: number; power?: number; powerMax?: number;
  powerRegen?: number; spellVamp?: number;
}

/** damageStats of a timeline frame: cumulative since the start of the game. */
export interface RiotDamageStats {
  physicalDamageDone?: number; magicDamageDone?: number; trueDamageDone?: number; totalDamageDone?: number;
  physicalDamageDoneToChampions?: number; magicDamageDoneToChampions?: number; trueDamageDoneToChampions?: number;
  totalDamageDoneToChampions?: number;
  physicalDamageTaken?: number; magicDamageTaken?: number; trueDamageTaken?: number; totalDamageTaken?: number;
}

export interface RiotParticipantFrame {
  participantId?: number;
  level?: number;
  totalGold?: number; currentGold?: number;
  championStats?: RiotChampionStats;
  damageStats?: RiotDamageStats;
}

export interface RiotVictimDamage {
  basic?: boolean; magicDamage?: number; physicalDamage?: number; trueDamage?: number;
  name?: string; participantId?: number; spellName?: string; spellSlot?: number; type?: string;
}

export interface RiotEvent {
  type: string;
  timestamp: number;
  participantId?: number;
  itemId?: number;                 // ITEM_PURCHASED / ITEM_SOLD / ITEM_DESTROYED
  beforeId?: number; afterId?: number; goldGain?: number;   // ITEM_UNDO
  level?: number;                  // LEVEL_UP
  skillSlot?: number; levelUpType?: string;                 // SKILL_LEVEL_UP (1..4 = Q W E R)
  killerId?: number; victimId?: number;                     // CHAMPION_KILL
  victimDamageDealt?: RiotVictimDamage[];
  victimDamageReceived?: RiotVictimDamage[];
}

export interface RiotFrame {
  timestamp: number;
  participantFrames: Record<string, RiotParticipantFrame>;
  events: RiotEvent[];
}

export interface RiotTimeline {
  metadata?: { matchId?: string };
  info: { frameInterval?: number; frames: RiotFrame[]; participants?: { participantId: number; puuid?: string }[] };
}

// ---------------------------------------------------------------- output

export interface DamageByType { physical: number; magic: number; true: number }
export interface Mitigation { armor: number; mr: number; other: number }
export interface OwnedSpan { from: number; to: number }            // ms since game start

export interface MatchItemContribution {
  itemId: number;
  name: string;
  owned: OwnedSpan[];
  ownedMs: number;                 // (additive) total time owned
  cost: number;
  /** Estimate: the item's share of the MEASURED damage to champions while it was owned. */
  damage: DamageByType;
  /** Estimate: damage prevented by the item's armor / magic resist, and by its shields and damage reduction. */
  mitigated: Mitigation;
  /** Estimate: healing on the holder (life steal, omnivamp, heal effects) and on teammates. */
  healing: number;
  /** Estimate: shields on teammates. (The holder's own shields are in `mitigated.other`.) */
  shielding: number;
  /** Measured: item-active damage seen in kill breakdowns (pre-death windows only - a lower bound). */
  measuredActiveDamage?: DamageByType & { entries: number };
  /** The model value of the item in the build it sat in, not weighted by time owned: engine.valueItem for this champion
   *  (with the player's rune page) at the stage matching the gold in items then; averaged over the stages it sat in. */
  goldValue: number;
  /** 'estimate': stats and passives modelled; 'stats-only': no passive model; 'not-modelled': not in the current item data. */
  confidence: 'estimate' | 'stats-only' | 'not-modelled';
  notModelled?: string;
  steps: Step[];
}

export interface MatchMinute {
  minute: number;                  // window index k: frames[k−1] → frames[k]
  from: number; to: number;        // ms
  level: number;                   // at the end of the window
  items: number[];                 // modelled items owned at the end of the window
  actual: Record<string, number>;  // the player's championStats at the end of the window (as Riot reports them)
  model: Record<string, number>;   // the engine's stat sheet for the same level and items (no runes, no buffs)
  enemy: { armor: number; magicResist: number; health: number; armorPen: number; armorPenPercent: number; magicPen: number; magicPenPercent: number };
  measured: { dealt: DamageByType; taken: DamageByType };
  /** estimate: each item's share of `measured.dealt` in this window (sums with `base` to `measured.dealt` exactly) */
  itemDamage: { itemId: number; damage: DamageByType }[];
  base: DamageByType;
  itemMitigated: { itemId: number; mitigated: Mitigation }[];
  baseMitigated: Mitigation;
  /** ADDITIVE (runes): each rune slot's share of `measured.dealt` (sums with itemDamage and base to it exactly) */
  runeDamage?: { runeId: number; slot: number; damage: DamageByType }[];
}

/**
 * ADDITIVE (runes, docs/SPEC-runes.md §2): one rune or shard of the player's page. Its stats' share of the damage
 * (attribution, like an item's stats) and its effects' modelled damage, healing, shielding and mitigation are
 * estimates; where runes.json says what a var1..3 value means, the measured value replaces the estimate for that
 * quantity (`basis` says which).
 */
export interface MatchRuneContribution {
  runeId: number;
  name: string;
  /** index in the page: 0 keystone, 1-3 primary, 4-5 secondary, 6-8 shards */
  slot: number;
  measured?: { vars: [number, number, number]; values: { var: 1 | 2 | 3; label: string; meaning?: string; value: number }[] };
  damage: DamageByType;
  healing: number;
  shielding: number;
  mitigated: Mitigation;
  basis: { damage: 'measured' | 'estimate'; healing: 'measured' | 'estimate'; shielding: 'measured' | 'estimate'; mitigated: 'measured' | 'estimate' };
  /** 'not-modelled': no rune data or no model for it (only its measured values, if any) */
  confidence: 'estimate' | 'measured' | 'not-modelled';
  steps: Step[];
}

export interface ReconciliationLine {
  quantity: string;                // e.g. "magic damage to champions"
  measured: number;
  items: number;
  /** ADDITIVE (runes): the runes' part, when the player has a page */
  runes?: number;
  baseAndKit: number;              // measured − items − runes (≥ 0 where the quantity is a total that items cannot exceed)
  text: string;                    // "measured magic damage 18,240 = items 9,120 + base & kit 9,120"
}

export interface MatchAnalysis {
  matchId: string;
  participantId: number;
  championId: string;              // kit id
  championName: string;
  gameVersion: string;
  gamePatch: string;               // "16.16"
  dataPatch: string;               // the site's data, e.g. "16.23.1"
  patchMismatch: boolean;
  durationMs: number;
  items: MatchItemContribution[];
  /** ADDITIVE (runes): the player's page (absent when the match carries none) and each rune's contribution */
  runePage?: RunePage;
  runes?: MatchRuneContribution[];
  baseAndKit: { damage: DamageByType; mitigated: Mitigation; healing: number; shielding: number };
  measured: {
    damageToChampions: DamageByType & { total: number };
    damageTaken: DamageByType & { total: number };
    damageSelfMitigated: number;
    totalHeal: number;
    healFromMapSources: number;
    healsOnTeammates: number;
    shieldsOnTeammates: number;
    /** sum of the item-active entries in kill breakdowns (lower bound; also per item in `items`) */
    itemActiveDamage: DamageByType;
  };
  /** the model's own estimate of armor / MR prevention (Riot's damageSelfMitigated is defined differently, undocumented) */
  modelMitigation: Mitigation & { total: number };
  reconciliation: ReconciliationLine[];
  perMinute: MatchMinute[];
  /** actual (Riot championStats) vs the engine's sheet, per stat over the game: mean actual, mean model, mean difference */
  statCheck: { stat: string; meanActual: number; meanModel: number; meanDifference: number; note: string }[];
  /** discrepancies between the replayed inventory and the end-of-game item0..item6 */
  inventoryCheck: { missingFromReplay: number[]; extraInReplay: number[] };
  warnings: string[];
}

export interface AnalyzeMatchInput { match: RiotMatch; timeline: RiotTimeline; participantId: number }
export interface AnalyzeMatchOptions {
  tunables?: Record<number, Record<string, number>>;
  /** (additive) the item list of the match's own patch, if available: items whose text hash differs from the
   *  site's data are then marked "changed since that patch". */
  patchItems?: { id: number; textHash: string }[];
}
