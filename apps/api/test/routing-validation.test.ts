import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePlatform, PLATFORMS, platformOfMatchId, regionOfMatchId, SR_QUEUES } from '../src/platforms.ts';
import {
  parseGameName,
  parseMatchId,
  parseMatchListQuery,
  parseMatchQuery,
  parsePlatform,
  parsePuuid,
  parseTagLine,
  ValidationError,
} from '../src/validate.ts';
import { checkRiotBaseUrl, ConfigError, loadConfig, parseRateWindows } from '../src/config.ts';
import { ipKey, acceptsGzip, clientIp } from '../src/server.ts';
import { parseRetryAfter } from '../src/riot.ts';

test('match-id prefix → platform → regional host', () => {
  const cases: [string, string, string][] = [
    ['NA1_5625991781', 'na1', 'americas'],
    ['BR1_1', 'br1', 'americas'],
    ['LA1_1', 'la1', 'americas'],
    ['LA2_1', 'la2', 'americas'],
    ['KR_7000000000', 'kr', 'asia'],
    ['JP1_1', 'jp1', 'asia'],
    ['EUW1_7123456789', 'euw1', 'europe'],
    ['EUN1_1', 'eun1', 'europe'],
    ['TR1_1', 'tr1', 'europe'],
    ['RU_1', 'ru', 'europe'],
    ['ME1_1', 'me1', 'europe'],
    ['OC1_1', 'oc1', 'sea'],
    ['SG2_1', 'sg2', 'sea'],
    ['TW2_1', 'tw2', 'sea'],
    ['VN2_1', 'vn2', 'sea'],
    ['PH2_1', 'ph2', 'sea'],
    ['TH2_1', 'th2', 'sea'],
  ];
  for (const [id, platform, region] of cases) {
    assert.equal(platformOfMatchId(id), platform, id);
    assert.equal(regionOfMatchId(id), region, id);
  }
  assert.equal(platformOfMatchId('XX9_1'), null);
  assert.equal(regionOfMatchId('PBE1_1'), null);
});

test('Account-V1 never uses sea; SEA/OCE platforms resolve on asia', () => {
  for (const [id, info] of Object.entries(PLATFORMS)) {
    assert.notEqual(info.accountRegion, 'sea' as string, id);
    if (info.region !== 'sea') assert.equal(info.accountRegion, info.region, id);
  }
  assert.equal(PLATFORMS.oc1.accountRegion, 'asia');
});

test('platform ids are case-insensitive and otherwise strict', () => {
  assert.equal(normalizePlatform('EUW1'), 'euw1');
  assert.equal(parsePlatform('euw1'), 'euw1');
  for (const bad of ['euw', 'EUW', 'na', 'toString', '__proto__', 'constructor', '', 'euw1 ', 'euw1/..']) {
    assert.throws(() => parsePlatform(bad), ValidationError, bad);
  }
});

test('match id validation', () => {
  assert.equal(parseMatchId('NA1_5625991781'), 'NA1_5625991781');
  const bad = [
    'na1_5625991781', // lowercase
    'NA1-5625991781',
    'NA1_',
    '_123',
    'NA1_12a',
    'NA1_1/../../etc/passwd',
    '../NA1_1',
    'NA1_1.match.json',
    'XX1_123', // unknown prefix
    'NA1_' + '1'.repeat(40), // too long
    'NA1_1\n',
    'NA1_1%00',
  ];
  for (const b of bad) assert.throws(() => parseMatchId(b), ValidationError, JSON.stringify(b));
});

test('PUUID validation: exactly 78 base64url characters', () => {
  const ok = 'a'.repeat(40) + '-_' + 'Z9'.repeat(18);
  assert.equal(ok.length, 78);
  assert.equal(parsePuuid(ok), ok);
  for (const b of ['a'.repeat(77), 'a'.repeat(79), 'a'.repeat(77) + '/', 'a'.repeat(77) + '.', '']) {
    assert.throws(() => parsePuuid(b), ValidationError);
  }
});

test('Riot ID parts: length and charset', () => {
  assert.equal(parseGameName('Hide on bush'), 'Hide on bush');
  assert.equal(parseGameName('Luoyang Shuixi'), 'Luoyang Shuixi');
  assert.equal(parseGameName('불꽃남자'), '불꽃남자');
  assert.equal(parseGameName("D'Arcy.x_y-z"), "D'Arcy.x_y-z");
  assert.equal(parseGameName('ABCDEFGHIJKLMNOP'), 'ABCDEFGHIJKLMNOP'); // 16
  for (const b of ['', 'ABCDEFGHIJKLMNOPQ', ' lead', 'trail ', 'a/b', 'a#b', 'a\\b', 'a\u0000b', '<script>', 'a%2Fb', '..', 'a\nb']) {
    if (b === '..') {
      assert.equal(parseGameName(b), '..'); // dots are legal in names; it is only ever a URL-encoded path segment upstream
      continue;
    }
    assert.throws(() => parseGameName(b), ValidationError, JSON.stringify(b));
  }
  assert.equal(parseTagLine('NA1'), 'NA1');
  assert.equal(parseTagLine('310'), '310');
  assert.equal(parseTagLine('KR1'), 'KR1');
  assert.equal(parseTagLine('한국'), '한국');
  for (const b of ['', 'A', 'TOOLONG', 'N A', 'N-1', 'N/1', '#NA1']) assert.throws(() => parseTagLine(b), ValidationError, b);
});

test('match list query: start/count/queue', () => {
  const p = (s: string) => parseMatchListQuery(new URLSearchParams(s));
  assert.deepEqual(p(''), { start: 0, count: 20, queue: null });
  assert.deepEqual(p('start=40&count=10&queue=420'), { start: 40, count: 10, queue: 420 });
  for (const q of SR_QUEUES) assert.equal(p(`queue=${q}`).queue, q);
  for (const bad of ['count=21', 'count=0', 'count=-1', 'count=1e1', 'count=+5', 'count= 5', 'start=1001', 'start=abc', 'queue=450', 'queue=0', 'queue=700', 'queue=1700', 'foo=1', 'count=5&count=6', 'type=ranked']) {
    assert.throws(() => p(bad), ValidationError, bad);
  }
  assert.deepEqual(parseMatchQuery(new URLSearchParams('')), { includeTimeline: true });
  assert.deepEqual(parseMatchQuery(new URLSearchParams('timeline=0')), { includeTimeline: false });
  assert.throws(() => parseMatchQuery(new URLSearchParams('timeline=maybe')), ValidationError);
});

test('config: defaults, guards and rate-limit parsing', () => {
  const base = { BASIC_AUTH_USER: 'u', BASIC_AUTH_PASS_HASH: 'scrypt$16384$8$1$x$y' };
  const c = loadConfig(base);
  assert.equal(c.accessMode, 'private');
  assert.equal(c.keyType, 'development');
  assert.equal(c.port, 3300);
  assert.equal(c.host, '127.0.0.1');
  assert.equal(c.retentionDays, 30);
  assert.equal(c.cacheDir, '/var/lib/lol-gold-value');
  assert.equal(c.riotApiKey, null);
  assert.deepEqual(c.riotRateLimit, [{ limit: 15, seconds: 1 }, { limit: 80, seconds: 120 }]);
  assert.throws(() => loadConfig({}), ConfigError); // private without credentials
  assert.throws(() => loadConfig({ ACCESS_MODE: 'public' }), ConfigError); // public with a development key
  assert.throws(() => loadConfig({ ACCESS_MODE: 'public', RIOT_KEY_TYPE: 'personal' }), ConfigError);
  assert.equal(loadConfig({ ACCESS_MODE: 'public', RIOT_KEY_TYPE: 'production' }).accessMode, 'public');
  assert.throws(() => loadConfig({ ...base, BASIC_AUTH_PASS_HASH: 'plaintext' }), ConfigError);
  assert.throws(() => loadConfig({ ...base, CACHE_DIR: 'relative/dir' }), ConfigError);
  assert.throws(() => loadConfig({ ...base, RETENTION_DAYS: '0' }), ConfigError);
  assert.throws(() => loadConfig({ ...base, RIOT_KEY_TYPE: 'dev' }), ConfigError);
  assert.deepEqual(parseRateWindows('X', '20:1, 100:120'), [{ limit: 20, seconds: 1 }, { limit: 100, seconds: 120 }]);
  assert.throws(() => parseRateWindows('X', '20/1'), ConfigError);
  assert.equal(checkRiotBaseUrl('https://{region}.api.riotgames.com'), 'https://{region}.api.riotgames.com');
  assert.equal(checkRiotBaseUrl('http://127.0.0.1:9999/{region}'), 'http://127.0.0.1:9999/{region}');
  for (const bad of ['https://evil.example/{region}', 'http://127.0.0.1:9999', 'https://{region}.api.riotgames.com.evil.example', 'http://10.0.0.1/{region}']) {
    assert.throws(() => checkRiotBaseUrl(bad), ConfigError, bad);
  }
});

test('client IP: forwarded headers trusted only from loopback; IPv6 grouped by /64', () => {
  const req = (remoteAddress: string, headers: Record<string, string>) => ({ socket: { remoteAddress }, headers }) as never;
  assert.equal(clientIp(req('127.0.0.1', { 'x-real-ip': '203.0.113.7' })), '203.0.113.7');
  assert.equal(clientIp(req('127.0.0.1', { 'x-forwarded-for': '1.1.1.1, 198.51.100.2' })), '198.51.100.2');
  assert.equal(clientIp(req('::ffff:127.0.0.1', { 'x-real-ip': '203.0.113.7' })), '203.0.113.7');
  assert.equal(clientIp(req('10.0.0.5', { 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '203.0.113.7' })), '10.0.0.5');
  assert.equal(clientIp(req('127.0.0.1', { 'x-real-ip': 'not-an-ip' })), '127.0.0.1');
  assert.equal(ipKey('2001:db8:aa:bb:1:2:3:4'), '2001:db8:aa:bb::/64');
  assert.equal(ipKey('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(ipKey('::ffff:192.0.2.1'), '192.0.2.1');
});

test('Accept-Encoding and Retry-After parsing', () => {
  assert.equal(acceptsGzip('gzip, deflate, br'), true);
  assert.equal(acceptsGzip('br;q=1.0, gzip;q=0.5'), true);
  assert.equal(acceptsGzip('gzip;q=0'), false);
  assert.equal(acceptsGzip('identity'), false);
  assert.equal(acceptsGzip(undefined), false);
  assert.equal(parseRetryAfter('7'), 7000);
  assert.equal(parseRetryAfter('0.5'), 500);
  assert.equal(parseRetryAfter(new Date(Date.now() + 3000).toUTCString())! > 1000, true);
  assert.equal(parseRetryAfter('soon'), undefined);
  assert.equal(parseRetryAfter('999999'), 3_600_000);
});
