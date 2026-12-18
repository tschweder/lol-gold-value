// Maintenance CLI.
//
//   node apps/api/src/cli.ts purge --older-than 30d      delete matches fetched more than 30 days ago (also: 12h)
//   node apps/api/src/cli.ts purge --all                 delete every cached match and timeline
//   node apps/api/src/cli.ts purge --match EUW1_123      delete one match (and its timeline)
//   node apps/api/src/cli.ts purge --puuid <puuid>       delete every cached match a player took part in (GDPR)
//   node apps/api/src/cli.ts hash-password               read a password (hidden prompt or stdin), print a scrypt hash
//
// Reads CACHE_DIR from the environment (default /var/lib/lol-gold-value). Run as the service user or root.

import { isAbsolute } from 'node:path';
import { MatchStore } from './cache.ts';
import { hashPassword } from './auth.ts';
import { parseMatchId, parsePuuid, ValidationError } from './validate.ts';

const USAGE = `usage:
  cli.ts purge --older-than <N>d|<N>h | --all | --match <matchId> | --puuid <puuid>
  cli.ts hash-password`;

function fail(message: string, code = 2): never {
  process.stderr.write(`${message}\n${code === 2 ? USAGE + '\n' : ''}`);
  process.exit(code);
}

export function parseDuration(value: string): number {
  const m = /^(\d{1,5})([dh])$/.exec(value);
  if (!m) throw new ValidationError('duration must look like 30d or 12h');
  const n = Number(m[1]);
  return n * (m[2] === 'd' ? 86_400_000 : 3_600_000);
}

async function purge(args: string[]): Promise<void> {
  const cacheDir = process.env.CACHE_DIR?.trim() || '/var/lib/lol-gold-value';
  if (!isAbsolute(cacheDir)) fail('CACHE_DIR must be an absolute path', 1);
  const store = new MatchStore(cacheDir);
  const [flag, value, ...extra] = args;
  if (extra.length) fail('purge takes exactly one option');
  try {
    switch (flag) {
      case '--older-than': {
        if (!value) fail('--older-than needs a duration');
        const removed = await store.purgeOlderThan(parseDuration(value));
        console.log(JSON.stringify({ action: 'purge', olderThan: value, removedFiles: removed }));
        return;
      }
      case '--all': {
        if (value) fail('--all takes no value');
        const removed = await store.purgeAll();
        console.log(JSON.stringify({ action: 'purge', all: true, removedFiles: removed }));
        return;
      }
      case '--match': {
        if (!value) fail('--match needs a match id');
        const id = parseMatchId(value);
        const removed = await store.purgeMatch(id);
        console.log(JSON.stringify({ action: 'purge', match: id, removedFiles: removed }));
        return;
      }
      case '--puuid': {
        if (!value) fail('--puuid needs a PUUID');
        const r = await store.purgePuuid(parsePuuid(value));
        console.log(JSON.stringify({ action: 'purge', puuid: 'given', matches: r.matches, removedFiles: r.removed }));
        return;
      }
      default:
        fail(`unknown purge option ${flag ?? '(none)'}`);
    }
  } catch (e) {
    if (e instanceof ValidationError) fail(e.message);
    throw e;
  }
}

async function readPassword(): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const c of stdin) chunks.push(c as Buffer);
    return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
  }
  process.stderr.write('Password (not echoed): ');
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve) => {
    let pw = '';
    const onData = (buf: Buffer) => {
      for (const ch of buf.toString('utf8')) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stderr.write('\n');
          resolve(pw);
          return;
        }
        if (ch === '\u0003') process.exit(130);
        if (ch === '\u007f' || ch === '\b') pw = pw.slice(0, -1);
        else pw += ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function main(argv: string[]): Promise<void> {
  const [command, ...rest] = argv;
  switch (command) {
    case 'purge':
      return purge(rest);
    case 'hash-password': {
      const pw = await readPassword();
      if (pw.length < 12) fail('password must be at least 12 characters', 1);
      console.log(await hashPassword(pw));
      return;
    }
    default:
      fail(command ? `unknown command ${command}` : 'missing command');
  }
}

await main(process.argv.slice(2));
