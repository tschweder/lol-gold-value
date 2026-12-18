// 429 handling (Retry-After, X-Rate-Limit-Type), key missing/expired, Riot errors and timeouts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ServerResponse } from 'node:http';
import { authed, fixtures, get, startApi, startMockRiot, tempDir, testEnv } from './helpers.ts';

function reply(res: ServerResponse, status: number, headers: Record<string, string> = {}, body = '{"status":{"status_code":0}}') {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(body);
  return true;
}

async function setup(extraEnv: Record<string, string> = {}) {
  const mock = await startMockRiot();
  const tmp = tempDir();
  const t = await startApi(testEnv(mock.base, tmp.dir, { RIOT_QUEUE_TIMEOUT_MS: '300', ...extraEnv }));
  return {
    mock,
    t,
    async done() {
      await t.close();
      await mock.close();
      tmp.cleanup();
    },
  };
}

test('application 429: client gets 429 + Retry-After; the region pauses without calling Riot again', async () => {
  const { mock, t, done } = await setup();
  try {
    let hits = 0;
    mock.override = (_c, res) => (hits++ === 0 ? reply(res, 429, { 'Retry-After': '7', 'X-Rate-Limit-Type': 'application' }) : false);
    const r = await authed(`${t.url}/api/match/NA1_5625991781?timeline=0`);
    assert.equal(r.status, 429);
    assert.equal(r.json.error.code, 'riot_busy');
    assert.equal(r.headers['retry-after'], '7');
    assert.equal(r.headers['cache-control'], 'no-store');
    const n = mock.calls.length;
    // same region (americas): rejected at once, Retry-After from the pause
    const again = await authed(`${t.url}/api/match/NA1_5620153301?timeline=0`);
    assert.equal(again.status, 429);
    assert.ok(Number(again.headers['retry-after']) >= 6);
    assert.equal(mock.calls.length, n, 'no upstream call while paused');
    // another region is unaffected
    const eu = await authed(`${t.url}/api/match/EUW1_1?timeline=0`);
    assert.equal(eu.status, 404);
    assert.equal(mock.calls.length, n + 1);
    // health shows the pause
    const h = await get(`${t.url}/api/health`);
    assert.ok(h.json.rateLimit.regions.americas.blockedForMs > 5000);
    assert.equal(h.json.rateLimit.regions.europe.blockedForMs, 0);
  } finally {
    await done();
  }
});

test('method 429 pauses only that method; service 429 (no type) pauses nothing', async () => {
  const { mock, t, done } = await setup();
  try {
    mock.override = (c, res) => (c.path.endsWith('/timeline') ? reply(res, 429, { 'Retry-After': '5', 'X-Rate-Limit-Type': 'method' }) : false);
    const r = await authed(`${t.url}/api/match/NA1_5625991781`);
    assert.equal(r.status, 429);
    mock.override = null;
    const n = mock.calls.length;
    const tl = await authed(`${t.url}/api/match/NA1_5620153301`); // needs a timeline → method paused
    assert.equal(tl.status, 429);
    const matchOnly = await authed(`${t.url}/api/match/NA1_5327776887?timeline=0`); // match method fine
    assert.equal(matchOnly.status, 200);

    mock.override = (_c, res) => reply(res, 429, { 'Retry-After': '1' });
    const s = await authed(`${t.url}/api/account/na1/Service%20Busy/NA1`);
    assert.equal(s.status, 429);
    assert.equal(s.headers['retry-after'], '1');
    mock.override = null;
    const ok = await authed(`${t.url}/api/account/na1/${encodeURIComponent(fixtures()[0].participants[0].gameName)}/${fixtures()[0].participants[0].tagLine}`);
    assert.equal(ok.status, 200, 'service 429 did not pause the region');
    assert.ok(mock.calls.length > n);
  } finally {
    await done();
  }
});

test('our own queue: requests beyond the configured rate wait, then time out as 429 riot_busy', async () => {
  const { mock, t, done } = await setup({ RIOT_RATE_LIMIT: '1:10', RIOT_QUEUE_TIMEOUT_MS: '200' });
  try {
    assert.equal((await authed(`${t.url}/api/match/NA1_5625991781?timeline=0`)).status, 200);
    const t0 = performance.now();
    const r = await authed(`${t.url}/api/match/NA1_5620153301?timeline=0`);
    assert.equal(r.status, 429);
    assert.equal(r.json.error.code, 'riot_busy');
    assert.ok(performance.now() - t0 >= 190);
    assert.ok(Number(r.headers['retry-after']) >= 9);
    assert.equal(mock.calls.length, 1);
    // cached data is still served while the queue is full
    assert.equal((await authed(`${t.url}/api/match/NA1_5625991781?timeline=0`)).status, 200);
  } finally {
    await done();
  }
});

test('expired/invalid key → 503 key_rejected; health shows keyStatus rejected', async () => {
  const { mock, t, done } = await setup();
  try {
    mock.override = (_c, res) => reply(res, 403, {}, '{"status":{"message":"Forbidden","status_code":403}}');
    const r = await authed(`${t.url}/api/match/NA1_5625991781`);
    assert.equal(r.status, 503);
    assert.equal(r.json.error.code, 'key_rejected');
    const h = await get(`${t.url}/api/health`);
    assert.equal(h.json.keyStatus, 'rejected');
    // short-circuit: no further calls for 30 s
    const n = mock.calls.length;
    assert.equal((await authed(`${t.url}/api/match/NA1_5620153301`)).status, 503);
    assert.equal(mock.calls.length, n);
  } finally {
    await done();
  }
});

test('missing key → 503 key_missing without calling Riot', async () => {
  const { mock, t, done } = await setup({ RIOT_API_KEY: '' });
  try {
    const r = await authed(`${t.url}/api/match/NA1_5625991781`);
    assert.equal(r.status, 503);
    assert.equal(r.json.error.code, 'key_missing');
    assert.equal(mock.calls.length, 0);
    const h = await get(`${t.url}/api/health`);
    assert.equal(h.json.keyConfigured, false);
    assert.equal(h.json.keyStatus, 'missing');
  } finally {
    await done();
  }
});

test('Riot 5xx → 502 upstream_error; slow Riot → 504 upstream_timeout; bad JSON → 502', async () => {
  const { mock, t, done } = await setup({ RIOT_TIMEOUT_MS: '200' });
  try {
    mock.override = (_c, res) => reply(res, 503, {}, 'Service Unavailable');
    const r = await authed(`${t.url}/api/match/NA1_5625991781`);
    assert.equal(r.status, 502);
    assert.equal(r.json.error.code, 'upstream_error');

    mock.override = async (_c, res) => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      return reply(res, 200, {}, '{}');
    };
    const slow = await authed(`${t.url}/api/match/NA1_5620153301`);
    assert.equal(slow.status, 504);
    assert.equal(slow.json.error.code, 'upstream_timeout');

    mock.override = (_c, res) => reply(res, 200, {}, '{not json');
    const bad = await authed(`${t.url}/api/match/NA1_5327776887`);
    assert.equal(bad.status, 502);

    mock.override = (_c, res) => reply(res, 200, {}, JSON.stringify({ metadata: { matchId: 'NA1_999' }, info: { queueId: 420 } }));
    const wrong = await authed(`${t.url}/api/match/NA1_5327776887?timeline=0`);
    assert.equal(wrong.status, 502, 'a body for another match id is refused');
  } finally {
    await done();
  }
});

test('a failed match call cancels its queued timeline call (no wasted slot, no extra Riot call)', async () => {
  const { mock, t, done } = await setup({ RIOT_RATE_LIMIT: '1:10', RIOT_QUEUE_TIMEOUT_MS: '3000' });
  try {
    const t0 = performance.now();
    const r = await authed(`${t.url}/api/match/NA1_999`); // match takes the only slot and 404s; timeline was queued
    assert.equal(r.status, 404);
    assert.ok(performance.now() - t0 < 1000);
    const h = await get(`${t.url}/api/health`);
    assert.equal(h.json.rateLimit.regions.americas.queued, 0);
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.deepEqual(mock.calls.map((c) => c.path), ['/lol/match/v5/matches/NA1_999']);
  } finally {
    await done();
  }
});
