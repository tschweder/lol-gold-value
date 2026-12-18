// Caches.
// - MatchStore: match and timeline JSON, gzipped on disk under <CACHE_DIR>/matches/, one file each:
//   <MATCHID>.match.json.gz and <MATCHID>.timeline.json.gz. File names are built only from ids that passed
//   `parseMatchId` (^[A-Z0-9]+_[0-9]+$), so no path can leave the directory. Writes are atomic (tmp + rename).
//   The file mtime is the fetch time; retention deletes by mtime.
// - TtlCache: small in-memory cache with expiry and an entry cap (account 1 h, match ids 2 min, 404s 5 min).
// - Flights: request coalescing; concurrent callers of the same key share one promise.

import { mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { gunzip as gunzipCb, gzip as gzipCb, constants as zc } from 'node:zlib';
import { parseMatchId } from './validate.ts';

const gzip = promisify(gzipCb);
const gunzip = promisify(gunzipCb);

export type MatchPart = 'match' | 'timeline';
const FILE_RE = /^([A-Z0-9]+_[0-9]+)\.(match|timeline)\.json\.gz$/;
const TMP_RE = /^\.tmp-/;

export interface StoredPart {
  data: Buffer;
  mtimeMs: number;
}

export class MatchStore {
  readonly dir: string;

  constructor(cacheDir: string) {
    this.dir = join(cacheDir, 'matches');
  }

  async init(): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o750 });
  }

  /** Path of a part; re-validates the id so a caller bug can never produce a traversal. */
  pathOf(matchId: string, part: MatchPart): string {
    const id = parseMatchId(matchId);
    return join(this.dir, `${id}.${part === 'match' ? 'match' : 'timeline'}.json.gz`);
  }

  async read(matchId: string, part: MatchPart): Promise<StoredPart | null> {
    const file = this.pathOf(matchId, part);
    let gz: Buffer;
    let mtimeMs: number;
    try {
      [gz, mtimeMs] = await Promise.all([readFile(file), stat(file).then((s) => s.mtimeMs)]);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
    try {
      return { data: await gunzip(gz), mtimeMs };
    } catch {
      // Corrupt file (e.g. disk full during an old write): drop it and refetch.
      await rm(file, { force: true });
      return null;
    }
  }

  async has(matchId: string, part: MatchPart): Promise<boolean> {
    try {
      await stat(this.pathOf(matchId, part));
      return true;
    } catch {
      return false;
    }
  }

  /** Writes atomically; returns the stored part (mtime = fetch time, as later reads will report it). */
  async write(matchId: string, part: MatchPart, raw: Buffer): Promise<StoredPart> {
    const file = this.pathOf(matchId, part);
    const tmp = join(this.dir, `.tmp-${process.pid}-${randomBytes(6).toString('hex')}`);
    const gz = await gzip(raw, { level: zc.Z_BEST_COMPRESSION });
    try {
      await writeFile(tmp, gz, { mode: 0o640, flag: 'wx' });
      await rename(tmp, file);
    } catch (e) {
      await rm(tmp, { force: true });
      throw e;
    }
    return { data: raw, mtimeMs: (await stat(file)).mtimeMs };
  }

  /** Lists cache files (only names this store writes; anything else in the directory is ignored). */
  async list(): Promise<{ name: string; matchId: string; part: MatchPart; path: string; mtimeMs: number }[]> {
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw e;
    }
    const out = [];
    for (const name of names) {
      const m = FILE_RE.exec(name);
      if (!m) continue;
      const path = join(this.dir, name);
      try {
        const s = await stat(path);
        if (s.isFile()) out.push({ name, matchId: m[1], part: m[2] as MatchPart, path, mtimeMs: s.mtimeMs });
      } catch {
        /* removed concurrently */
      }
    }
    return out;
  }

  /** Deletes everything fetched more than `ms` ago (and stale temp files). Returns the number of files removed. */
  async purgeOlderThan(ms: number, now = Date.now()): Promise<number> {
    let removed = 0;
    for (const f of await this.list()) {
      if (now - f.mtimeMs > ms && (await unlinkQuiet(f.path))) removed++;
    }
    await this.purgeStaleTemp(now);
    return removed;
  }

  async purgeAll(): Promise<number> {
    let removed = 0;
    for (const f of await this.list()) if (await unlinkQuiet(f.path)) removed++;
    await this.purgeStaleTemp(Date.now(), 0);
    return removed;
  }

  async purgeMatch(matchId: string): Promise<number> {
    let removed = 0;
    for (const part of ['match', 'timeline'] as const) if (await unlinkQuiet(this.pathOf(matchId, part))) removed++;
    return removed;
  }

  /** GDPR deletion by player: removes every cached match (and its timeline) in which this PUUID took part. */
  async purgePuuid(puuid: string): Promise<{ matches: string[]; removed: number }> {
    const matches: string[] = [];
    let removed = 0;
    for (const f of await this.list()) {
      if (f.part !== 'match') continue;
      const stored = await this.read(f.matchId, 'match').catch(() => null);
      if (!stored) continue;
      let participants: unknown;
      try {
        participants = (JSON.parse(stored.data.toString('utf8')) as { metadata?: { participants?: unknown } }).metadata?.participants;
      } catch {
        participants = null;
      }
      // Fall back to a plain text search when the metadata is missing or malformed.
      const hit = Array.isArray(participants) ? participants.includes(puuid) : stored.data.includes(puuid);
      if (hit) {
        matches.push(f.matchId);
        removed += await this.purgeMatch(f.matchId);
      }
    }
    // Timelines whose match file is gone but which mention the PUUID.
    for (const f of await this.list()) {
      if (f.part !== 'timeline' || matches.includes(f.matchId)) continue;
      const stored = await this.read(f.matchId, 'timeline').catch(() => null);
      if (stored && stored.data.includes(puuid)) {
        matches.push(f.matchId);
        removed += await this.purgeMatch(f.matchId);
      }
    }
    return { matches, removed };
  }

  private async purgeStaleTemp(now: number, maxAgeMs = 3_600_000): Promise<void> {
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch {
      return;
    }
    for (const name of names) {
      if (!TMP_RE.test(name)) continue;
      const path = join(this.dir, name);
      try {
        const s = await stat(path);
        if (now - s.mtimeMs > maxAgeMs) await unlink(path);
      } catch {
        /* ignore */
      }
    }
  }
}

async function unlinkQuiet(path: string): Promise<boolean> {
  try {
    await unlink(path);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw e;
  }
}

export class TtlCache<V> {
  private readonly map = new Map<string, { value: V; expires: number }>();
  private readonly max: number;
  private readonly now: () => number;

  constructor(max: number, now: () => number = Date.now) {
    this.max = max;
    this.now = now;
  }

  get(key: string): V | undefined {
    const e = this.map.get(key);
    if (!e) return undefined;
    if (e.expires <= this.now()) {
      this.map.delete(key);
      return undefined;
    }
    return e.value;
  }

  set(key: string, value: V, ttlMs: number): void {
    this.map.delete(key);
    if (this.map.size >= this.max) {
      // Drop expired entries first, then the oldest inserted.
      const now = this.now();
      for (const [k, e] of this.map) if (e.expires <= now) this.map.delete(k);
      while (this.map.size >= this.max) this.map.delete(this.map.keys().next().value as string);
    }
    this.map.set(key, { value, expires: this.now() + ttlMs });
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }
}

export class Flights {
  private readonly map = new Map<string, Promise<unknown>>();

  has(key: string): boolean {
    return this.map.has(key);
  }

  get<T>(key: string): Promise<T> | undefined {
    return this.map.get(key) as Promise<T> | undefined;
  }

  start<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const p = fn().finally(() => {
      if (this.map.get(key) === p) this.map.delete(key);
    });
    this.map.set(key, p);
    return p;
  }

  get size(): number {
    return this.map.size;
  }
}
