// GET /api/match/:matchId/summary — list-row data from the match detail only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildSummary } from '../src/server.ts';
import { authed, fixtures, get, startApi, startMockRiot, tempDir, testEnv } from './helpers.ts';

const FIELDS = [
  'participantId', 'puuid', 'riotIdGameName', 'riotIdTagline', 'championName', 'championId', 'teamId', 'win',
  'kills', 'deaths', 'assists', 'totalMinionsKilled', 'neutralMinionsKilled',
  'item0', 'item1', 'item2', 'item3', 'item4', 'item5', 'item6',
  'totalDamageDealtToChampions', 'totalDamageTaken', 'goldEarned',
];

async function setup() {
  const mock = await startMockRiot();
  const tmp = tempDir();
  const t = await startApi(testEnv(mock.base, tmp.dir));
  return { mock, tmp, t, done: async () => (await t.close(), await mock.close(), tmp.cleanup()) };
}

test('summary: shape and values from the match detail; the timeline is not fetched', async () => {
  const { mock, tmp, t, done } = await setup();
  try {
    const f = fixtures().find((x) => x.id === 'NA1_5625991781')!;
    const m = JSON.parse(f.match.toString());
    const r = await authed(`${t.url}/api/match/${f.id}/summary`, { 'Accept-Encoding': 'gzip' });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.headers['cache-control'], 'private, max-age=2592000, immutable');
    assert.equal(r.headers['x-cache'], 'miss');
    assert.deepEqual(Object.keys(r.json), ['matchId', 'gameVersion', 'queueId', 'gameCreation', 'gameDuration', 'participants']);
    assert.equal(r.json.matchId, f.id);
    assert.equal(r.json.gameVersion, m.info.gameVersion);
    assert.equal(r.json.queueId, 420);
    assert.equal(r.json.gameCreation, m.info.gameCreation);
    assert.equal(r.json.gameDuration, m.info.gameDuration);
    assert.equal(r.json.participants.length, 10);
    for (const [i, p] of r.json.participants.entries()) {
      assert.deepEqual(Object.keys(p), FIELDS);
      for (const k of FIELDS) assert.equal(p[k], m.info.participants[i][k] ?? 0, `${i}.${k}`);
    }
    // ~10x smaller than the full payload
    assert.ok(r.body.length < 10_000, `summary is ${r.body.length} bytes`);
    assert.deepEqual(mock.calls.map((c) => c.path), [`/lol/match/v5/matches/${f.id}`]);
    assert.ok(existsSync(join(tmp.dir, 'matches', `${f.id}.match.json.gz`)));
    assert.ok(!existsSync(join(tmp.dir, 'matches', `${f.id}.timeline.json.gz`)));

    // second summary: memory hit, no call
    assert.equal((await authed(`${t.url}/api/match/${f.id}/summary`)).headers['x-cache'], 'hit');
    // full endpoint later: only the timeline is fetched (lazily)
    const full = await authed(`${t.url}/api/match/${f.id}`);
    assert.equal(full.status, 200);
    assert.deepEqual(mock.calls.map((c) => c.path), [`/lol/match/v5/matches/${f.id}`, `/lol/match/v5/matches/${f.id}/timeline`]);
  } finally {
    await done();
  }
});

test('summary of a match already cached by the full endpoint costs no Riot call; concurrent requests share one', async () => {
  const { mock, t, done } = await setup();
  try {
    const [a, b] = fixtures();
    await authed(`${t.url}/api/match/${a.id}`);
    const n = mock.calls.length;
    const s = await authed(`${t.url}/api/match/${a.id}/summary`);
    assert.equal(s.headers['x-cache'], 'hit');
    assert.equal(mock.calls.length, n);

    mock.delayMs = 100;
    const [s1, s2, full] = await Promise.all([
      authed(`${t.url}/api/match/${b.id}/summary`),
      authed(`${t.url}/api/match/${b.id}/summary`),
      authed(`${t.url}/api/match/${b.id}`),
    ]);
    assert.deepEqual([s1.status, s2.status, full.status], [200, 200, 200]);
    assert.equal(mock.calls.filter((c) => c.path === `/lol/match/v5/matches/${b.id}`).length, 1);
    assert.equal(mock.calls.filter((c) => c.path === `/lol/match/v5/matches/${b.id}/timeline`).length, 1);
  } finally {
    await done();
  }
});

test('summary: auth, validation and errors as for the match endpoint', async () => {
  const { mock, t, done } = await setup();
  try {
    assert.equal((await get(`${t.url}/api/match/NA1_5625991781/summary`)).status, 401);
    for (const path of ['/api/match/na1_1/summary', '/api/match/XX1_1/summary', '/api/match/NA1_1/summary?timeline=0', '/api/match/..%2Fx/summary']) {
      const r = await authed(t.url + path);
      assert.equal(r.status, 400, path);
    }
    for (const path of ['/api/match/NA1_1/summary/x', '/api/match/NA1_1/other', '/api/match/NA1_1/summary/']) {
      assert.equal((await authed(t.url + path)).status, 404, path);
    }
    assert.equal(mock.calls.length, 0);
    const unknown = await authed(`${t.url}/api/match/EUW1_5/summary`);
    assert.equal(unknown.status, 404);
    assert.equal(unknown.json.error.code, 'match_not_found');
    assert.equal(mock.calls.at(-1)!.region, 'europe');
    const aram = await authed(`${t.url}/api/match/NA1_1000/summary`);
    assert.equal(aram.status, 422);
    assert.equal(aram.json.error.code, 'unsupported_queue');
  } finally {
    await done();
  }
});

test('buildSummary treats missing numbers as 0 and missing strings as ""', () => {
  const raw = Buffer.from(JSON.stringify({ info: { queueId: 420, participants: [{ participantId: 1, win: true, kills: 3 }] } }));
  const s = buildSummary(raw, 'NA1_1');
  assert.equal(s.gameVersion, '');
  assert.equal(s.gameDuration, 0);
  const p = s.participants[0];
  assert.equal(p.participantId, 1);
  assert.equal(p.win, true);
  assert.equal(p.kills, 3);
  assert.equal(p.deaths, 0);
  assert.equal(p.item6, 0);
  assert.equal(p.riotIdGameName, '');
});
