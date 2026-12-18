import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BusyError, ClientLimiter, RegionLimiter, SlidingWindows } from '../src/ratelimit.ts';

test('sliding windows never exceed any window, whatever the burst pattern', () => {
  const w = new SlidingWindows([{ limit: 20, seconds: 1 }, { limit: 100, seconds: 120 }], 0);
  // Greedy client: take whenever allowed, simulate 10 minutes in 10 ms steps.
  const sent: number[] = [];
  for (let t = 0; t <= 600_000; t += 10) while (w.tryTake(t) === 0) sent.push(t);
  for (let i = 0; i < sent.length; i++) {
    const t = sent[i];
    const in1s = sent.filter((x) => x > t - 1000 && x <= t).length;
    const in120s = sent.filter((x) => x > t - 120_000 && x <= t).length;
    assert.ok(in1s <= 20, `1 s window exceeded at ${t}`);
    assert.ok(in120s <= 100, `120 s window exceeded at ${t}`);
  }
  // 100 per 120 s: bursts start at 0, 120, 240, 360, 480 s, plus 20 at exactly t = 600 s.
  assert.equal(sent.length, 520);
});

test('waitMs reports the time until the oldest token returns', () => {
  const w = new SlidingWindows([{ limit: 2, seconds: 1 }], 0);
  assert.equal(w.tryTake(0), 0);
  assert.equal(w.tryTake(100), 0);
  assert.equal(w.tryTake(200), 800);
  assert.equal(w.tryTake(1000), 0);
});

test('region limiter queues FIFO, then times out with BusyError', async () => {
  const l = new RegionLimiter({ windows: [{ limit: 2, seconds: 1 }], queueTimeoutMs: 150, queueMax: 10 });
  const t0 = performance.now();
  await l.acquire('match');
  await l.acquire('match');
  await assert.rejects(l.acquire('match'), (e) => e instanceof BusyError && e.retryAfterMs >= 500);
  assert.ok(performance.now() - t0 >= 140);
});

test('region limiter releases waiters when tokens return', async () => {
  const l = new RegionLimiter({ windows: [{ limit: 1, seconds: 1 }], queueTimeoutMs: 3000, queueMax: 10 });
  await l.acquire('match');
  const t0 = performance.now();
  await l.acquire('match');
  const waited = performance.now() - t0;
  assert.ok(waited >= 900 && waited < 2000, `waited ${waited}`);
});

test('region limiter rejects at once when the queue is full or the host is blocked beyond the timeout', async () => {
  const l = new RegionLimiter({ windows: [{ limit: 1, seconds: 10 }], queueTimeoutMs: 200, queueMax: 1 });
  await l.acquire('match');
  const pending = l.acquire('match').catch((e) => e);
  await assert.rejects(l.acquire('match'), /Too many requests are waiting/);
  assert.ok((await pending) instanceof BusyError);

  const b = new RegionLimiter({ windows: [{ limit: 100, seconds: 1 }], queueTimeoutMs: 200, queueMax: 10 });
  b.block(5000);
  await assert.rejects(b.acquire('match'), (e) => e instanceof BusyError && e.retryAfterMs > 4000);
  b.blockMethod('timeline', 5000);
  await assert.rejects(b.acquire('timeline'), BusyError);
  b.close();
});

test('a short block delays but does not fail requests', async () => {
  const l = new RegionLimiter({ windows: [{ limit: 100, seconds: 1 }], queueTimeoutMs: 2000, queueMax: 10 });
  l.block(200);
  const t0 = performance.now();
  await l.acquire('match');
  assert.ok(performance.now() - t0 >= 190);
});

test('client limiter: per key, no queue, sweeps idle keys', () => {
  let now = 0;
  const c = new ClientLimiter([{ limit: 2, seconds: 60 }], { now: () => now, maxKeys: 4 });
  c.take('a', 'x');
  c.take('a', 'x');
  assert.throws(() => c.take('a', 'slow down'), (e) => e instanceof BusyError && e.scope === 'client' && e.retryAfterMs === 60_000);
  c.take('b', 'x'); // other key unaffected
  now = 60_001;
  c.take('a', 'x');
  now = 200_000;
  c.sweep();
  assert.equal(c.size, 0);
  for (const k of ['1', '2', '3', '4', '5', '6']) c.take(k, 'x');
  assert.ok(c.size <= 4);
});

test('an aborted waiter leaves the queue at once', async () => {
  const l = new RegionLimiter({ windows: [{ limit: 1, seconds: 10 }], queueTimeoutMs: 5000, queueMax: 10 });
  await l.acquire('match');
  const ac = new AbortController();
  const p = l.acquire('timeline', ac.signal);
  assert.equal(l.stats().queued, 1);
  ac.abort();
  await assert.rejects(p);
  assert.equal(l.stats().queued, 0);
  await assert.rejects(l.acquire('timeline', ac.signal)); // already aborted
  l.close();
});
