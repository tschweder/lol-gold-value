/**
 * Client for the match API (apps/api, docs/SPEC-match.md §1). Same origin (`connect-src 'self'`), JSON only.
 * Errors are typed so every page can show the right state: private beta (401), key missing/expired (503),
 * not found (404), Riot busy (429 + Retry-After), network/server.
 */
import type { AccountDto, HealthDto, MatchIdsDto, MatchPayload, MatchSummary } from './contract';

export type ApiErrorKind = 'private' | 'key' | 'notFound' | 'busy' | 'unsupported' | 'badRequest' | 'network' | 'server';

export class ApiError extends Error {
  constructor(public kind: ApiErrorKind, message: string, public status = 0, public code?: string, public retryAfter?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export const isAbort = (e: unknown): boolean => e instanceof DOMException && e.name === 'AbortError';

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { headers: { Accept: 'application/json' }, signal });
  } catch (e) {
    if (isAbort(e)) throw e;
    throw new ApiError('network', 'The match server could not be reached. Check your connection and try again.');
  }
  const isJson = (res.headers.get('content-type') ?? '').includes('json');
  let body: unknown = null;
  if (isJson) { try { body = await res.json(); } catch { body = null; } }
  const err = (body as { error?: { code?: string; message?: string } } | null)?.error;
  if (res.ok) {
    if (!isJson || body === null) throw new ApiError('server', 'The match API is not available on this server (it answered with a page, not data).', res.status);
    return body as T;
  }
  const code = err?.code;
  const msg = err?.message ?? '';
  switch (res.status) {
    case 401: case 403: throw new ApiError('private', msg || 'Match analysis is in private testing.', res.status, code);
    case 503: throw new ApiError('key', msg || 'Riot data is unavailable right now.', res.status, code);
    case 404: throw new ApiError('notFound', msg || 'Not found.', res.status, code);
    case 429: {
      const ra = Number(res.headers.get('Retry-After'));
      throw new ApiError('busy', msg || 'Riot is busy.', res.status, code, Number.isFinite(ra) && ra > 0 ? Math.min(ra, 120) : 5);
    }
    case 422: throw new ApiError('unsupported', msg || 'Not a Summoner’s Rift game.', res.status, code);
    case 400: throw new ApiError('badRequest', msg || 'The request was not understood.', res.status, code);
    default: throw new ApiError('server', msg || `The match server answered with an error (HTTP ${res.status}).`, res.status, code);
  }
}

const enc = encodeURIComponent;

/** Finished games never change: keep each one for the session (the list and the match page share it). */
const matchCache = new Map<string, Promise<MatchPayload>>();
const summaryCache = new Map<string, Promise<MatchSummary>>();

export const api = {
  account: (platform: string, gameName: string, tagLine: string, signal?: AbortSignal) =>
    get<AccountDto>(`/api/account/${enc(platform)}/${enc(gameName)}/${enc(tagLine)}`, signal),
  matchIds: (platform: string, puuid: string, start: number, count: number, signal?: AbortSignal) =>
    get<MatchIdsDto>(`/api/matches/${enc(platform)}/${enc(puuid)}?start=${start}&count=${count}`, signal),
  /** Not abortable on purpose: a started download finishes into the cache even if the page moves on. */
  match(matchId: string): Promise<MatchPayload> {
    let p = matchCache.get(matchId);
    if (!p) {
      p = get<MatchPayload>(`/api/match/${enc(matchId)}`).then((r) => {
        if (!r?.match?.info || !r?.timeline?.info) throw new ApiError('server', 'The match data is incomplete.');
        return r;
      });
      p.catch(() => matchCache.delete(matchId));
      matchCache.set(matchId, p);
    }
    return p;
  },
  cachedMatch: (matchId: string) => matchCache.get(matchId),
  /** The games-list row: match detail only, never the timeline (the full game is fetched when it is opened). */
  summary(matchId: string): Promise<MatchSummary> {
    let p = summaryCache.get(matchId);
    if (!p) {
      p = get<MatchSummary>(`/api/match/${enc(matchId)}/summary`).then((r) => {
        if (!r || !Array.isArray(r.participants)) throw new ApiError('server', 'The game summary is incomplete.');
        return r;
      });
      p.catch(() => summaryCache.delete(matchId));
      summaryCache.set(matchId, p);
    }
    return p;
  },
  health: (signal?: AbortSignal) => get<HealthDto>('/api/health', signal),
  /** Opens the owner sign-in (the API's real Basic challenge) — a plain link target, not fetched. */
  loginUrl: '/api/login',
};

/** Runs async jobs with at most `limit` in flight (the match list fetches one game per row). */
export function limiter(limit: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  const next = () => { if (active < limit && queue.length) { active++; queue.shift()!(); } };
  return function run<T>(job: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => job().then(resolve, reject).finally(() => { active--; next(); }));
      next();
    });
  };
}
