// Input validation. Everything that reaches the Riot client or the disk cache passes through here first;
// anything else is a 400. Cache file names are derived only from values accepted by `parseMatchId`.

import { normalizePlatform, platformOfMatchId, SR_QUEUES } from './platforms.ts';

export class ValidationError extends Error {
  readonly status = 400;
  readonly code = 'bad_request';
}

const MATCH_ID_RE = /^[A-Z0-9]+_[0-9]+$/;
const MATCH_ID_MAX = 32;
// Encrypted PUUIDs are documented as exactly 78 characters (base64url alphabet).
const PUUID_RE = /^[A-Za-z0-9_-]{78}$/;
// Riot ID parts: letters/marks/digits of any script, plus space and . _ - ' in the game name.
const GAME_NAME_RE = /^[\p{L}\p{M}\p{N} ._'-]+$/u;
const TAG_LINE_RE = /^[\p{L}\p{M}\p{N}]+$/u;
const INT_RE = /^[0-9]{1,6}$/;

export const MAX_COUNT = 20;
export const DEFAULT_COUNT = 20;
export const MAX_START = 1000;

export function parsePlatform(value: string): string {
  const platform = normalizePlatform(value);
  if (!platform) throw new ValidationError('Unknown platform.');
  return platform;
}

export function parseMatchId(value: string): string {
  if (value.length > MATCH_ID_MAX || !MATCH_ID_RE.test(value)) throw new ValidationError('Invalid match id.');
  if (!platformOfMatchId(value)) throw new ValidationError('Match id has an unknown platform prefix.');
  return value;
}

export function parsePuuid(value: string): string {
  if (!PUUID_RE.test(value)) throw new ValidationError('Invalid PUUID.');
  return value;
}

function codePoints(s: string): number {
  let n = 0;
  for (const _ of s) n++;
  return n;
}

/** Riot ID game name: 3–16 characters per Riot; we accept 1–16 so migrated legacy names are not refused. */
export function parseGameName(value: string): string {
  const v = value.normalize('NFC');
  const len = codePoints(v);
  if (len < 1 || len > 16 || v.trim() !== v || !GAME_NAME_RE.test(v)) throw new ValidationError('Invalid Riot ID game name.');
  return v;
}

/** Riot ID tag line: 3–5 characters per Riot; we accept 2–5 letters or digits. */
export function parseTagLine(value: string): string {
  const v = value.normalize('NFC');
  const len = codePoints(v);
  if (len < 2 || len > 5 || !TAG_LINE_RE.test(v)) throw new ValidationError('Invalid Riot ID tag line.');
  return v;
}

function parseIntParam(name: string, value: string | null, min: number, max: number, fallback: number): number {
  if (value === null) return fallback;
  if (!INT_RE.test(value)) throw new ValidationError(`Invalid ${name}.`);
  const n = Number(value);
  if (n < min || n > max) throw new ValidationError(`${name} must be between ${min} and ${max}.`);
  return n;
}

export interface MatchListQuery {
  start: number;
  count: number;
  /** A single Summoner's Rift queue, or null for all of them. */
  queue: number | null;
}

/** Rejects unknown or repeated query parameters. */
export function assertQueryKeys(params: URLSearchParams, allowed: readonly string[]): void {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!allowed.includes(key)) throw new ValidationError(`Unknown query parameter "${key.slice(0, 32)}".`);
    if (seen.has(key)) throw new ValidationError(`Repeated query parameter "${key}".`);
    seen.add(key);
  }
}

export function parseMatchListQuery(params: URLSearchParams): MatchListQuery {
  assertQueryKeys(params, ['start', 'count', 'queue']);
  const start = parseIntParam('start', params.get('start'), 0, MAX_START, 0);
  const count = parseIntParam('count', params.get('count'), 1, MAX_COUNT, DEFAULT_COUNT);
  let queue: number | null = null;
  const q = params.get('queue');
  if (q !== null) {
    if (!INT_RE.test(q) || !SR_QUEUES.includes(Number(q))) {
      throw new ValidationError(`queue must be one of ${SR_QUEUES.join(', ')}.`);
    }
    queue = Number(q);
  }
  return { start, count, queue };
}

/** `?timeline=0|false` (additive extension): match only, `timeline: null`. Default: include the timeline. */
export function parseMatchQuery(params: URLSearchParams): { includeTimeline: boolean } {
  assertQueryKeys(params, ['timeline']);
  const t = params.get('timeline');
  if (t === null || t === '1' || t === 'true') return { includeTimeline: true };
  if (t === '0' || t === 'false') return { includeTimeline: false };
  throw new ValidationError('timeline must be 0, 1, true or false.');
}

/** Decodes one URL path segment; malformed escapes are a 400. */
export function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    throw new ValidationError('Malformed URL encoding.');
  }
}
