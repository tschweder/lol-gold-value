// HTTP basic auth for ACCESS_MODE=private. The env file stores a scrypt hash, never the password:
//   scrypt$<N>$<r>$<p>$<salt base64>$<hash base64>      (node src/cli.ts hash-password)
// A successful header is remembered for 10 minutes (by its SHA-256) so scrypt does not run on every request.

import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const scrypt = (password: Buffer, salt: Buffer, keylen: number, opts: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) => scryptCb(password, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))));

const DEFAULTS = { N: 16384, r: 8, p: 1, keylen: 32 };
const MAX_PASSWORD_BYTES = 1024;

interface ParsedHash {
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
}

export function parseScryptHash(value: string): ParsedHash {
  const parts = value.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') throw new Error('not a scrypt$N$r$p$salt$hash string');
  const [N, r, p] = parts.slice(1, 4).map(Number);
  const salt = Buffer.from(parts[4], 'base64');
  const hash = Buffer.from(parts[5], 'base64');
  const pow2 = Number.isInteger(N) && N >= 1024 && N <= 1 << 20 && (N & (N - 1)) === 0;
  if (!pow2 || !(r >= 1 && r <= 32) || !(p >= 1 && p <= 16) || salt.length < 16 || hash.length < 16) {
    throw new Error('scrypt parameters out of range');
  }
  return { N, r, p, salt, hash };
}

function maxmem(N: number, r: number, p: number): number {
  return 128 * N * r * (p + 1) + 1024 * 1024;
}

export async function hashPassword(password: string): Promise<string> {
  if (!password) throw new Error('empty password');
  const salt = randomBytes(16);
  const { N, r, p, keylen } = DEFAULTS;
  const hash = await scrypt(Buffer.from(password, 'utf8'), salt, keylen, { N, r, p, maxmem: maxmem(N, r, p) });
  return `scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const h = parseScryptHash(stored);
  const pw = Buffer.from(password, 'utf8');
  if (pw.length > MAX_PASSWORD_BYTES) return false;
  const derived = await scrypt(pw, h.salt, h.hash.length, { N: h.N, r: h.r, p: h.p, maxmem: maxmem(h.N, h.r, h.p) });
  return timingSafeEqual(derived, h.hash);
}

/** Splits an `Authorization: Basic …` header; null when absent or malformed. */
export function parseBasicHeader(header: string | undefined): { user: string; pass: string } | null {
  if (!header) return null;
  const m = /^Basic +([A-Za-z0-9+/]+={0,2})$/i.exec(header.trim());
  if (!m || m[1].length > 4096) return null;
  const decoded = Buffer.from(m[1], 'base64').toString('utf8');
  const i = decoded.indexOf(':');
  if (i < 0) return null;
  return { user: decoded.slice(0, i), pass: decoded.slice(i + 1) };
}

const sha256 = (s: string) => createHash('sha256').update(s).digest();

export class BasicAuth {
  private readonly userDigest: Buffer;
  private readonly hash: string;
  private readonly ok = new Map<string, number>();
  private readonly now: () => number;

  constructor(user: string, passHash: string, now: () => number = Date.now) {
    parseScryptHash(passHash); // fail fast on a malformed hash
    this.userDigest = sha256(user);
    this.hash = passHash;
    this.now = now;
  }

  async check(header: string | undefined): Promise<boolean> {
    if (!header) return false;
    const key = sha256(header).toString('hex');
    const until = this.ok.get(key);
    if (until !== undefined && until > this.now()) return true;
    const creds = parseBasicHeader(header);
    if (!creds) return false;
    // Always run scrypt, so a wrong user name takes as long as a wrong password.
    const userOk = timingSafeEqual(sha256(creds.user), this.userDigest);
    const passOk = await verifyPassword(creds.pass, this.hash);
    if (!(userOk && passOk)) return false;
    if (this.ok.size > 256) this.ok.clear();
    this.ok.set(key, this.now() + 10 * 60 * 1000);
    return true;
  }
}
