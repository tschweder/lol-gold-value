/**
 * Match analysis — the shapes the UI works with (docs/SPEC-match.md).
 *
 * The analysis types and the Riot DTO subset are the ENGINE's (packages/engine/src/match-types.ts), so the pages
 * cannot drift from what `analyzeMatch` returns. The DTOs are extended here only with the display fields the
 * overview needs (CS, vision, queue, teams …). Riot omits empty values ("any numeric field that isn't returned can
 * be assumed to be 0"), so numbers are read through `n()`.
 */
import type * as E from '@lolgv/engine';

export type {
  DamageByType, Mitigation, OwnedSpan, MatchItemContribution, MatchMinute, ReconciliationLine, MatchAnalysis,
  AnalyzeMatchInput, AnalyzeMatchOptions, MatchRuneContribution, RiotEvent, RiotVictimDamage, RiotChampionStats, RiotParticipantFrame,
} from '@lolgv/engine';

export const DAMAGE_TYPES = ['physical', 'magic', 'true'] as const;
export type DamageType = (typeof DAMAGE_TYPES)[number];

export interface RiotParticipant extends E.RiotParticipant {
  totalMinionsKilled?: number; neutralMinionsKilled?: number; visionScore?: number;
  timeCCingOthers?: number; totalTimeCCDealt?: number; summoner1Id?: number; summoner2Id?: number;
}
export interface RiotTeam { teamId: number; win?: boolean; objectives?: Record<string, { first?: boolean; kills?: number }> }
export interface RiotMatch extends E.RiotMatch {
  info: E.RiotMatch['info'] & {
    participants: RiotParticipant[]; queueId: number; mapId: number; gameCreation: number;
    gameMode?: string; endOfGameResult?: string; teams?: RiotTeam[];
  };
}
export type RiotTimeline = E.RiotTimeline;

/** Riot's "missing number = 0" rule. */
export const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

// ───────────── API payloads (apps/api, SPEC-match §1) ─────────────

export interface AccountDto { puuid: string; gameName: string; tagLine: string; platform: string }
export interface MatchIdsDto { ids: string[] }
export interface MatchPayload { match: RiotMatch; timeline: RiotTimeline; fetchedAt?: string }

/** `/api/match/:id/summary` — one games-list row (~2 kB instead of match + timeline). Missing numbers 0, strings "". */
export interface SummaryParticipant {
  participantId: number; puuid: string; riotIdGameName: string; riotIdTagline: string; championName: string; championId: number;
  teamId: number; win: boolean; kills: number; deaths: number; assists: number; totalMinionsKilled: number; neutralMinionsKilled: number;
  item0: number; item1: number; item2: number; item3: number; item4: number; item5: number; item6: number;
  totalDamageDealtToChampions: number; totalDamageTaken: number; goldEarned: number;
}
export interface MatchSummary { matchId: string; gameVersion: string; queueId: number; gameCreation: number; gameDuration: number; participants: SummaryParticipant[] }

/** `/api/health` — public in every access mode. */
export interface HealthDto { ok: boolean; keyConfigured?: boolean; keyType?: string; keyStatus?: 'missing' | 'unknown' | 'ok' | 'rejected'; accessMode?: 'private' | 'public' }

/** The player's item events in order, for purchase markers. */
export interface ItemEvent { t: number; type: 'buy' | 'sell' | 'destroy' | 'undo'; itemId: number }
