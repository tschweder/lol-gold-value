// End to end: the real entry point (node src/main.ts) as a child process, configured only through the
// environment, against the local mock Riot server serving the fixtures. Covers the web app's flow
// (Riot ID → PUUID → match ids → match + timeline), gzip, the auth gate, disk cache across restarts,
// graceful shutdown on SIGTERM, and that nothing the process prints contains the key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { resolve } from 'node:path';
import { authed, FAKE_KEY, fixtures, get, startMockRiot, tempDir, testEnv } from './helpers.ts';

const MAIN = resolve(import.meta.dirname, '../src/main.ts');

async function launch(env: Record<string, string>): Promise<{ child: ChildProcess; url: string; output: () => string; stop: () => Promise<number | null> }> {
  // PORT=0: the OS picks a free port; read it back from the startup log line.
  const child = spawn(process.execPath, [MAIN], { env: { PATH: process.env.PATH ?? '', ...env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout!.on('data', (d) => (out += d));
  child.stderr!.on('data', (d) => (out += d));
  for (let i = 0; i < 200; i++) {
    if (out.includes('"msg":"listening"')) break;
    if (child.exitCode !== null) throw new Error(`exited ${child.exitCode}: ${out}`);
    await new Promise((r) => setTimeout(r, 50));
  }
  const m = /"msg":"listening","host":"127\.0\.0\.1","port":(\d+)/.exec(out);
  if (!m) {
    child.kill('SIGKILL');
    throw new Error(`did not start: ${out}`);
  }
  const url = `http://127.0.0.1:${m[1]}`;
  return {
    child,
    url,
    output: () => out,
    stop: () =>
      new Promise((r) => {
        child.once('exit', (code) => r(code));
        child.kill('SIGTERM');
      }),
  };
}

test('e2e: search → list → match through the real process', async () => {
  const mock = await startMockRiot();
  const tmp = tempDir();
  const env = testEnv(mock.base, tmp.dir);
  let svc: Awaited<ReturnType<typeof launch>> | undefined;
  try {
    svc = await launch(env);
    const f = fixtures().find((x) => x.id === 'NA1_5620153301')!;
    const p = f.participants[9];

    // gate
    assert.equal((await get(`${svc.url}/api/account/na1/${encodeURIComponent(p.gameName)}/${p.tagLine}`)).status, 401);

    // 1. Riot ID → PUUID
    const acc = await authed(`${svc.url}/api/account/NA1/${encodeURIComponent(p.gameName)}/${encodeURIComponent(p.tagLine)}`);
    assert.equal(acc.status, 200, acc.text);
    assert.deepEqual(acc.json, { puuid: p.puuid, gameName: p.gameName, tagLine: p.tagLine, platform: 'na1' });

    // 2. match ids (all SR queues)
    const list = await authed(`${svc.url}/api/matches/na1/${acc.json.puuid}?start=0&count=10`);
    assert.equal(list.status, 200);
    assert.deepEqual(list.json, { ids: [f.id] });

    // 3. list rows (match only), then the full analysis payload, gzipped
    const row = await authed(`${svc.url}/api/match/${f.id}?timeline=0`, { 'Accept-Encoding': 'gzip' });
    assert.equal(row.json.timeline, null);
    assert.equal(row.json.match.info.queueId, 420);
    const full = await authed(`${svc.url}/api/match/${f.id}`, { 'Accept-Encoding': 'gzip, deflate, br' });
    assert.equal(full.status, 200);
    assert.equal(full.headers['content-encoding'], 'gzip');
    assert.ok(full.raw.length < full.body.length / 5, `gzip ratio ${full.raw.length}/${full.body.length}`);
    assert.equal(full.json.timeline.metadata.matchId, f.id);
    assert.equal(full.json.timeline.info.frames.at(-1).participantFrames['10'].damageStats.totalDamageDoneToChampions, full.json.match.info.participants[9].totalDamageDealtToChampions);

    const upstreamBefore = mock.calls.length;
    assert.equal(upstreamBefore, 1 + 6 + 2); // account + 6 queues + match + timeline

    // graceful shutdown, then restart: served from disk, no upstream call
    assert.equal(await svc.stop(), 0);
    assert.ok(svc.output().includes('"msg":"stopped"'));
    assert.ok(!svc.output().includes(FAKE_KEY), 'process output leaked the key');
    svc = await launch(env);
    const again = await authed(`${svc.url}/api/match/${f.id}`);
    assert.equal(again.headers['x-cache'], 'hit');
    assert.equal(again.json.fetchedAt, full.json.fetchedAt);
    assert.equal(mock.calls.length, upstreamBefore);

    // health through the real process
    const h = await get(`${svc.url}/api/health`);
    assert.equal(h.json.keyConfigured, true);
    assert.equal(h.json.accessMode, 'private');
  } finally {
    await mock.close();
    if (svc) {
      if (svc.child.exitCode === null) await svc.stop();
      assert.ok(!svc.output().includes(FAKE_KEY), 'process output leaked the key');
    }
    tmp.cleanup();
  }
});

test('e2e: configuration errors exit with 78 and never print the key', async () => {
  const tmp = tempDir();
  try {
    const child = spawn(process.execPath, [MAIN], {
      env: { PATH: process.env.PATH ?? '', RIOT_API_KEY: FAKE_KEY, ACCESS_MODE: 'public', RIOT_KEY_TYPE: 'development', CACHE_DIR: tmp.dir },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout!.on('data', (d) => (out += d));
    child.stderr!.on('data', (d) => (out += d));
    const code = await new Promise((r) => child.once('exit', r));
    assert.equal(code, 78);
    assert.match(out, /ACCESS_MODE=public is only allowed with RIOT_KEY_TYPE=production/);
    assert.ok(!out.includes(FAKE_KEY));
  } finally {
    tmp.cleanup();
  }
});
