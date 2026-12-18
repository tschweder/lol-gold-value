// HTTP behaviour and the access gate, against the mock Riot API.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { authed, basic, fixtures, get, startApi, startMockRiot, tempDir, testEnv, type MockRiot, type TestApi } from './helpers.ts';

const player = () => fixtures().find((f) => f.id === 'NA1_5625991781')!.participants[0];

describe('private mode (basic auth on)', () => {
  let mock: MockRiot;
  let t: TestApi;
  let tmp: ReturnType<typeof tempDir>;
  before(async () => {
    mock = await startMockRiot();
    tmp = tempDir();
    t = await startApi(testEnv(mock.base, tmp.dir));
  });
  after(async () => {
    await t?.close();
    await mock?.close();
    tmp?.cleanup();
  });

  test('health is public, has no secrets, and is no-store', async () => {
    const r = await get(`${t.url}/api/health`);
    assert.equal(r.status, 200);
    assert.equal(r.json.ok, true);
    assert.equal(r.json.keyConfigured, true);
    assert.equal(r.json.keyType, 'development');
    assert.equal(r.json.accessMode, 'private');
    assert.ok(r.json.rateLimit.regions.europe);
    assert.equal(r.headers['cache-control'], 'no-store');
    assert.equal(r.headers['x-content-type-options'], 'nosniff');
    assert.ok(!r.text.includes('RGAPI'));
    assert.ok(!r.text.includes('scrypt'));
  });

  test('data endpoints need credentials; 401 has no browser-prompting Basic challenge', async () => {
    const r = await get(`${t.url}/api/match/NA1_5625991781`);
    assert.equal(r.status, 401);
    assert.equal(r.json.error.code, 'unauthorized');
    assert.match(String(r.headers['www-authenticate']), /^X-Basic realm=/);
    assert.equal(r.headers['cache-control'], 'no-store');
    assert.equal(mock.calls.length, 0);
  });

  test('/api/login sends the real Basic challenge and accepts the credentials', async () => {
    const r = await get(`${t.url}/api/login`);
    assert.equal(r.status, 401);
    assert.match(String(r.headers['www-authenticate']), /^Basic realm="Gold Value private beta"/);
    const ok = await authed(`${t.url}/api/login`);
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.json, { ok: true, accessMode: 'private' });
  });

  test('wrong user or password is refused', async () => {
    for (const h of [basic('owner', 'wrong password!!'), basic('other', 'correct horse battery staple'), 'Basic !!!', 'Bearer x']) {
      const r = await get(`${t.url}/api/login`, { Authorization: h, 'X-Real-IP': '198.51.100.77' });
      assert.equal(r.status, 401, h);
    }
  });

  test('repeated failed sign-ins from one address are throttled', async () => {
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await get(`${t.url}/api/login`, { Authorization: basic('x', 'y'), 'X-Real-IP': '198.51.100.99' })).status;
    assert.equal(last, 429);
    // another address is unaffected
    assert.equal((await authed(`${t.url}/api/login`, { 'X-Real-IP': '198.51.100.100' })).status, 200);
  });

  test('account → { puuid, gameName, tagLine, platform }', async () => {
    const p = player();
    const r = await authed(`${t.url}/api/account/NA1/${encodeURIComponent(p.gameName)}/${encodeURIComponent(p.tagLine)}`);
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.json, { puuid: p.puuid, gameName: p.gameName, tagLine: p.tagLine, platform: 'na1' });
    assert.equal(r.headers['cache-control'], 'private, max-age=300');
    const call = mock.calls.at(-1)!;
    assert.equal(call.region, 'americas');
    assert.equal(call.path, `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(p.gameName)}/${encodeURIComponent(p.tagLine)}`);
  });

  test('account lookups for EU / SEA platforms use europe / asia', async () => {
    const before = mock.calls.length;
    await authed(`${t.url}/api/account/euw1/Nobody%20Here/EUW`);
    await authed(`${t.url}/api/account/oc1/Nobody%20There/OCE`);
    assert.deepEqual(mock.calls.slice(before).map((c) => c.region), ['europe', 'asia']);
  });

  test('unknown Riot ID → 404 account_not_found (and negatively cached)', async () => {
    const r = await authed(`${t.url}/api/account/na1/Nobody%20Home/NA1`);
    assert.equal(r.status, 404);
    assert.equal(r.json.error.code, 'account_not_found');
    assert.equal(r.headers['cache-control'], 'no-store');
    const n = mock.calls.length;
    assert.equal((await authed(`${t.url}/api/account/na1/nobody%20home/na1`)).status, 404);
    assert.equal(mock.calls.length, n, 'second lookup served from the negative cache');
  });

  test('matches: SR queues merged newest first, paging, queue filter', async () => {
    const p = player();
    const r = await authed(`${t.url}/api/matches/na1/${p.puuid}`);
    assert.equal(r.status, 200, r.text);
    assert.deepEqual(r.json, { ids: ['NA1_5625991781'] });
    assert.equal(r.headers['cache-control'], 'private, max-age=60');
    const idCalls = mock.calls.filter((c) => c.path.includes('/by-puuid/'));
    assert.deepEqual(idCalls.map((c) => Number(c.query.queue)).sort(), [400, 420, 430, 440, 480, 490]);
    assert.ok(idCalls.every((c) => c.region === 'americas' && c.query.count === '100' && c.query.start === '0'));
    // ARAM variant (queue 450) shares players with fixture 0 but must never be listed
    const f0 = fixtures()[0];
    const r2 = await authed(`${t.url}/api/matches/na1/${f0.participants[0].puuid}`);
    assert.ok(!r2.json.ids.includes('NA1_1000'));
    // single queue
    const r3 = await authed(`${t.url}/api/matches/na1/${p.puuid}?queue=420&count=5`);
    assert.deepEqual(r3.json, { ids: ['NA1_5625991781'] });
    const r4 = await authed(`${t.url}/api/matches/na1/${p.puuid}?queue=440`);
    assert.deepEqual(r4.json, { ids: [] });
  });

  test('matches: deep pages fetch further Riot pages only when needed; second page is served from cache', async () => {
    const p = player();
    const extra = Array.from({ length: 130 }, (_, i) => `NA1_${9_000_000_000 - i}`);
    mock.extraIds.set(400, extra);
    const n = mock.calls.length;
    const page1 = await authed(`${t.url}/api/matches/euw1/${p.puuid}?count=20`); // europe: fresh cache keys
    assert.deepEqual(page1.json.ids, extra.slice(0, 20));
    const firstCalls = mock.calls.length - n;
    assert.equal(firstCalls, 6); // one page of 100 per queue
    const page2 = await authed(`${t.url}/api/matches/euw1/${p.puuid}?start=20&count=20`);
    assert.deepEqual(page2.json.ids, extra.slice(20, 40));
    assert.equal(page2.headers['x-cache'], 'hit');
    assert.equal(mock.calls.length - n, 6);
    const page6 = await authed(`${t.url}/api/matches/euw1/${p.puuid}?start=100&count=20`);
    assert.deepEqual(page6.json.ids, extra.slice(100, 120));
    assert.equal(mock.calls.length - n, 7); // only queue 400 had a full first page
    assert.equal(mock.calls.at(-1)!.query.start, '100');
    mock.extraIds.clear();
  });

  test('match: { match, timeline, fetchedAt }, routed by prefix, cached gzipped on disk', async () => {
    const f = fixtures()[1];
    const r = await authed(`${t.url}/api/match/${f.id}`, { 'Accept-Encoding': 'gzip' });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.headers['content-encoding'], 'gzip');
    assert.equal(r.headers['vary'], 'Accept-Encoding');
    assert.equal(r.headers['cache-control'], 'private, max-age=2592000, immutable');
    assert.equal(r.headers['content-type'], 'application/json; charset=utf-8');
    assert.equal(r.headers['x-cache'], 'miss');
    assert.deepEqual(Object.keys(r.json), ['match', 'timeline', 'fetchedAt']);
    assert.deepEqual(r.json.match, JSON.parse(f.match.toString()));
    assert.deepEqual(r.json.timeline, JSON.parse(f.timeline.toString()));
    assert.ok(!Number.isNaN(Date.parse(r.json.fetchedAt)));
    assert.ok(existsSync(join(tmp.dir, 'matches', `${f.id}.match.json.gz`)));
    assert.ok(existsSync(join(tmp.dir, 'matches', `${f.id}.timeline.json.gz`)));
    const calls = mock.calls.filter((c) => c.path.includes(f.id));
    assert.deepEqual(calls.map((c) => [c.region, c.path]).sort(), [
      ['americas', `/lol/match/v5/matches/${f.id}`],
      ['americas', `/lol/match/v5/matches/${f.id}/timeline`],
    ]);
    // identity encoding when gzip is not accepted
    const plain = await authed(`${t.url}/api/match/${f.id}`);
    assert.equal(plain.headers['content-encoding'], undefined);
    assert.equal(plain.headers['x-cache'], 'hit');
    assert.equal(plain.json.fetchedAt, r.json.fetchedAt);
  });

  test('match ?timeline=0 returns the match only, and the timeline is fetched later on demand', async () => {
    const f = fixtures()[2];
    const r = await authed(`${t.url}/api/match/${f.id}?timeline=0`);
    assert.equal(r.status, 200);
    assert.equal(r.json.timeline, null);
    assert.equal(mock.calls.filter((c) => c.path.endsWith(`${f.id}/timeline`)).length, 0);
    const full = await authed(`${t.url}/api/match/${f.id}`);
    assert.ok(full.json.timeline.info.frames.length > 0);
    assert.equal(mock.calls.filter((c) => c.path.endsWith(f.id)).length, 1);
    assert.equal(mock.calls.filter((c) => c.path.endsWith(`${f.id}/timeline`)).length, 1);
  });

  test('non-Summoner\'s Rift match → 422 unsupported_queue, never stored', async () => {
    const r = await authed(`${t.url}/api/match/NA1_1000`);
    assert.equal(r.status, 422);
    assert.equal(r.json.error.code, 'unsupported_queue');
    assert.ok(!existsSync(join(tmp.dir, 'matches', 'NA1_1000.match.json.gz')));
    assert.ok(!existsSync(join(tmp.dir, 'matches', 'NA1_1000.timeline.json.gz')));
  });

  test('unknown match → 404 match_not_found', async () => {
    const r = await authed(`${t.url}/api/match/EUW1_123`);
    assert.equal(r.status, 404);
    assert.equal(r.json.error.code, 'match_not_found');
    assert.equal(mock.calls.at(-1)!.region, 'europe');
  });

  test('bad input → 400 before any Riot call; traversal impossible', async () => {
    const n = mock.calls.length;
    const bad = [
      '/api/match/na1_123',
      '/api/match/XX1_123',
      '/api/match/NA1_1%2F..%2F..%2Fetc%2Fpasswd',
      '/api/match/..%2F..%2Fetc%2Fpasswd',
      '/api/match/NA1_1?timeline=2',
      '/api/match/NA1_1?x=1',
      '/api/match/%E0%A4%A',
      '/api/matches/na1/short',
      '/api/matches/euw/' + 'a'.repeat(78),
      '/api/matches/na1/' + 'a'.repeat(78) + '?count=21',
      '/api/matches/na1/' + 'a'.repeat(78) + '?queue=450',
      '/api/account/na1/a%2Fb/NA1',
      '/api/account/na1/ok/TOOLONG',
      '/api/account/xx/ok/NA1',
      '/api/account/na1/ok/NA1?x=1',
    ];
    for (const path of bad) {
      const r = await authed(t.url + path);
      assert.equal(r.status, 400, `${path} → ${r.status} ${r.text}`);
      assert.equal(r.json.error.code, 'bad_request');
      assert.equal(r.headers['cache-control'], 'no-store');
    }
    assert.equal(mock.calls.length, n);
    const files = readdirSync(join(tmp.dir, 'matches'));
    assert.ok(files.every((f) => /^[A-Z0-9]+_[0-9]+\.(match|timeline)\.json\.gz$/.test(f)), files.join(','));
  });

  test('unknown paths → 404; non-GET → 405; bodies → 400', async () => {
    for (const path of ['/api/', '/api/nope', '/api/match', '/api/match/NA1_1/extra', '/api//health', '/other', '/api/health/']) {
      const r = await authed(t.url + path);
      assert.equal(r.status, 404, path);
      assert.equal(r.json.error.code, 'not_found');
    }
    for (const m of ['POST', 'PUT', 'DELETE', 'PATCH', 'HEAD', 'OPTIONS']) {
      const r = await get(`${t.url}/api/health`, { Authorization: basic() }, m);
      assert.equal(r.status, 405, m);
      assert.equal(r.headers['allow'], 'GET');
    }
    const withBody = await get(`${t.url}/api/health`, { 'Content-Length': '0', 'Transfer-Encoding': 'chunked' });
    assert.equal(withBody.status, 400);
  });

  test('security headers on every API response', async () => {
    for (const path of ['/api/health', '/api/nope', '/api/match/NA1_5625991781']) {
      const r = await get(t.url + path);
      assert.equal(r.headers['x-content-type-options'], 'nosniff', path);
      assert.equal(r.headers['x-frame-options'], 'DENY');
      assert.equal(r.headers['content-security-policy'], "default-src 'none'; frame-ancestors 'none'");
      assert.equal(r.headers['referrer-policy'], 'no-referrer');
    }
  });

  test('per-client limit uses X-Real-IP from loopback (nginx)', async () => {
    const t2 = await startApi(testEnv(mock.base, tmp.dir, { CLIENT_RATE_LIMIT: '3:60' }));
    try {
      const statuses = [];
      for (let i = 0; i < 4; i++) statuses.push((await get(`${t2.url}/api/health`, { 'X-Real-IP': '203.0.113.1' })).status);
      assert.deepEqual(statuses, [200, 200, 200, 429]);
      const limited = await get(`${t2.url}/api/health`, { 'X-Real-IP': '203.0.113.1' });
      assert.equal(limited.json.error.code, 'client_rate_limited');
      assert.ok(Number(limited.headers['retry-after']) >= 1);
      assert.equal((await get(`${t2.url}/api/health`, { 'X-Real-IP': '203.0.113.2' })).status, 200);
    } finally {
      await t2.close();
    }
  });

  test('per-client upstream limit counts only cache misses', async () => {
    const t3 = await startApi(testEnv(mock.base, tmp.dir, { CLIENT_UPSTREAM_LIMIT: '1:60' }));
    try {
      const ip = { 'X-Real-IP': '203.0.113.50' };
      const cachedId = fixtures()[1].id; // already on disk from an earlier test
      for (let i = 0; i < 3; i++) assert.equal((await authed(`${t3.url}/api/match/${cachedId}`, ip)).status, 200);
      assert.equal((await authed(`${t3.url}/api/account/na1/Somebody%20New/NA1`, ip)).status, 404); // 1st miss: allowed
      const r = await authed(`${t3.url}/api/account/na1/Somebody%20Else/NA1`, ip); // 2nd miss: limited
      assert.equal(r.status, 429);
      assert.equal(r.json.error.code, 'client_rate_limited');
    } finally {
      await t3.close();
    }
  });
});

describe('public mode (basic auth off)', () => {
  test('no credentials needed; health reports public', async () => {
    const mock = await startMockRiot();
    const tmp = tempDir();
    const t = await startApi(testEnv(mock.base, tmp.dir, { ACCESS_MODE: 'public', RIOT_KEY_TYPE: 'production', BASIC_AUTH_USER: '', BASIC_AUTH_PASS_HASH: '' }));
    try {
      const h = await get(`${t.url}/api/health`);
      assert.equal(h.json.accessMode, 'public');
      assert.equal(h.json.keyType, 'production');
      const r = await get(`${t.url}/api/match/NA1_5625991781`);
      assert.equal(r.status, 200);
      assert.equal(r.json.match.metadata.matchId, 'NA1_5625991781');
      assert.equal((await get(`${t.url}/api/login`)).status, 200);
    } finally {
      await t.close();
      await mock.close();
      tmp.cleanup();
    }
  });
});
