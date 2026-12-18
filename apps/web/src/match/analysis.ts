/**
 * The one adapter between the match pages and the engine's `analyzeMatch` (docs/SPEC-match.md §2.1).
 * The engine is pure and fast (5–15 ms once its presets are cached), so it runs on the main thread.
 */
import type { Engine } from '@/engine';
import type { AnalyzeMatchOptions, MatchAnalysis, MatchPayload } from './contract';

export interface AnalysisResult { analysis: MatchAnalysis }

export function analyze(engine: Engine, payload: MatchPayload, participantId: number, opts?: AnalyzeMatchOptions): AnalysisResult {
  return { analysis: engine.analyzeMatch({ match: payload.match, timeline: payload.timeline, participantId }, opts) };
}
