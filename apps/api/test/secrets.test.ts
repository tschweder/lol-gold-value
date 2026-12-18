// The Riot key must never appear in logs, responses or headers, even when Riot echoes it back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLogger, createRedactor } from '../src/log.ts';
import { authed, FAKE_KEY, fixtures, get, startApi, startMockRiot, tempDir, testEnv, TEST_PASS, TEST_PASS_HASH, type RawResponse } from './helpers.ts';

test('redactor removes the configured key and anything shaped like a Riot key', () => {
  const r = createRedactor([FAKE_KEY]);
  assert.equal(r(`x ${FAKE_KEY} y`), 'x [REDACTED] y');
  assert.equal(r('token RGAPI-ffffffff-0000-1111-2222-333333333333 leaked'), 'token [REDACTED] leaked');
  const lines: string[] = [];
  const log = createLogger({ redact: r, sink: (l) => lines.push(l) });
  log.error('boom', { error: new Error(`bad key ${FAKE_KEY}`), nested: { k: FAKE_KEY } });
  assert.ok(!lines[0].includes(FAKE_KEY));
  assert.ok(lines[0].includes('[REDACTED]'));
});

test('key never leaves the server: logs, bodies and headers across success and every error path', async () => {
  const mock = await startMockRiot();
  const tmp = tempDir();
  const t = await startApi(testEnv(mock.base, tmp.dir, { RIOT_TIMEOUT_MS: '200', RIOT_QUEUE_TIMEOUT_MS: '200' }));
  const responses: RawResponse[] = [];
  const hit = async (path: string) => responses.push(await authed(t.url + path));
  try {
    const p = fixtures()[0].participants[0];
    await hit(`/api/health`);
    await hit(`/api/account/na1/${encodeURIComponent(p.gameName)}/${p.tagLine}`);
    await hit(`/api/matches/na1/${p.puuid}`);
    await hit(`/api/match/${fixtures()[0].id}`);
    // Riot misbehaves and echoes the token in its error bodies / headers
    const echo = (status: number, headers: Record<string, string> = {}) =>
      (mockCall: { token?: string }, res: import('node:http').ServerResponse) => {
        res.writeHead(status, { 'Content-Type': 'application/json', 'X-Echo': mockCall.token ?? '', ...headers });
        res.end(JSON.stringify({ status: { message: `bad token ${mockCall.token}`, status_code: status } }));
        return true;
      };
    mock.override = async (_c, res) => {
      await new Promise((r) => setTimeout(r, 400));
      res.end('{}');
      return true;
    };
    await hit(`/api/match/KR_1`);
    // 403 last: after it the key is treated as rejected for 30 s
    for (const [status, headers] of [[400, {}], [429, { 'Retry-After': '1' }], [500, {}], [503, {}], [403, {}]] as const) {
      mock.override = echo(status, headers);
      await hit(`/api/match/EUW1_${status}`);
      await hit(`/api/account/euw1/Echo%20${status}/EUW`);
    }
    mock.override = null;
    await hit('/api/nope');
    await hit('/api/match/bad');

    // The mock did receive the key, in the header only.
    assert.ok(mock.calls.length > 5);
    assert.ok(mock.calls.every((c) => c.token === FAKE_KEY));
    assert.ok(mock.calls.every((c) => !JSON.stringify(c.query).includes(FAKE_KEY) && !c.path.includes(FAKE_KEY)));

    const statuses = responses.map((r) => r.status);
    for (const s of [200, 400, 404, 429, 502, 503, 504]) assert.ok(statuses.includes(s), `covered ${s}: ${statuses}`);
    for (const r of responses) {
      assert.ok(!r.text.includes(FAKE_KEY), `body leaked: ${r.text.slice(0, 200)}`);
      assert.ok(!r.text.includes('RGAPI-'));
      assert.ok(!JSON.stringify(r.headers).includes(FAKE_KEY), 'header leaked');
      assert.ok(!r.text.includes(TEST_PASS_HASH));
    }
    assert.ok(t.logs.length > 10);
    assert.ok(t.logs.some((l) => l.includes('[REDACTED]')), 'the echoed key was seen and redacted in logs');
    for (const line of t.logs) {
      assert.ok(!line.includes(FAKE_KEY), `log leaked: ${line}`);
      assert.ok(!line.includes(TEST_PASS));
      assert.ok(!line.includes(TEST_PASS_HASH));
    }
    // Riot IDs and PUUIDs are not written to the request log either.
    assert.ok(!t.logs.some((l) => l.includes(p.puuid) || l.includes(p.gameName)));
  } finally {
    await t.close();
    await mock.close();
    tmp.cleanup();
  }
});

test('health exposes no secret', async () => {
  const mock = await startMockRiot();
  const tmp = tempDir();
  const t = await startApi(testEnv(mock.base, tmp.dir));
  try {
    const r = await get(`${t.url}/api/health`);
    assert.ok(!r.text.includes(FAKE_KEY));
    assert.ok(!r.text.includes('owner'));
    assert.ok(!r.text.includes('scrypt'));
    assert.deepEqual(Object.keys(r.json).sort(), ['accessMode', 'keyConfigured', 'keyStatus', 'keyType', 'ok', 'rateLimit']);
  } finally {
    await t.close();
    await mock.close();
    tmp.cleanup();
  }
});
