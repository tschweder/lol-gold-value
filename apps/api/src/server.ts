// HTTP layer: routing, access gate, per-client limits, handlers, responses. No framework.
//
//   GET /api/health                                   → { ok, keyConfigured, keyType, rateLimit, accessMode, keyStatus }
//   GET /api/login                                    → { ok: true } (additive: sends the browser Basic challenge)
//   GET /api/account/:platform/:gameName/:tagLine     → { puuid, gameName, tagLine, platform }
//   GET /api/matches/:platform/:puuid?start&count&queue → { ids }
//   GET /api/match/:matchId[?timeline=0]              → { match, timeline, fetchedAt }
//   GET /api/match/:matchId/summary                   → { matchId, gameVersion, queueId, gameCreation, gameDuration, participants }
//                                                       (additive; match detail only, never the timeline)

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { isIP } from 'node:net';
import { promisify } from 'node:util';
import { gzip as gzipCb } from 'node:zlib';
import type { Config } from './config.ts';
import type { Logger } from './log.ts';
import { BasicAuth } from './auth.ts';
import { Flights, MatchStore, TtlCache, type StoredPart } from './cache.ts';
import { PLATFORMS, regionOfMatchId, SR_QUEUES, type Region } from './platforms.ts';
import { BusyError, ClientLimiter } from './ratelimit.ts';
import { ApiError, parseJson, RiotClient } from './riot.ts';
import {
  assertQueryKeys,
  decodeSegment,
  parseGameName,
  parseMatchId,
  parseMatchListQuery,
  parseMatchQuery,
  parsePlatform,
  parsePuuid,
  parseTagLine,
  ValidationError,
} from './validate.ts';

const gzip = promisify(gzipCb);

type CacheState = 'hit' | 'miss' | 'shared';

interface Ctx {
  ip: string;
  route: string;
  cache?: CacheState;
  chargeUpstream(): void;
}

interface AccountValue {
  puuid: string;
  gameName: string;
  tagLine: string;
}

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'Cross-Origin-Resource-Policy': 'same-origin',
};

const CACHE_CONTROL = {
  match: 'private, max-age=2592000, immutable',
  account: 'private, max-age=300',
  ids: 'private, max-age=60',
  none: 'no-store',
};

const REALM = 'Gold Value private beta';
const PAGE = 100; // Riot's maximum `count` for match ids

export interface Api {
  server: Server;
  store: MatchStore;
  riot: RiotClient;
  caches: { accounts: TtlCache<AccountValue>; idPages: TtlCache<string[]>; notFound: TtlCache<ApiError> };
  listen(): Promise<{ port: number }>;
  runRetention(): Promise<number>;
  startTimers(): void;
  close(graceMs?: number): Promise<void>;
}

export function createApi(config: Config, log: Logger, opts: { now?: () => number } = {}): Api {
  const now = opts.now ?? Date.now;
  const store = new MatchStore(config.cacheDir);
  const riot = new RiotClient(config, log);
  const accounts = new TtlCache<AccountValue>(10_000, now);
  const idPages = new TtlCache<string[]>(10_000, now);
  const notFound = new TtlCache<ApiError>(10_000, now);
  const summaries = new TtlCache<Buffer>(2_000, now); // serialized summaries, so a hit skips parsing the match
  const flights = new Flights();
  const clientLimiter = new ClientLimiter(config.clientRateLimit);
  const upstreamLimiter = new ClientLimiter(config.clientUpstreamLimit);
  const authFailures = new ClientLimiter([{ limit: 10, seconds: 600 }]);
  const auth = config.accessMode === 'private' ? new BasicAuth(config.basicAuthUser!, config.basicAuthPassHash!) : null;
  const timers: NodeJS.Timeout[] = [];

  // ---- caching helper: negative cache → lookup → join an in-flight fetch → fetch (charged to the client) ----
  async function cached<T>(
    ctx: Ctx,
    key: string,
    lookup: () => T | undefined | Promise<T | undefined>,
    fetcher: () => Promise<T>,
  ): Promise<{ value: T; cache: CacheState }> {
    const neg = notFound.get(key);
    if (neg) throw neg;
    const hit = await lookup();
    if (hit !== undefined) return { value: hit, cache: 'hit' };
    const flight = flights.get<T>(key);
    if (flight) return { value: await flight, cache: 'shared' };
    ctx.chargeUpstream();
    const p = flights.start(key, async () => {
      const again = await lookup();
      if (again !== undefined) return again;
      try {
        return await fetcher();
      } catch (e) {
        if (e instanceof ApiError && (e.status === 404 || e.code === 'unsupported_queue')) notFound.set(key, e, config.notFoundTtlMs);
        throw e;
      }
    });
    return { value: await p, cache: 'miss' };
  }

  const notFoundAs = (code: string, message: string) => (e: unknown) => {
    if (e instanceof ApiError && e.status === 404) throw new ApiError(404, code, message);
    throw e;
  };

  // ---- handlers ----
  function health() {
    const regions = Object.fromEntries(Object.entries(riot.limiters).map(([r, l]) => [r, l.stats()]));
    return {
      ok: true,
      keyConfigured: Boolean(config.riotApiKey),
      keyType: config.keyType,
      keyStatus: riot.keyStatus,
      accessMode: config.accessMode,
      rateLimit: {
        riotPerRegion: config.riotRateLimit,
        queueTimeoutMs: config.riotQueueTimeoutMs,
        perClient: config.clientRateLimit,
        perClientUpstream: config.clientUpstreamLimit,
        regions,
      },
    };
  }

  async function account(ctx: Ctx, seg: string[]) {
    const platform = parsePlatform(decodeSegment(seg[0]));
    const gameName = parseGameName(decodeSegment(seg[1]));
    const tagLine = parseTagLine(decodeSegment(seg[2]));
    const region = PLATFORMS[platform].accountRegion;
    const key = `account:${region}:${gameName.toLowerCase()}#${tagLine.toLowerCase()}`;
    const r = await cached(ctx, key, () => accounts.get(key), async () => {
      const a = await riot.getAccount(region, gameName, tagLine).catch(notFoundAs('account_not_found', 'No account has this Riot ID.'));
      const value = { puuid: a.puuid, gameName: a.gameName ?? gameName, tagLine: a.tagLine ?? tagLine };
      accounts.set(key, value, config.accountTtlMs);
      return value;
    });
    ctx.cache = r.cache;
    return { ...r.value, platform };
  }

  async function idPage(ctx: Ctx, region: Region, puuid: string, queue: number, start: number) {
    const key = `ids:${region}:${puuid}:${queue}:${start}`;
    return cached(ctx, key, () => idPages.get(key), async () => {
      const ids = await riot.getMatchIds(region, puuid, { queue, start, count: PAGE });
      idPages.set(key, ids, config.idsTtlMs);
      return ids;
    });
  }

  /** The newest `need` ids of one queue, fetched in pages of 100 (each page cached for 2 min). */
  async function topIds(ctx: Ctx, region: Region, puuid: string, queue: number, need: number, states: CacheState[]) {
    const out: string[] = [];
    for (let start = 0; out.length < need; start += PAGE) {
      const page = await idPage(ctx, region, puuid, queue, start);
      states.push(page.cache);
      out.push(...page.value);
      if (page.value.length < PAGE) break;
    }
    return out;
  }

  async function matches(ctx: Ctx, seg: string[], params: URLSearchParams) {
    const platform = parsePlatform(decodeSegment(seg[0]));
    const puuid = parsePuuid(decodeSegment(seg[1]));
    const q = parseMatchListQuery(params);
    const region = PLATFORMS[platform].region;
    const need = q.start + q.count;
    const states: CacheState[] = [];
    let ids: string[];
    if (q.queue !== null) {
      ids = await topIds(ctx, region, puuid, q.queue, need, states);
    } else {
      // Riot filters by one queue at a time: merge the Summoner's Rift queues, newest game first.
      const lists = await Promise.all(SR_QUEUES.map((queue) => topIds(ctx, region, puuid, queue, need, states)));
      ids = [...new Set(lists.flat())].sort((a, b) => gameNumber(b) - gameNumber(a));
    }
    ctx.cache = states.includes('miss') ? 'miss' : states.includes('shared') ? 'shared' : 'hit';
    return { ids: ids.slice(q.start, q.start + q.count) };
  }

  /** Match detail from disk, or fetched once (coalesced) and stored. Never fetches the timeline. */
  function loadMatch(ctx: Ctx, id: string) {
    const region = regionOfMatchId(id)!;
    return cached<StoredPart>(ctx, `match:${id}`, async () => (await store.read(id, 'match')) ?? undefined, async () => {
      const raw = await riot.getMatch(region, id).catch(notFoundAs('match_not_found', 'Match not found.'));
      checkMatch(raw, id);
      return store.write(id, 'match', raw);
    });
  }

  /** GET /api/match/:matchId/summary — list-row data built from the match detail only (additive endpoint). */
  async function matchSummary(ctx: Ctx, seg: string[], params: URLSearchParams): Promise<Buffer> {
    const id = parseMatchId(decodeSegment(seg[0]));
    assertQueryKeys(params, []);
    const memo = summaries.get(id);
    if (memo) {
      ctx.cache = 'hit';
      return memo;
    }
    const m = await loadMatch(ctx, id);
    ctx.cache = m.cache;
    const body = Buffer.from(JSON.stringify(buildSummary(m.value.data, id)));
    summaries.set(id, body, 60 * 60 * 1000);
    return body;
  }

  async function match(ctx: Ctx, seg: string[], params: URLSearchParams): Promise<Buffer> {
    const id = parseMatchId(decodeSegment(seg[0]));
    const { includeTimeline } = parseMatchQuery(params);
    const region = regionOfMatchId(id)!;
    const fromDisk = (part: 'match' | 'timeline') => async () => (await store.read(id, part)) ?? undefined;

    const matchP = loadMatch(ctx, id);
    // If the match call fails, the timeline is useless: cancel it (frees its rate-limit slot).
    const cancelTimeline = new AbortController();
    matchP.catch(() => cancelTimeline.abort());
    const timelineP = includeTimeline
      ? cached<StoredPart>(ctx, `timeline:${id}`, fromDisk('timeline'), async () => {
          const raw = await riot.getTimeline(region, id, cancelTimeline.signal).catch(notFoundAs('match_not_found', 'Match timeline not found.'));
          checkTimeline(raw, id);
          await matchP; // only keep a timeline for a match that was accepted
          return store.write(id, 'timeline', raw);
        })
      : null;
    const [m, t] = await Promise.all([matchP, timelineP]);
    const states = [m.cache, t?.cache ?? 'hit'];
    ctx.cache = states.includes('miss') ? 'miss' : states.includes('shared') ? 'shared' : 'hit';
    const fetchedAt = new Date(m.value.mtimeMs).toISOString();
    return Buffer.concat([
      Buffer.from('{"match":'),
      m.value.data,
      Buffer.from(',"timeline":'),
      t ? t.value.data : Buffer.from('null'),
      Buffer.from(`,"fetchedAt":"${fetchedAt}"}`),
    ]);
  }

  // ---- request pipeline ----
  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const started = performance.now();
    const ctx: Ctx = {
      ip: clientIp(req),
      route: 'unknown',
      chargeUpstream() {
        upstreamLimiter.take(this.ip, 'Too many new lookups from your address; try again shortly.');
        this.chargeUpstream = () => {};
      },
    };
    let status = 500;
    try {
      status = await route(req, res, ctx);
    } catch (e) {
      status = await sendError(req, res, e, ctx);
    } finally {
      const ms = Math.round(performance.now() - started);
      const fields = { route: ctx.route, status, ms, ...(ctx.cache ? { cache: ctx.cache } : {}) };
      if (status >= 500) log.warn('request', fields);
      else log.info('request', fields);
    }
  }

  async function route(req: IncomingMessage, res: ServerResponse, ctx: Ctx): Promise<number> {
    clientLimiter.take(ctx.ip, 'Too many requests from your address; slow down.');
    if (req.method !== 'GET') {
      ctx.route = 'method';
      return sendJson(req, res, 405, errorBody('method_not_allowed', 'Only GET is supported.'), { Allow: 'GET', 'Cache-Control': CACHE_CONTROL.none });
    }
    if ((req.headers['content-length'] && req.headers['content-length'] !== '0') || req.headers['transfer-encoding']) {
      throw new ValidationError('Requests must not have a body.');
    }
    const rawUrl = req.url ?? '/';
    if (rawUrl.length > 1024) throw new ValidationError('URL too long.');
    const qi = rawUrl.indexOf('?');
    const path = qi < 0 ? rawUrl : rawUrl.slice(0, qi);
    const params = new URLSearchParams(qi < 0 ? '' : rawUrl.slice(qi + 1));
    const seg = path.split('/').slice(1);
    if (seg[0] !== 'api' || seg.some((s) => s === '')) throw new ApiError(404, 'not_found', 'Unknown endpoint.');
    const name = seg[1];
    const arity: Record<string, number> = { health: 0, login: 0, account: 3, matches: 2, match: 1 };
    const isSummary = name === 'match' && seg.length === 4 && seg[3] === 'summary';
    if (!isSummary && (!Object.hasOwn(arity, name) || seg.length - 2 !== arity[name])) throw new ApiError(404, 'not_found', 'Unknown endpoint.');
    ctx.route = isSummary ? 'summary' : name;

    if (name === 'health') {
      assertQueryKeys(params, []);
      return sendJson(req, res, 200, health(), { 'Cache-Control': CACHE_CONTROL.none });
    }

    if (auth) {
      const header = req.headers.authorization;
      const ok = await auth.check(header);
      if (!ok) {
        if (header) authFailures.take(ctx.ip, 'Too many failed sign-ins; try again later.');
        // Data endpoints answer 401 without a Basic challenge, so browsers do not pop up a login dialog over
        // the app's "private beta" state; /api/login sends the real challenge.
        const scheme = name === 'login' ? 'Basic' : 'X-Basic';
        return sendJson(req, res, 401, errorBody('unauthorized', 'Private beta: sign-in required.'), {
          'WWW-Authenticate': `${scheme} realm="${REALM}", charset="UTF-8"`,
          'Cache-Control': CACHE_CONTROL.none,
        });
      }
    }

    const rest = seg.slice(2);
    switch (name) {
      case 'login':
        assertQueryKeys(params, []);
        return sendJson(req, res, 200, { ok: true, accessMode: config.accessMode }, { 'Cache-Control': CACHE_CONTROL.none });
      case 'account': {
        assertQueryKeys(params, []);
        const body = await account(ctx, rest);
        return sendJson(req, res, 200, body, { 'Cache-Control': CACHE_CONTROL.account, 'X-Cache': ctx.cache! });
      }
      case 'matches': {
        const body = await matches(ctx, rest, params);
        return sendJson(req, res, 200, body, { 'Cache-Control': CACHE_CONTROL.ids, 'X-Cache': ctx.cache! });
      }
      case 'match': {
        const body = isSummary ? await matchSummary(ctx, rest, params) : await match(ctx, rest, params);
        return sendJson(req, res, 200, body, { 'Cache-Control': CACHE_CONTROL.match, 'X-Cache': ctx.cache! });
      }
    }
    throw new ApiError(404, 'not_found', 'Unknown endpoint.');
  }

  async function sendError(req: IncomingMessage, res: ServerResponse, e: unknown, ctx: Ctx): Promise<number> {
    let status = 500;
    let code = 'internal';
    let message = 'Internal error.';
    let retryAfterMs: number | undefined;
    if (e instanceof ValidationError) {
      status = 400;
      code = e.code;
      message = e.message;
    } else if (e instanceof ApiError) {
      status = e.status;
      code = e.code;
      message = e.message;
      retryAfterMs = e.retryAfterMs;
    } else if (e instanceof BusyError) {
      status = 429;
      code = e.scope === 'client' ? 'client_rate_limited' : 'riot_busy';
      message = e.message;
      retryAfterMs = e.retryAfterMs;
    } else {
      log.error('unhandled error', { route: ctx.route, error: e });
    }
    const headers: Record<string, string> = { 'Cache-Control': CACHE_CONTROL.none };
    if (status === 429 || (status === 503 && retryAfterMs)) headers['Retry-After'] = String(Math.max(1, Math.ceil((retryAfterMs ?? 1000) / 1000)));
    if (res.headersSent) {
      res.destroy();
      return status;
    }
    return sendJson(req, res, status, errorBody(code, log.redact(message)), headers);
  }

  // ---- lifecycle ----
  const server = createServer({ requestTimeout: 60_000, headersTimeout: 15_000, keepAliveTimeout: 5_000, maxHeaderSize: 16_384 }, (req, res) => {
    handle(req, res).catch((e) => {
      log.error('request pipeline failed', { error: e });
      res.destroy();
    });
  });
  server.on('clientError', (_err, socket) => {
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    else socket.destroy();
  });

  async function runRetention(): Promise<number> {
    const removed = await store.purgeOlderThan(config.retentionDays * 86_400_000);
    log.info('retention', { retentionDays: config.retentionDays, removedFiles: removed });
    return removed;
  }

  return {
    server,
    store,
    riot,
    caches: { accounts, idPages, notFound },
    async listen() {
      await store.init();
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.port, config.host, () => {
          server.off('error', reject);
          resolve();
        });
      });
      const addr = server.address();
      return { port: typeof addr === 'object' && addr ? addr.port : config.port };
    },
    runRetention,
    startTimers() {
      runRetention().catch((e) => log.error('retention failed', { error: e }));
      timers.push(setInterval(() => runRetention().catch((e) => log.error('retention failed', { error: e })), 86_400_000).unref());
      timers.push(
        setInterval(() => {
          clientLimiter.sweep();
          upstreamLimiter.sweep();
          authFailures.sweep();
        }, 60_000).unref(),
      );
    },
    async close(graceMs = 10_000) {
      for (const t of timers) clearInterval(t);
      const closed = new Promise<void>((resolve) => server.close(() => resolve()));
      server.closeIdleConnections();
      let timer: NodeJS.Timeout | undefined;
      const graceOver = new Promise<void>((resolve) => (timer = setTimeout(resolve, graceMs)));
      await Promise.race([closed, graceOver]);
      clearTimeout(timer);
      riot.close();
      server.closeAllConnections();
    },
  };
}

// ---- helpers ----

function errorBody(code: string, message: string) {
  return { error: { code, message } };
}

function gameNumber(id: string): number {
  return Number(id.slice(id.indexOf('_') + 1));
}

function checkMatch(raw: Buffer, id: string): void {
  const data = parseJson(raw) as { metadata?: { matchId?: unknown }; info?: { queueId?: unknown } } | null;
  if (!data || data.metadata?.matchId !== id || typeof data.info?.queueId !== 'number') {
    throw new ApiError(502, 'upstream_error', 'Riot returned an unexpected match.');
  }
  if (!SR_QUEUES.includes(data.info.queueId)) {
    throw new ApiError(422, 'unsupported_queue', "Only Summoner's Rift matchmade games are supported.");
  }
}

const SUMMARY_FIELDS = [
  'participantId', 'puuid', 'riotIdGameName', 'riotIdTagline', 'championName', 'championId', 'teamId', 'win',
  'kills', 'deaths', 'assists', 'totalMinionsKilled', 'neutralMinionsKilled',
  'item0', 'item1', 'item2', 'item3', 'item4', 'item5', 'item6',
  'totalDamageDealtToChampions', 'totalDamageTaken', 'goldEarned',
] as const;
const SUMMARY_STRINGS = new Set(['puuid', 'riotIdGameName', 'riotIdTagline', 'championName']);

/** Summary of a stored match. Riot omits zero/empty values, so a missing number is 0, a missing string "". */
export function buildSummary(raw: Buffer, id: string) {
  const data = parseJson(raw) as { info?: Record<string, unknown> & { participants?: Record<string, unknown>[] } };
  const info = data.info ?? {};
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    matchId: id,
    gameVersion: typeof info.gameVersion === 'string' ? info.gameVersion : '',
    queueId: num(info.queueId),
    gameCreation: num(info.gameCreation),
    gameDuration: num(info.gameDuration),
    participants: (Array.isArray(info.participants) ? info.participants : []).map((p) => {
      const out: Record<string, unknown> = {};
      for (const f of SUMMARY_FIELDS) {
        const v = p[f];
        out[f] = f === 'win' ? v === true : SUMMARY_STRINGS.has(f) ? (typeof v === 'string' ? v : '') : num(v);
      }
      return out;
    }),
  };
}

function checkTimeline(raw: Buffer, id: string): void {
  const data = parseJson(raw) as { metadata?: { matchId?: unknown } } | null;
  if (!data || data.metadata?.matchId !== id) throw new ApiError(502, 'upstream_error', 'Riot returned an unexpected timeline.');
}

export function acceptsGzip(header: string | string[] | undefined): boolean {
  if (!header) return false;
  const value = Array.isArray(header) ? header.join(',') : header;
  for (const part of value.split(',')) {
    const [coding, ...paramList] = part.trim().toLowerCase().split(';');
    if (coding.trim() !== 'gzip' && coding.trim() !== '*') continue;
    const q = paramList.map((p) => p.trim()).find((p) => p.startsWith('q='));
    if (!q || Number(q.slice(2)) > 0) return true;
  }
  return false;
}

async function sendJson(req: IncomingMessage, res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): Promise<number> {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  let out = buf;
  if (buf.length >= 1024) {
    res.setHeader('Vary', 'Accept-Encoding');
    if (acceptsGzip(req.headers['accept-encoding'])) {
      out = await gzip(buf, { level: 6 });
      res.setHeader('Content-Encoding', 'gzip');
    }
  }
  res.setHeader('Content-Length', out.length);
  res.writeHead(status);
  res.end(out);
  return status;
}

/** Client address: X-Real-IP / X-Forwarded-For are trusted only from the local nginx (loopback peer). */
export function clientIp(req: IncomingMessage): string {
  const remote = req.socket.remoteAddress ?? '';
  const fromLoopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  let ip = remote;
  if (fromLoopback) {
    const real = headerValue(req.headers['x-real-ip'])?.trim();
    const xff = headerValue(req.headers['x-forwarded-for']);
    const last = xff?.split(',').pop()?.trim();
    if (real && isIP(real)) ip = real;
    else if (last && isIP(last)) ip = last;
  }
  return ipKey(ip || 'unknown');
}

function headerValue(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v.join(',') : v;
}

/** IPv4 as is; IPv6 reduced to its /64 so one host cannot rotate through addresses of its own prefix. */
export function ipKey(ip: string): string {
  const v4mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4mapped) return v4mapped[1];
  if (isIP(ip) !== 6) return ip;
  const [head, tail = ''] = ip.toLowerCase().split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const full = ip.includes('::') ? [...h, ...Array(8 - h.length - t.length).fill('0'), ...t] : h;
  return full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}
