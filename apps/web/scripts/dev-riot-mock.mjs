// DEVELOPMENT AND TEST ONLY — never imported by src/, never bundled, never copied to public/ or dist/.
//
// Answers the match-analysis API (docs/SPEC-match.md §1) from the Riot fixtures in data/fixtures/riot/. Those
// files are REAL players' match records: every Riot ID and PUUID is replaced here before anything leaves this
// module (players become "Player 1"…"Player 10", the searched player "Tester#DEV").
//
// Used by the Vite dev server (vite.config.ts, `apply: 'serve'`) and by the e2e run (route interception in
// e2e/flows.cjs). Special Riot IDs produce the error states:
//   Private#… → 401 (private beta)     Expired#… → 503 (key rejected)    Busy#… → 429 once, then fine
//   Nobody#…  → 404 (unknown Riot ID)  Aram#…    → an account without Summoner's Rift games
// Any other Riot ID resolves to the tester, whose games are the three fixtures plus anonymised clones of them
// (other champions of the same games, older dates) so that "load more" has something to load.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const FIXTURE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data/fixtures/riot');

/** Match ids of the fixture files (used by the build's leak check as well). */
export function fixtureIds() {
  if (!existsSync(FIXTURE_DIR)) return [];
  return readdirSync(FIXTURE_DIR).filter((f) => f.endsWith('.match.json')).map((f) => f.replace(/\.match\.json$/, '')).sort();
}

/** Which participant the tester "is" in each real fixture (one with item actives where there is one). */
const FOCUS = { NA1_5625991781: 3, NA1_5620153301: 1, NA1_5327776887: 1 };
const ME = 'mock-puuid-tester';
const DAY = 86_400_000;

const raw = new Map();
function loadFixture(id) {
  if (!raw.has(id)) {
    const read = (kind) => JSON.parse(readFileSync(path.join(FIXTURE_DIR, `${id}.${kind}.json`), 'utf8'));
    raw.set(id, { match: read('match'), timeline: read('timeline') });
  }
  return raw.get(id);
}

/** The tester's game list: k < n are the fixtures, the rest clones (`<PLATFORM>_80000000kk`). */
function gameList(total) {
  const ids = fixtureIds();
  // Newest first, like Riot's list.
  ids.sort((a, b) => loadFixture(b).match.info.gameCreation - loadFixture(a).match.info.gameCreation);
  const out = [];
  for (let k = 0; k < total && ids.length; k++) {
    const base = ids[k % ids.length];
    const focus = k < ids.length ? FOCUS[base] ?? 1 : ((((FOCUS[base] ?? 1) - 1 + 3 * Math.floor(k / ids.length)) % 10) + 1);
    const id = k < ids.length ? base : `${base.split('_')[0]}_${8000000000 + k}`;
    out.push({ id, base, focus, shiftDays: k < ids.length ? 0 : 1 + Math.floor(k / ids.length) * 2 });
  }
  const created = (g) => loadFixture(g.base).match.info.gameCreation - g.shiftDays * DAY;
  return out.sort((a, b) => created(b) - created(a));
}

function anonymise(entry) {
  const { match, timeline } = structuredClone(loadFixture(entry.base));
  const puuidOf = (pid) => (pid === entry.focus ? ME : `mock-puuid-${pid}`);
  for (const p of match.info.participants) {
    const me = p.participantId === entry.focus;
    p.puuid = puuidOf(p.participantId);
    p.riotIdGameName = me ? 'Tester' : `Player ${p.participantId}`;
    p.riotIdTagline = 'DEV';
    p.summonerName = '';
    p.summonerId = '';
    p.profileIcon = 0;
    p.summonerLevel = 0;
  }
  match.metadata.participants = match.info.participants.map((p) => p.puuid);
  timeline.metadata.participants = match.metadata.participants;
  for (const p of timeline.info.participants ?? []) p.puuid = puuidOf(p.participantId);
  if (entry.id !== entry.base) {
    match.metadata.matchId = entry.id;
    timeline.metadata.matchId = entry.id;
    const shift = entry.shiftDays * DAY;
    for (const k of ['gameCreation', 'gameStartTimestamp', 'gameEndTimestamp']) if (typeof match.info[k] === 'number') match.info[k] -= shift;
  }
  return { match, timeline };
}

const err = (status, code, message, headers = {}) => ({ status, headers, body: { error: { code, message } } });
// As apps/api: data endpoints challenge with X-Basic (no browser dialog); /api/login sends the real Basic challenge.
const unauthorized = () => err(401, 'unauthorized', 'This API is in private beta.', { 'WWW-Authenticate': 'X-Basic realm="Gold Value match API"' });

/** The games-list row (SPEC-match §1 `/api/match/:id/summary`), built from the anonymised match detail. */
function summaryOf(match) {
  const i = match.info;
  const num = (v) => (typeof v === 'number' ? v : 0);
  const str = (v) => (typeof v === 'string' ? v : '');
  return {
    matchId: match.metadata.matchId, gameVersion: i.gameVersion, queueId: i.queueId, gameCreation: i.gameCreation, gameDuration: i.gameDuration,
    participants: i.participants.map((p) => ({
      participantId: p.participantId, puuid: str(p.puuid), riotIdGameName: str(p.riotIdGameName), riotIdTagline: str(p.riotIdTagline),
      championName: str(p.championName), championId: num(p.championId), teamId: num(p.teamId), win: !!p.win,
      kills: num(p.kills), deaths: num(p.deaths), assists: num(p.assists), totalMinionsKilled: num(p.totalMinionsKilled), neutralMinionsKilled: num(p.neutralMinionsKilled),
      item0: num(p.item0), item1: num(p.item1), item2: num(p.item2), item3: num(p.item3), item4: num(p.item4), item5: num(p.item5), item6: num(p.item6),
      totalDamageDealtToChampions: num(p.totalDamageDealtToChampions), totalDamageTaken: num(p.totalDamageTaken), goldEarned: num(p.goldEarned),
    })),
  };
}
const ok = (body) => ({ status: 200, headers: {}, body });

/**
 * Creates a stateless-enough handler: `handle(method, pathname, searchParams) → { status, headers, body }`.
 * `opts.mode` forces a state, for tests: 'private' (every data request 401), 'gate' (401 until /api/login was
 * requested — the owner signing in), 'expired' (key rejected: data 503, health keyStatus 'rejected'), 'busy' (429).
 */
export function createMockApi(opts = {}) {
  const total = opts.total ?? 23;
  const busySeen = new Set();
  let signedIn = false;
  const list = () => gameList(total);
  return function handle(method, pathname, query = new URLSearchParams()) {
    if (method !== 'GET') return err(405, 'method_not_allowed', 'Only GET is supported.');
    const parts = pathname.replace(/^\/api\/?/, '').split('/').map((s) => decodeURIComponent(s));
    const mode = typeof opts.mode === 'function' ? opts.mode() : opts.mode;
    // public in every mode
    if (parts[0] === 'health') return ok({ ok: true, keyConfigured: true, keyType: 'development', keyStatus: mode === 'expired' ? 'rejected' : 'ok', accessMode: 'private', rateLimit: { mock: true } });
    if (parts[0] === 'login') { signedIn = true; return ok({ ok: true, accessMode: 'private' }); }
    if (mode === 'private' || (mode === 'gate' && !signedIn)) return unauthorized();
    if (mode === 'expired') return err(503, 'key_rejected', 'The Riot API key was rejected (expired).');
    if (mode === 'busy') return err(429, 'riot_busy', 'Riot is busy, try again shortly.', { 'Retry-After': '2' });

    if (parts[0] === 'account' && parts.length === 4) {
      const [, platform, gameName, tagLine] = parts;
      const n = gameName.trim().toLowerCase();
      if (n === 'private') return unauthorized();
      if (n === 'expired') return err(503, 'key_rejected', 'The Riot API key was rejected (expired).');
      if (n === 'busy' && !busySeen.has(`${n}#${tagLine}`)) { busySeen.add(`${n}#${tagLine}`); return err(429, 'riot_busy', 'Riot is busy, try again shortly.', { 'Retry-After': '2' }); }
      if (n === 'nobody') return err(404, 'account_not_found', 'No account with this Riot ID.');
      return ok({ puuid: n === 'aram' ? 'mock-puuid-aram' : ME, gameName, tagLine, platform: platform.toLowerCase() });
    }

    if (parts[0] === 'matches' && parts.length === 3) {
      if (parts[2] === 'mock-puuid-aram') return ok({ ids: [] });
      if (parts[2] !== ME) return ok({ ids: [] });
      const start = Math.max(0, Number(query.get('start') ?? 0) || 0);
      const count = Math.min(100, Math.max(0, Number(query.get('count') ?? 20) || 20));
      return ok({ ids: list().slice(start, start + count).map((g) => g.id) });
    }

    if (parts[0] === 'match' && (parts.length === 2 || (parts.length === 3 && parts[2] === 'summary'))) {
      const entry = list().find((g) => g.id === parts[1]) ?? fixtureIds().filter((id) => id === parts[1]).map((id) => ({ id, base: id, focus: FOCUS[id] ?? 1, shiftDays: 0 }))[0];
      if (!entry) return err(404, 'match_not_found', 'No match with this id.');
      const { match, timeline } = anonymise(entry);
      if (parts[2] === 'summary') return ok(summaryOf(match));
      return ok({ match, timeline: query.get('timeline') === '0' ? null : timeline, fetchedAt: new Date().toISOString() });
    }
    return err(404, 'not_found', 'Unknown endpoint.');
  };
}

/** Vite plugin: the mock on the dev server only (`vite`), never in `vite build` or `vite preview`. */
export function devRiotMock() {
  return {
    name: 'gold-value:dev-riot-mock',
    apply: 'serve',
    configureServer(server) {
      if (process.env.GV_API === 'proxy') return; // talk to apps/api through server.proxy instead
      const handle = createMockApi();
      server.middlewares.use('/api', (req, res) => {
        const url = new URL(req.url ?? '/', 'http://dev');
        const r = handle(req.method ?? 'GET', `/api${url.pathname}`, url.searchParams);
        res.statusCode = r.status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
        // A little latency so loading states are visible in development.
        setTimeout(() => res.end(JSON.stringify(r.body)), url.pathname.startsWith('/match/') ? 250 : 120);
      });
      server.config.logger.info('  ➜  /api/* answered by the dev Riot mock (anonymised fixtures). GV_API=proxy uses apps/api on :3300.');
    },
  };
}
