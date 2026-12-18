// Cache hit/miss, request coalescing, in-memory TTLs, disk store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { Flights, MatchStore, TtlCache } from '../src/cache.ts';
import { authed, fixtures, startApi, startMockRiot, tempDir, testEnv } from './helpers.ts';

test('two visitors asking for the same uncached match share one upstream call', async () => {
  const mock = await startMockRiot();
  const tmp = tempDir();
  const t = await startApi(testEnv(mock.base, tmp.dir));
  try {
    mock.delayMs = 150;
    const f = fixtures()[0];
    const results = await Promise.all([
      authed(`${t.url}/api/match/${f.id}`, { 'X-Real-IP': '198.51.100.1' }),
      authed(`${t.url}/api/match/${f.id}`, { 'X-Real-IP': '198.51.100.2' }),
      authed(`${t.url}/api/match/${f.id}`, { 'X-Real-IP': '198.51.100.3' }),
    ]);
    assert.deepEqual(results.map((r) => r.status), [200, 200, 200]);
    assert.deepEqual(results.map((r) => r.headers['x-cache']).sort(), ['miss', 'shared', 'shared']);
    assert.equal(mock.calls.filter((c) => c.path === `/lol/match/v5/matches/${f.id}`).length, 1);
    assert.equal(mock.calls.filter((c) => c.path === `/lol/match/v5/matches/${f.id}/timeline`).length, 1);
    assert.ok(results.every((r) => r.text === results[0].text));
    // hit: no further upstream calls
    mock.delayMs = 0;
    const n = mock.calls.length;
    const hit = await authed(`${t.url}/api/match/${f.id}`);
    assert.equal(hit.headers['x-cache'], 'hit');
    assert.equal(mock.calls.length, n);
    // stored gzipped, byte-identical to Riot's body
    const gz = readFileSync(join(tmp.dir, 'matches', `${f.id}.timeline.json.gz`));
    assert.equal(gz[0], 0x1f);
    assert.equal(gz[1], 0x8b);
    assert.ok(gunzipSync(gz).equals(f.timeline));
    assert.equal(statSync(join(tmp.dir, 'matches', `${f.id}.match.json.gz`)).mode & 0o777, 0o640);
  } finally {
    await t.close();
    await mock.close();
    tmp.cleanup();
  }
});

test('coalescing also applies to account lookups and id lists', async () => {
  const mock = await startMockRiot();
  const tmp = tempDir();
  const t = await startApi(testEnv(mock.base, tmp.dir));
  try {
    mock.delayMs = 100;
    const p = fixtures()[0].participants[3];
    const accountUrl = `${t.url}/api/account/na1/${encodeURIComponent(p.gameName)}/${encodeURIComponent(p.tagLine)}`;
    const [a, b] = await Promise.all([authed(accountUrl), authed(accountUrl)]);
    assert.equal(a.json.puuid, p.puuid);
    assert.equal(b.json.puuid, p.puuid);
    assert.equal(mock.calls.filter((c) => c.path.startsWith('/riot/account')).length, 1);
    const idsUrl = `${t.url}/api/matches/na1/${p.puuid}`;
    await Promise.all([authed(idsUrl), authed(idsUrl)]);
    assert.equal(mock.calls.filter((c) => c.path.includes('/by-puuid/')).length, 6);
  } finally {
    await t.close();
    await mock.close();
    tmp.cleanup();
  }
});

test('account cached for 1 h, match ids for 2 min (in memory)', async () => {
  const mock = await startMockRiot();
  const tmp = tempDir();
  let now = Date.now();
  const t = await startApi(testEnv(mock.base, tmp.dir), { now: () => now });
  try {
    const p = fixtures()[1].participants[0];
    const accountUrl = `${t.url}/api/account/na1/${encodeURIComponent(p.gameName)}/${encodeURIComponent(p.tagLine)}`;
    const idsUrl = `${t.url}/api/matches/na1/${p.puuid}?queue=420`;
    const count = (s: string) => mock.calls.filter((c) => c.path.includes(s)).length;
    await authed(accountUrl);
    await authed(idsUrl);
    assert.equal(count('/riot/account'), 1);
    assert.equal(count('/by-puuid/'), 1);
    now += 119_000;
    assert.equal((await authed(accountUrl)).headers['x-cache'], 'hit');
    assert.equal((await authed(idsUrl)).headers['x-cache'], 'hit');
    now += 2_000; // ids expired (121 s)
    assert.equal((await authed(idsUrl)).headers['x-cache'], 'miss');
    assert.equal(count('/by-puuid/'), 2);
    assert.equal(count('/riot/account'), 1);
    now += 3_600_000; // account expired
    assert.equal((await authed(accountUrl)).headers['x-cache'], 'miss');
    assert.equal(count('/riot/account'), 2);
    // Riot IDs are case-insensitive: same cache entry
    const upper = `${t.url}/api/account/na1/${encodeURIComponent(p.gameName.toUpperCase())}/${encodeURIComponent(p.tagLine.toLowerCase())}`;
    assert.equal((await authed(upper)).headers['x-cache'], 'hit');
  } finally {
    await t.close();
    await mock.close();
    tmp.cleanup();
  }
});

test('match served from disk after a restart (cache survives the process)', async () => {
  const mock = await startMockRiot();
  const tmp = tempDir();
  const f = fixtures()[2];
  let t = await startApi(testEnv(mock.base, tmp.dir));
  const first = await authed(`${t.url}/api/match/${f.id}`);
  await t.close();
  t = await startApi(testEnv(mock.base, tmp.dir));
  try {
    const n = mock.calls.length;
    const again = await authed(`${t.url}/api/match/${f.id}`);
    assert.equal(again.headers['x-cache'], 'hit');
    assert.equal(mock.calls.length, n);
    assert.equal(again.text, first.text);
  } finally {
    await t.close();
    await mock.close();
    tmp.cleanup();
  }
});

test('MatchStore: atomic write, read, corrupt file dropped, names only from valid ids', async () => {
  const tmp = tempDir();
  try {
    const store = new MatchStore(tmp.dir);
    await store.init();
    assert.equal(await store.read('NA1_1', 'match'), null);
    await store.write('NA1_1', 'match', Buffer.from('{"a":1}'));
    assert.equal((await store.read('NA1_1', 'match'))!.data.toString(), '{"a":1}');
    assert.equal(await store.has('NA1_1', 'match'), true);
    // corrupt
    const { writeFileSync } = await import('node:fs');
    writeFileSync(store.pathOf('NA1_2', 'match'), 'not gzip');
    assert.equal(await store.read('NA1_2', 'match'), null);
    assert.equal(await store.has('NA1_2', 'match'), false);
    for (const bad of ['../x', 'NA1_1/../../x', 'na1_1', '/etc/passwd', 'NA1_1\u0000']) {
      assert.throws(() => store.pathOf(bad, 'match'), bad);
    }
  } finally {
    tmp.cleanup();
  }
});

test('TtlCache expiry and cap; Flights shares one promise', async () => {
  let now = 0;
  const c = new TtlCache<number>(2, () => now);
  c.set('a', 1, 10);
  c.set('b', 2, 10);
  c.set('c', 3, 10);
  assert.equal(c.size, 2);
  assert.equal(c.get('a'), undefined);
  now = 11;
  assert.equal(c.get('b'), undefined);

  const f = new Flights();
  let calls = 0;
  const fn = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 20));
    return 42;
  };
  const p1 = f.start('k', fn);
  const p2 = f.get<number>('k')!;
  assert.equal(await p1, 42);
  assert.equal(await p2, 42);
  assert.equal(calls, 1);
  assert.equal(f.size, 0);
});
