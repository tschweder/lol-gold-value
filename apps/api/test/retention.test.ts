// Retention (startup + daily) and the purge CLI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MatchStore } from '../src/cache.ts';
import { fixtures, startApi, startMockRiot, tempDir, testEnv } from './helpers.ts';

const CLI = resolve(import.meta.dirname, '../src/cli.ts');
const DAY = 86_400_000;

async function seed(dir: string) {
  const store = new MatchStore(dir);
  await store.init();
  const ages: Record<string, number> = { NA1_1: 40, NA1_2: 31, NA1_3: 29, NA1_4: 1 };
  for (const [id, days] of Object.entries(ages)) {
    for (const part of ['match', 'timeline'] as const) {
      await store.write(id, part, Buffer.from(JSON.stringify({ metadata: { matchId: id, participants: [`p-${id}`] } })));
      const t = new Date(Date.now() - days * DAY);
      utimesSync(store.pathOf(id, part), t, t);
    }
  }
  // a fixture match for the PUUID purge
  const f = fixtures()[0];
  await store.write(f.id, 'match', f.match);
  await store.write(f.id, 'timeline', f.timeline);
  // unrelated files and an old temp file
  writeFileSync(join(store.dir, 'README'), 'not ours');
  writeFileSync(join(store.dir, '.tmp-1-abc'), 'partial');
  const old = new Date(Date.now() - 2 * 3_600_000);
  utimesSync(join(store.dir, '.tmp-1-abc'), old, old);
  return store;
}

const ids = (dir: string) =>
  [...new Set(readdirSync(join(dir, 'matches')).filter((n) => n.endsWith('.json.gz')).map((n) => n.split('.')[0]))].sort();

function cli(dir: string, ...args: string[]) {
  return spawnSync(process.execPath, [CLI, ...args], { env: { ...process.env, CACHE_DIR: dir }, encoding: 'utf8' });
}

test('purgeOlderThan removes files fetched before the cutoff (and stale temp files) only', async () => {
  const tmp = tempDir();
  try {
    const store = await seed(tmp.dir);
    const removed = await store.purgeOlderThan(30 * DAY);
    assert.equal(removed, 4);
    assert.deepEqual(ids(tmp.dir), ['NA1_3', 'NA1_4', fixtures()[0].id].sort());
    assert.ok(existsSync(join(store.dir, 'README')));
    assert.ok(!existsSync(join(store.dir, '.tmp-1-abc')));
  } finally {
    tmp.cleanup();
  }
});

test('retention runs automatically at startup with RETENTION_DAYS', async () => {
  const mock = await startMockRiot();
  const tmp = tempDir();
  try {
    await seed(tmp.dir);
    const t = await startApi(testEnv(mock.base, tmp.dir, { RETENTION_DAYS: '7' }));
    t.api.startTimers();
    for (let i = 0; i < 50 && ids(tmp.dir).length !== 2; i++) await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(ids(tmp.dir), ['NA1_4', fixtures()[0].id].sort());
    assert.ok(t.logs.some((l) => l.includes('"msg":"retention"') && l.includes('"removedFiles":6')));
    await t.close();
  } finally {
    await mock.close();
    tmp.cleanup();
  }
});

test('CLI purge --older-than / --match / --puuid / --all', async () => {
  const tmp = tempDir();
  try {
    await seed(tmp.dir);
    let r = cli(tmp.dir, 'purge', '--older-than', '30d');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).removedFiles, 4);

    r = cli(tmp.dir, 'purge', '--older-than', '12h');
    assert.equal(JSON.parse(r.stdout).removedFiles, 4); // NA1_3 (29 d) and NA1_4 (1 d), match + timeline each

    const f = fixtures()[0];
    await seed(tmp.dir);
    r = cli(tmp.dir, 'purge', '--match', 'NA1_2');
    assert.equal(JSON.parse(r.stdout).removedFiles, 2);
    assert.ok(!ids(tmp.dir).includes('NA1_2'));

    r = cli(tmp.dir, 'purge', '--puuid', f.participants[5].puuid);
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.deepEqual(out.matches, [f.id]);
    assert.equal(out.removedFiles, 2);
    assert.equal(out.puuid, 'given'); // the PUUID itself is not echoed into logs
    assert.ok(!ids(tmp.dir).includes(f.id));

    r = cli(tmp.dir, 'purge', '--all');
    assert.equal(JSON.parse(r.stdout).removedFiles, 6);
    assert.deepEqual(ids(tmp.dir), []);
    assert.ok(existsSync(join(tmp.dir, 'matches', 'README')), 'files the store did not write are left alone');
  } finally {
    tmp.cleanup();
  }
});

test('CLI rejects bad arguments with exit code 2', () => {
  const tmp = tempDir();
  try {
    for (const args of [
      ['purge'],
      ['purge', '--older-than', '30'],
      ['purge', '--older-than', '30w'],
      ['purge', '--match', '../../etc/passwd'],
      ['purge', '--match', 'na1_1'],
      ['purge', '--puuid', 'short'],
      ['purge', '--all', 'yes'],
      ['purge', '--all', '--match'],
      ['nope'],
    ]) {
      const r = cli(tmp.dir, ...args);
      assert.equal(r.status, 2, `${args.join(' ')}: ${r.stderr}`);
    }
    const rel = spawnSync(process.execPath, [CLI, 'purge', '--all'], { env: { ...process.env, CACHE_DIR: 'relative' }, encoding: 'utf8' });
    assert.equal(rel.status, 1);
  } finally {
    tmp.cleanup();
  }
});

test('CLI hash-password produces a hash the server accepts', async () => {
  const r = spawnSync(process.execPath, [CLI, 'hash-password'], { input: 'a long enough password\n', encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const hash = r.stdout.trim();
  assert.match(hash, /^scrypt\$16384\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
  const { verifyPassword } = await import('../src/auth.ts');
  assert.equal(await verifyPassword('a long enough password', hash), true);
  assert.equal(await verifyPassword('a long enough passwore', hash), false);
  const short = spawnSync(process.execPath, [CLI, 'hash-password'], { input: 'short', encoding: 'utf8' });
  assert.equal(short.status, 1);
});
