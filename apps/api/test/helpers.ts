// Test helpers: a local mock of Riot's Account-V1 / Match-V5 that serves the fixtures in place (read from
// data/fixtures/riot at runtime; nothing is copied), config/logger builders, and a raw HTTP client.

import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { loadConfig, type Config } from '../src/config.ts';
import { createLogger, createRedactor, type Logger } from '../src/log.ts';
import { createApi, type Api } from '../src/server.ts';

export const FIXTURES = resolve(import.meta.dirname, '../../../data/fixtures/riot');
export const FAKE_KEY = 'RGAPI-00000000-1111-2222-3333-444444444444';
export const TEST_USER = 'owner';
export const TEST_PASS = 'correct horse battery staple';
// scrypt hash of TEST_PASS (N=16384, r=8, p=1), generated once with `node src/cli.ts hash-password`.
export const TEST_PASS_HASH = 'scrypt$16384$8$1$CYOemiRnNg6g6o8pbl0fyg==$rCrfmIbpHOKFNcEPvZwhsLe1nc1KqVuDyPojQOTtKnM=';

export interface FixtureMatch {
  id: string;
  match: Buffer;
  timeline: Buffer;
  queueId: number;
  participants: { puuid: string; gameName: string; tagLine: string }[];
}

let fixtureCache: FixtureMatch[] | null = null;
export function fixtures(): FixtureMatch[] {
  if (fixtureCache) return fixtureCache;
  fixtureCache = readdirSync(FIXTURES)
    .filter((f) => f.endsWith('.match.json'))
    .map((f) => {
      const id = f.replace('.match.json', '');
      const match = readFileSync(join(FIXTURES, f));
      const timeline = readFileSync(join(FIXTURES, `${id}.timeline.json`));
      const m = JSON.parse(match.toString()) as {
        info: { queueId: number; participants: { puuid: string; riotIdGameName: string; riotIdTagline: string }[] };
      };
      return {
        id,
        match,
        timeline,
        queueId: m.info.queueId,
        participants: m.info.participants.map((p) => ({ puuid: p.puuid, gameName: p.riotIdGameName, tagLine: p.riotIdTagline })),
      };
    });
  return fixtureCache;
}

/** A fixture match re-labelled as an ARAM game under another id (in memory only). */
function aramVariant(): FixtureMatch {
  const base = fixtures()[0];
  const id = 'NA1_1000';
  const m = JSON.parse(base.match.toString());
  m.metadata.matchId = id;
  m.info.queueId = 450;
  const t = JSON.parse(base.timeline.toString());
  t.metadata.matchId = id;
  return { ...base, id, queueId: 450, match: Buffer.from(JSON.stringify(m)), timeline: Buffer.from(JSON.stringify(t)) };
}

export interface MockCall {
  region: string;
  path: string;
  method: string;
  query: Record<string, string>;
  token: string | undefined;
}

export type Override = (call: MockCall, res: ServerResponse) => boolean | Promise<boolean>;

export interface MockRiot {
  base: string;
  calls: MockCall[];
  override: Override | null;
  delayMs: number;
  /** Extra ids returned by the ids endpoint per queue, newest first (for paging tests). */
  extraIds: Map<number, string[]>;
  close(): Promise<void>;
}

export async function startMockRiot(expectedKey = FAKE_KEY): Promise<MockRiot> {
  const all = [...fixtures(), aramVariant()];
  const byId = new Map(all.map((f) => [f.id, f]));
  const accounts = new Map<string, { puuid: string; gameName: string; tagLine: string }>();
  for (const f of fixtures()) for (const p of f.participants) accounts.set(`${p.gameName}#${p.tagLine}`.toLowerCase(), p);

  const mock: MockRiot = {
    base: '',
    calls: [],
    override: null,
    delayMs: 0,
    extraIds: new Map(),
    close: async () => {},
  };

  const json = (res: ServerResponse, status: number, body: unknown) => {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
    res.writeHead(status, { 'Content-Type': 'application/json;charset=utf-8', 'Content-Length': buf.length });
    res.end(buf);
  };
  const status = (res: ServerResponse, code: number, message: string) => json(res, code, { status: { message, status_code: code } });

  const server: Server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://mock');
    const [, region, ...rest] = url.pathname.split('/');
    const call: MockCall = {
      region,
      path: '/' + rest.join('/'),
      method: req.method ?? 'GET',
      query: Object.fromEntries(url.searchParams),
      token: req.headers['x-riot-token'] as string | undefined,
    };
    mock.calls.push(call);
    if (mock.delayMs) await new Promise((r) => setTimeout(r, mock.delayMs));
    if (mock.override && (await mock.override(call, res))) return;
    if (!call.token) return status(res, 401, 'Unauthorized');
    if (call.token !== expectedKey) return status(res, 403, 'Forbidden');
    let m: RegExpExecArray | null;
    if ((m = /^\/riot\/account\/v1\/accounts\/by-riot-id\/([^/]+)\/([^/]+)$/.exec(call.path))) {
      const a = accounts.get(`${decodeURIComponent(m[1])}#${decodeURIComponent(m[2])}`.toLowerCase());
      return a ? json(res, 200, a) : status(res, 404, 'Data not found - No results found for player with riot id');
    }
    if ((m = /^\/lol\/match\/v5\/matches\/by-puuid\/([^/]+)\/ids$/.exec(call.path))) {
      const puuid = decodeURIComponent(m[1]);
      const queue = call.query.queue ? Number(call.query.queue) : null;
      const start = Number(call.query.start ?? 0);
      const count = Number(call.query.count ?? 20);
      const ids = all
        .filter((f) => f.participants.some((p) => p.puuid === puuid) && (queue === null || f.queueId === queue))
        .map((f) => f.id);
      const extra = queue !== null ? (mock.extraIds.get(queue) ?? []) : [];
      const list = [...extra, ...ids.sort((a, b) => Number(b.split('_')[1]) - Number(a.split('_')[1]))];
      return json(res, 200, list.slice(start, start + count));
    }
    if ((m = /^\/lol\/match\/v5\/matches\/([^/]+)(\/timeline)?$/.exec(call.path))) {
      const f = byId.get(decodeURIComponent(m[1]));
      if (!f) return status(res, 404, 'Data not found - match file not found');
      return json(res, 200, m[2] ? f.timeline : f.match);
    }
    return status(res, 404, 'Not found');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  mock.base = `http://127.0.0.1:${port}/{region}`;
  mock.close = () =>
    new Promise<void>((r) => {
      server.closeAllConnections();
      server.close(() => r());
    });
  return mock;
}

export function tempDir(): { dir: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'gv-api-test-'));
  return { dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

export function testEnv(base: string, cacheDir: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    RIOT_API_KEY: FAKE_KEY,
    RIOT_KEY_TYPE: 'development',
    ACCESS_MODE: 'private',
    BASIC_AUTH_USER: TEST_USER,
    BASIC_AUTH_PASS_HASH: TEST_PASS_HASH,
    CACHE_DIR: cacheDir,
    PORT: '0',
    RIOT_BASE_URL: base,
    RIOT_RATE_LIMIT: '100:1',
    CLIENT_RATE_LIMIT: '1000:60',
    CLIENT_UPSTREAM_LIMIT: '1000:60',
    ...extra,
  };
}

export interface TestApi {
  api: Api;
  url: string;
  logs: string[];
  config: Config;
  close(): Promise<void>;
}

export async function startApi(env: Record<string, string>, opts: { now?: () => number; mutate?: (c: Config) => void } = {}): Promise<TestApi> {
  const config = loadConfig(env);
  opts.mutate?.(config);
  const logs: string[] = [];
  const log: Logger = createLogger({ redact: createRedactor([config.riotApiKey, config.basicAuthPassHash]), sink: (l) => logs.push(l), level: 'debug' });
  const api = createApi(config, log, { now: opts.now });
  const { port } = await api.listen();
  return { api, url: `http://127.0.0.1:${port}`, logs, config, close: () => api.close(100) };
}

export interface RawResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  raw: Buffer;
  /** Body after gunzip (if Content-Encoding: gzip). */
  body: Buffer;
  text: string;
  json: any;
}

export function basic(user = TEST_USER, pass = TEST_PASS): string {
  return 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
}

export function get(url: string, headers: Record<string, string> = {}, method = 'GET'): Promise<RawResponse> {
  return new Promise((resolvePromise, reject) => {
    const req = request(url, { method, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks);
        const body = res.headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw;
        const text = body.toString('utf8');
        let json: unknown = undefined;
        try {
          json = JSON.parse(text);
        } catch {
          /* not json */
        }
        resolvePromise({ status: res.statusCode ?? 0, headers: res.headers, raw, body, text, json });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

/** GET with the test credentials. */
export function authed(url: string, headers: Record<string, string> = {}): Promise<RawResponse> {
  return get(url, { Authorization: basic(), ...headers });
}
