// Configuration from the environment (systemd EnvironmentFile=/etc/lol-gold-value/riot.env).
// Invalid values stop the process with exit code 78 (EX_CONFIG); the unit does not restart on that code.

import { isAbsolute } from 'node:path';

export type KeyType = 'development' | 'personal' | 'production';
export type AccessMode = 'private' | 'public';

export interface RateWindow {
  limit: number;
  seconds: number;
}

export interface Config {
  riotApiKey: string | null;
  keyType: KeyType;
  accessMode: AccessMode;
  basicAuthUser: string | null;
  basicAuthPassHash: string | null;
  cacheDir: string;
  retentionDays: number;
  host: string;
  port: number;
  /** Per regional host; all windows must have room for a request to go out. */
  riotRateLimit: RateWindow[];
  riotQueueTimeoutMs: number;
  riotQueueMax: number;
  riotTimeoutMs: number;
  /** All API requests per client IP. */
  clientRateLimit: RateWindow[];
  /** Requests per client IP that need a Riot call (cache misses). */
  clientUpstreamLimit: RateWindow[];
  /** `{region}` is replaced by americas/asia/europe/sea. */
  riotBaseUrl: string;
  accountTtlMs: number;
  idsTtlMs: number;
  /** Negative cache for Riot 404s (unknown Riot ID, unknown match). */
  notFoundTtlMs: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
}

export class ConfigError extends Error {}

/** Conservative defaults per key type (Riot's own header format: `limit:seconds,...`). */
export const DEFAULT_RIOT_RATE_LIMIT: Record<KeyType, string> = {
  // Riot documents 20/1 s and 100/2 min for personal keys; current dev-key limits are not public
  // (riot-api.md §4/§9), so stay clearly below the personal-key numbers.
  development: '15:1,80:120',
  personal: '18:1,90:120',
  production: '450:10,27000:600',
};

export function parseRateWindows(name: string, spec: string): RateWindow[] {
  const windows: RateWindow[] = [];
  for (const part of spec.split(',')) {
    const m = /^\s*(\d{1,7}):(\d{1,6})\s*$/.exec(part);
    if (!m) throw new ConfigError(`${name}: expected "limit:seconds[,limit:seconds...]", got "${spec}"`);
    const limit = Number(m[1]);
    const seconds = Number(m[2]);
    if (limit < 1 || seconds < 1) throw new ConfigError(`${name}: limit and seconds must be >= 1`);
    windows.push({ limit, seconds });
  }
  return windows;
}

function intEnv(env: NodeJS.ProcessEnv, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  if (!/^\d+$/.test(raw)) throw new ConfigError(`${name} must be an integer`);
  const n = Number(raw);
  if (n < min || n > max) throw new ConfigError(`${name} must be between ${min} and ${max}`);
  return n;
}

function oneOf<T extends string>(env: NodeJS.ProcessEnv, name: string, values: readonly T[], fallback: T): T {
  const raw = env[name];
  if (raw === undefined || raw === '') return fallback;
  if (!(values as readonly string[]).includes(raw)) throw new ConfigError(`${name} must be one of ${values.join('|')}`);
  return raw as T;
}

/**
 * The Riot base URL may only point at Riot's regional hosts or at a loopback mock (tests, local checks),
 * so a mistyped env file can never send the key to a third party.
 */
export function checkRiotBaseUrl(value: string): string {
  if (value === 'https://{region}.api.riotgames.com') return value;
  let url: URL;
  try {
    url = new URL(value.replace('{region}', 'region'));
  } catch {
    throw new ConfigError('RIOT_BASE_URL is not a URL');
  }
  const loopback = url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]';
  if (url.protocol === 'http:' && loopback && value.includes('{region}')) return value.replace(/\/+$/, '');
  throw new ConfigError('RIOT_BASE_URL must be https://{region}.api.riotgames.com or a loopback http URL containing {region}');
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const keyType = oneOf(env, 'RIOT_KEY_TYPE', ['development', 'personal', 'production'] as const, 'development');
  const accessMode = oneOf(env, 'ACCESS_MODE', ['private', 'public'] as const, 'private');
  const key = (env.RIOT_API_KEY ?? '').trim();
  if (key && !/^[\x21-\x7e]{8,200}$/.test(key)) throw new ConfigError('RIOT_API_KEY contains invalid characters');

  const basicAuthUser = env.BASIC_AUTH_USER?.trim() || null;
  const basicAuthPassHash = env.BASIC_AUTH_PASS_HASH?.trim() || null;
  if (accessMode === 'private') {
    if (!basicAuthUser || !basicAuthPassHash) {
      throw new ConfigError('ACCESS_MODE=private requires BASIC_AUTH_USER and BASIC_AUTH_PASS_HASH');
    }
    if (basicAuthUser.includes(':')) throw new ConfigError('BASIC_AUTH_USER must not contain ":"');
    if (!basicAuthPassHash.startsWith('scrypt$')) {
      throw new ConfigError('BASIC_AUTH_PASS_HASH must be a scrypt hash (node src/cli.ts hash-password)');
    }
  }
  if (accessMode === 'public' && keyType !== 'production') {
    // Riot: "You may not maintain a public product with a development API key" (also personal keys).
    throw new ConfigError('ACCESS_MODE=public is only allowed with RIOT_KEY_TYPE=production');
  }

  const cacheDir = env.CACHE_DIR?.trim() || '/var/lib/lol-gold-value';
  if (!isAbsolute(cacheDir)) throw new ConfigError('CACHE_DIR must be an absolute path');

  return {
    riotApiKey: key || null,
    keyType,
    accessMode,
    basicAuthUser,
    basicAuthPassHash,
    cacheDir,
    retentionDays: intEnv(env, 'RETENTION_DAYS', 30, 1, 3650),
    host: '127.0.0.1',
    port: intEnv(env, 'PORT', 3300, 0, 65535),
    riotRateLimit: parseRateWindows('RIOT_RATE_LIMIT', env.RIOT_RATE_LIMIT?.trim() || DEFAULT_RIOT_RATE_LIMIT[keyType]),
    riotQueueTimeoutMs: intEnv(env, 'RIOT_QUEUE_TIMEOUT_MS', 10_000, 0, 120_000),
    riotQueueMax: intEnv(env, 'RIOT_QUEUE_MAX', 100, 1, 10_000),
    riotTimeoutMs: intEnv(env, 'RIOT_TIMEOUT_MS', 10_000, 100, 120_000),
    clientRateLimit: parseRateWindows('CLIENT_RATE_LIMIT', env.CLIENT_RATE_LIMIT?.trim() || '120:60'),
    clientUpstreamLimit: parseRateWindows('CLIENT_UPSTREAM_LIMIT', env.CLIENT_UPSTREAM_LIMIT?.trim() || '40:60'),
    riotBaseUrl: checkRiotBaseUrl(env.RIOT_BASE_URL?.trim() || 'https://{region}.api.riotgames.com'),
    accountTtlMs: 60 * 60 * 1000,
    idsTtlMs: 2 * 60 * 1000,
    notFoundTtlMs: 5 * 60 * 1000,
    logLevel: oneOf(env, 'LOG_LEVEL', ['debug', 'info', 'warn', 'error'] as const, 'info'),
  };
}
