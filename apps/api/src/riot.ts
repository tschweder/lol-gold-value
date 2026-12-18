// The only code that talks to *.api.riotgames.com. Fixed, narrow set of calls (no path forwarding).
// The key goes out only in the X-Riot-Token header and never appears in any error or log text.

import type { Config } from './config.ts';
import type { Logger } from './log.ts';
import { BusyError, RegionLimiter } from './ratelimit.ts';
import { REGIONS, type Region } from './platforms.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterMs: number | undefined;
  constructor(status: number, code: string, message: string, retryAfterMs?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
}

export type KeyStatus = 'missing' | 'unknown' | 'ok' | 'rejected';
export type RiotMethod = 'account' | 'match-ids' | 'match' | 'timeline';

const MAX_BODY_BYTES = 32 * 1024 * 1024;

export interface RiotAccount {
  puuid: string;
  gameName?: string;
  tagLine?: string;
}

export class RiotClient {
  private readonly config: Config;
  private readonly log: Logger;
  readonly limiters: Record<Region, RegionLimiter>;
  private readonly shutdown = new AbortController();
  keyStatus: KeyStatus;
  upstreamCalls = 0;

  constructor(config: Config, log: Logger, now?: () => number) {
    this.config = config;
    this.log = log;
    this.keyStatus = config.riotApiKey ? 'unknown' : 'missing';
    const make = () =>
      new RegionLimiter({ windows: config.riotRateLimit, queueTimeoutMs: config.riotQueueTimeoutMs, queueMax: config.riotQueueMax, now });
    this.limiters = Object.fromEntries(REGIONS.map((r) => [r, make()])) as Record<Region, RegionLimiter>;
  }

  close(): void {
    this.shutdown.abort();
    for (const l of Object.values(this.limiters)) l.close();
  }

  async getAccount(region: Region, gameName: string, tagLine: string): Promise<RiotAccount> {
    const body = await this.get(region, 'account', `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`);
    const data = parseJson(body) as Partial<RiotAccount> | null;
    if (!data || typeof data.puuid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(data.puuid)) {
      throw new ApiError(502, 'upstream_error', 'Riot returned an unexpected account response.');
    }
    return { puuid: data.puuid, gameName: str(data.gameName), tagLine: str(data.tagLine) };
  }

  async getMatchIds(region: Region, puuid: string, q: { start: number; count: number; queue: number }): Promise<string[]> {
    const qs = new URLSearchParams({ queue: String(q.queue), start: String(q.start), count: String(q.count) });
    const body = await this.get(region, 'match-ids', `/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?${qs}`);
    const data = parseJson(body);
    if (!Array.isArray(data)) throw new ApiError(502, 'upstream_error', 'Riot returned an unexpected match list.');
    return data.filter((id): id is string => typeof id === 'string' && /^[A-Z0-9]+_[0-9]+$/.test(id) && id.length <= 32);
  }

  getMatch(region: Region, matchId: string): Promise<Buffer> {
    return this.get(region, 'match', `/lol/match/v5/matches/${encodeURIComponent(matchId)}`);
  }

  /** `signal`: abandon the call (leave the rate-limit queue / abort the request) when no longer needed. */
  getTimeline(region: Region, matchId: string, signal?: AbortSignal): Promise<Buffer> {
    return this.get(region, 'timeline', `/lol/match/v5/matches/${encodeURIComponent(matchId)}/timeline`, signal);
  }

  private async get(region: Region, method: RiotMethod, path: string, signal?: AbortSignal): Promise<Buffer> {
    const key = this.config.riotApiKey;
    if (!key) throw new ApiError(503, 'key_missing', 'The Riot API key is not configured.');
    if (this.keyStatus === 'rejected' && this.rejectedAt && Date.now() - this.rejectedAt < 30_000) {
      // Do not hammer Riot with a key it just refused; re-check at most every 30 s.
      throw new ApiError(503, 'key_rejected', 'The Riot API key was rejected (expired or invalid).');
    }
    try {
      await this.limiters[region].acquire(method, signal);
    } catch (e) {
      if (e instanceof BusyError) throw new ApiError(429, 'riot_busy', e.message, e.retryAfterMs);
      if (signal?.aborted) throw new ApiError(499, 'cancelled', 'Request no longer needed.');
      throw e;
    }
    const url = this.config.riotBaseUrl.replace('{region}', region) + path;
    const started = performance.now();
    let res: Response;
    this.upstreamCalls++;
    try {
      res = await fetch(url, {
        headers: { 'X-Riot-Token': key, Accept: 'application/json', 'User-Agent': 'gold-value-api/1 (+https://lol.stragas.com)' },
        redirect: 'error',
        signal: AbortSignal.any([AbortSignal.timeout(this.config.riotTimeoutMs), this.shutdown.signal, ...(signal ? [signal] : [])]),
      });
    } catch (e) {
      if (signal?.aborted) throw new ApiError(499, 'cancelled', 'Request no longer needed.');
      const timeout = e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError');
      this.log.warn('riot request failed', { region, method, error: timeout ? 'timeout' : errText(e) });
      if (timeout) throw new ApiError(504, 'upstream_timeout', 'Riot did not answer in time.');
      throw new ApiError(502, 'upstream_error', 'Could not reach Riot.');
    }
    const ms = Math.round(performance.now() - started);

    if (res.status === 200) {
      const declared = Number(res.headers.get('content-length') ?? 0);
      if (declared > MAX_BODY_BYTES) {
        await res.body?.cancel();
        throw new ApiError(502, 'upstream_error', 'Riot response too large.');
      }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_BODY_BYTES) throw new ApiError(502, 'upstream_error', 'Riot response too large.');
      this.keyStatus = 'ok';
      this.log.debug('riot ok', { region, method, ms, bytes: buf.length });
      return buf;
    }

    // Drain the body (bounded) for the log; never forwarded to clients.
    const snippet = this.log.redact((await res.text().catch(() => '')).slice(0, 200));
    const logFields = { region, method, status: res.status, ms, rateLimitType: res.headers.get('x-rate-limit-type') ?? undefined, body: snippet };

    switch (res.status) {
      case 404:
        this.log.debug('riot not found', logFields);
        throw new ApiError(404, 'not_found', 'Not found.');
      case 401:
      case 403:
        this.keyStatus = 'rejected';
        this.rejectedAt = Date.now();
        this.log.error('riot rejected the API key (expired or invalid)', logFields);
        throw new ApiError(503, 'key_rejected', 'The Riot API key was rejected (expired or invalid).');
      case 429: {
        const retryMs = parseRetryAfter(res.headers.get('retry-after')) ?? 2000;
        const type = res.headers.get('x-rate-limit-type');
        if (type === 'application') this.limiters[region].block(retryMs);
        else if (type === 'method') this.limiters[region].blockMethod(method, retryMs);
        // No type (or "service"): the underlying service is throttling; do not pause our own queue.
        this.log.warn('riot 429', { ...logFields, retryAfterMs: retryMs });
        throw new ApiError(429, 'riot_busy', 'Riot is rate limiting requests; try again shortly.', retryMs);
      }
      case 400:
        this.log.warn('riot 400', logFields);
        throw new ApiError(400, 'bad_request', 'Riot rejected the request.');
      default:
        this.log.warn('riot error', logFields);
        throw new ApiError(502, 'upstream_error', `Riot answered ${res.status}.`);
    }
  }

  private rejectedAt = 0;
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

function errText(e: unknown): string {
  if (e instanceof Error) {
    const cause = (e as Error & { cause?: { code?: string; message?: string } }).cause;
    return cause?.code ?? cause?.message ?? e.message;
  }
  return String(e);
}

export function parseJson(buf: Buffer): unknown {
  try {
    return JSON.parse(buf.toString('utf8'));
  } catch {
    throw new ApiError(502, 'upstream_error', 'Riot returned invalid JSON.');
  }
}

/** Retry-After: delta-seconds or an HTTP date. Returns ms, capped at 1 h. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const v = value.trim();
  if (/^\d+(\.\d+)?$/.test(v)) return Math.min(3_600_000, Math.ceil(Number(v) * 1000));
  const date = Date.parse(v);
  if (Number.isFinite(date)) return Math.min(3_600_000, Math.max(0, date - now));
  return undefined;
}
