// Rate limiting.
//
// Riot enforces "N requests per W seconds" windows per key and region. A classic refill-rate token bucket can
// exceed such a window (a full bucket spent at t=0 plus refill during the window), so each window here is a
// bucket whose tokens come back individually exactly one window (+ a safety margin) after they were spent,
// i.e. a sliding-window log. That can never exceed Riot's limits, whatever the burst pattern.
//
// - RegionLimiter: one per regional host (americas/asia/europe/sea); FIFO queue with a timeout and a maximum
//   length; can be paused (429 Retry-After, application limit) as a whole or per method (method limit).
// - ClientLimiter: per client IP, no queue (answer 429 with Retry-After at once).

import type { RateWindow } from './config.ts';

export class BusyError extends Error {
  readonly retryAfterMs: number;
  readonly scope: 'riot' | 'client';
  constructor(message: string, retryAfterMs: number, scope: 'riot' | 'client') {
    super(message);
    this.retryAfterMs = Math.max(0, Math.ceil(retryAfterMs));
    this.scope = scope;
  }
}

const SAFETY_MARGIN_MS = 75;

/** A set of windows that must all have room. Timestamps are kept sorted (monotonic clock). */
export class SlidingWindows {
  private readonly windows: { limit: number; ms: number; log: number[]; head: number }[];

  constructor(windows: readonly RateWindow[], marginMs = SAFETY_MARGIN_MS) {
    this.windows = windows.map((w) => ({ limit: w.limit, ms: w.seconds * 1000 + marginMs, log: [], head: 0 }));
  }

  private prune(now: number): void {
    for (const w of this.windows) {
      while (w.head < w.log.length && w.log[w.head] <= now - w.ms) w.head++;
      if (w.head > 1024 && w.head * 2 > w.log.length) {
        w.log = w.log.slice(w.head);
        w.head = 0;
      }
    }
  }

  /** Milliseconds until a request would be allowed (0 = now). Does not consume. */
  waitMs(now: number): number {
    this.prune(now);
    let wait = 0;
    for (const w of this.windows) {
      const used = w.log.length - w.head;
      if (used >= w.limit) {
        const oldestThatMustExpire = w.log[w.log.length - w.limit];
        wait = Math.max(wait, oldestThatMustExpire + w.ms - now);
      }
    }
    return Math.max(0, wait);
  }

  /** Consumes one token from every window if all have room; returns the wait otherwise. */
  tryTake(now: number): number {
    const wait = this.waitMs(now);
    if (wait > 0) return wait;
    for (const w of this.windows) w.log.push(now);
    return 0;
  }

  isIdle(now: number): boolean {
    this.prune(now);
    return this.windows.every((w) => w.log.length === w.head);
  }

  snapshot(now: number): { limit: number; seconds: number; used: number }[] {
    this.prune(now);
    return this.windows.map((w) => ({ limit: w.limit, seconds: Math.round((w.ms - SAFETY_MARGIN_MS) / 1000), used: w.log.length - w.head }));
  }
}

interface Waiter {
  resolve: () => void;
  reject: (e: Error) => void;
  timer: NodeJS.Timeout | null;
  done: boolean;
}

export interface LimiterOptions {
  windows: readonly RateWindow[];
  queueTimeoutMs: number;
  queueMax: number;
  now?: () => number;
}

export class RegionLimiter {
  private readonly windows: SlidingWindows;
  private readonly queue: Waiter[] = [];
  private readonly opts: LimiterOptions;
  private readonly now: () => number;
  private pumpTimer: NodeJS.Timeout | null = null;
  private blockedUntil = 0;
  private readonly methodBlockedUntil = new Map<string, number>();

  constructor(opts: LimiterOptions) {
    this.opts = opts;
    this.now = opts.now ?? (() => performance.now());
    this.windows = new SlidingWindows(opts.windows);
  }

  /** Pause the whole host (429 with X-Rate-Limit-Type: application). */
  block(ms: number): void {
    this.blockedUntil = Math.max(this.blockedUntil, this.now() + ms);
  }

  /** Pause one method (429 with X-Rate-Limit-Type: method). */
  blockMethod(method: string, ms: number): void {
    this.methodBlockedUntil.set(method, Math.max(this.methodBlockedUntil.get(method) ?? 0, this.now() + ms));
  }

  /** Resolves when a request may be sent; rejects with BusyError when the queue is full or times out. */
  async acquire(method: string, signal?: AbortSignal): Promise<void> {
    signal?.throwIfAborted();
    const now = this.now();
    const timeout = this.opts.queueTimeoutMs;
    const blockedFor = Math.max(this.blockedUntil, this.methodBlockedUntil.get(method) ?? 0) - now;
    if (blockedFor > timeout) throw new BusyError('Riot rate limit reached; try again later.', blockedFor, 'riot');
    if (this.queue.length >= this.opts.queueMax) {
      throw new BusyError('Too many requests are waiting for Riot; try again shortly.', Math.max(1000, this.windows.waitMs(now)), 'riot');
    }
    const methodWait = (this.methodBlockedUntil.get(method) ?? 0) - now;
    if (methodWait > 0) await new Promise((r) => setTimeout(r, methodWait).unref?.());
    const remaining = timeout - Math.max(0, methodWait);
    await new Promise<void>((resolve, reject) => {
      const waiter: Waiter = { resolve, reject, timer: null, done: false };
      const leave = (error: Error) => {
        if (waiter.done) return;
        waiter.done = true;
        if (waiter.timer) clearTimeout(waiter.timer);
        signal?.removeEventListener('abort', onAbort);
        const i = this.queue.indexOf(waiter);
        if (i >= 0) this.queue.splice(i, 1);
        reject(error);
      };
      // The caller no longer needs this slot (e.g. the sibling match call failed): leave the queue.
      const onAbort = () => leave(signal!.reason instanceof Error ? signal!.reason : new Error('aborted'));
      waiter.timer = setTimeout(() => {
        const retry = Math.max(1000, this.windows.waitMs(this.now()), this.blockedUntil - this.now());
        leave(new BusyError('Riot rate limit queue timed out; try again shortly.', retry, 'riot'));
      }, Math.max(0, remaining));
      waiter.resolve = () => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      this.queue.push(waiter);
      this.pump();
    });
  }

  private pump(): void {
    if (this.pumpTimer) {
      clearTimeout(this.pumpTimer);
      this.pumpTimer = null;
    }
    while (this.queue.length > 0) {
      const now = this.now();
      const blocked = this.blockedUntil - now;
      const wait = blocked > 0 ? blocked : this.windows.tryTake(now);
      if (wait > 0) {
        this.pumpTimer = setTimeout(() => this.pump(), Math.ceil(wait));
        return;
      }
      const waiter = this.queue.shift()!;
      waiter.done = true;
      if (waiter.timer) clearTimeout(waiter.timer);
      waiter.resolve();
    }
  }

  stats(): { queued: number; blockedForMs: number; windows: { limit: number; seconds: number; used: number }[] } {
    const now = this.now();
    return { queued: this.queue.length, blockedForMs: Math.max(0, Math.ceil(this.blockedUntil - now)), windows: this.windows.snapshot(now) };
  }

  /** Rejects everything still queued (shutdown). */
  close(): void {
    if (this.pumpTimer) clearTimeout(this.pumpTimer);
    for (const w of this.queue.splice(0)) {
      w.done = true;
      if (w.timer) clearTimeout(w.timer);
      w.reject(new BusyError('Shutting down.', 5000, 'riot'));
    }
  }
}

/** Per-key (client IP) limits without queueing. Bounded memory: idle keys are swept, at most `maxKeys`. */
export class ClientLimiter {
  private readonly map = new Map<string, SlidingWindows>();
  private readonly windows: readonly RateWindow[];
  private readonly now: () => number;
  private readonly maxKeys: number;

  constructor(windows: readonly RateWindow[], opts: { now?: () => number; maxKeys?: number } = {}) {
    this.windows = windows;
    this.now = opts.now ?? (() => performance.now());
    this.maxKeys = opts.maxKeys ?? 20_000;
  }

  /** Consumes one request for `key` or throws BusyError with the time until the next one is allowed. */
  take(key: string, message: string): void {
    const now = this.now();
    let w = this.map.get(key);
    if (!w) {
      if (this.map.size >= this.maxKeys) this.sweep(true);
      w = new SlidingWindows(this.windows, 0);
      this.map.set(key, w);
    }
    const wait = w.tryTake(now);
    if (wait > 0) throw new BusyError(message, wait, 'client');
  }

  /** Drops idle keys; with `force`, also the oldest half when everything is busy. */
  sweep(force = false): void {
    const now = this.now();
    for (const [k, w] of this.map) if (w.isIdle(now)) this.map.delete(k);
    if (force && this.map.size >= this.maxKeys) {
      let drop = Math.ceil(this.map.size / 2);
      for (const k of this.map.keys()) {
        if (drop-- <= 0) break;
        this.map.delete(k);
      }
    }
  }

  get size(): number {
    return this.map.size;
  }
}
