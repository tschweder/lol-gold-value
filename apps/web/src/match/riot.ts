/** Riot vocabulary and small pure helpers for the match pages. */
import { n, type ItemEvent, type OwnedSpan, type RiotMatch, type RiotParticipant, type RiotTimeline } from './contract';

export const PLATFORMS = [
  { id: 'euw1', label: 'EUW', name: 'Europe West' },
  { id: 'eun1', label: 'EUNE', name: 'Europe Nordic & East' },
  { id: 'na1', label: 'NA', name: 'North America' },
  { id: 'kr', label: 'KR', name: 'Korea' },
  { id: 'jp1', label: 'JP', name: 'Japan' },
  { id: 'br1', label: 'BR', name: 'Brazil' },
  { id: 'la1', label: 'LAN', name: 'Latin America North' },
  { id: 'la2', label: 'LAS', name: 'Latin America South' },
  { id: 'oc1', label: 'OCE', name: 'Oceania' },
  { id: 'tr1', label: 'TR', name: 'Türkiye' },
  { id: 'ru', label: 'RU', name: 'Russia' },
  { id: 'me1', label: 'ME', name: 'Middle East' },
  { id: 'sg2', label: 'SEA', name: 'Southeast Asia' },
  { id: 'tw2', label: 'TW', name: 'Taiwan' },
  { id: 'vn2', label: 'VN', name: 'Vietnam' },
] as const;
export type PlatformId = (typeof PLATFORMS)[number]['id'];
export const DEFAULT_PLATFORM: PlatformId = 'euw1';
export const isPlatform = (v: string | null | undefined): v is PlatformId => PLATFORMS.some((p) => p.id === v);
export const platformLabel = (id: string): string => PLATFORMS.find((p) => p.id === id.toLowerCase())?.label ?? id.toUpperCase();

/** Summoner's Rift queues the API lists (SPEC-match §1). */
export const QUEUES: Record<number, string> = {
  400: 'Draft Pick', 420: 'Ranked Solo/Duo', 430: 'Blind Pick', 440: 'Ranked Flex', 480: 'Swiftplay', 490: 'Quickplay', 700: 'Clash',
};
export const queueName = (id: number): string => QUEUES[id] ?? `Queue ${id}`;
export const isSummonersRift = (m: RiotMatch): boolean => m.info.mapId === 11;

/** "Name#TAG" → parts; the tag may be omitted only when the name itself carries no '#'. */
export function parseRiotId(raw: string): { gameName: string; tagLine: string } | { error: string } {
  const s = raw.trim();
  if (!s) return { error: 'Enter a Riot ID such as Name#EUW.' };
  const i = s.lastIndexOf('#');
  if (i < 0) return { error: 'Add the tag after a # — a Riot ID looks like Name#EUW. You find yours under your name in the client.' };
  const gameName = s.slice(0, i).trim();
  const tagLine = s.slice(i + 1).trim();
  if (gameName.length < 3 || gameName.length > 16) return { error: 'The name before # has 3 to 16 characters.' };
  if (tagLine.length < 2 || tagLine.length > 5) return { error: 'The tag after # has 2 to 5 characters.' };
  return { gameName, tagLine };
}

export const riotId = (p: Pick<RiotParticipant, 'riotIdGameName' | 'riotIdTagline'>): string =>
  p.riotIdGameName ? `${p.riotIdGameName}${p.riotIdTagline ? `#${p.riotIdTagline}` : ''}` : 'Unknown player';

/** Game duration in seconds (before 11.20 Riot reported ms). */
export const durationSec = (m: RiotMatch): number => (m.info.gameDuration > 100_000 ? Math.round(m.info.gameDuration / 1000) : m.info.gameDuration);
export const fmtClock = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
export const fmtMs = (ms: number): string => fmtClock(Math.max(0, Math.round(ms / 1000)));

const rtf = typeof Intl !== 'undefined' && 'RelativeTimeFormat' in Intl ? new Intl.RelativeTimeFormat('en', { numeric: 'auto' }) : null;
export function fmtWhen(ts: number, now = Date.now()): string {
  const d = (now - ts) / 1000;
  if (rtf && d >= 0 && d < 7 * 86400) {
    if (d < 3600) return rtf.format(-Math.max(1, Math.round(d / 60)), 'minute');
    if (d < 86400) return rtf.format(-Math.round(d / 3600), 'hour');
    return rtf.format(-Math.round(d / 86400), 'day');
  }
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "16.16.804.9184" → "16.16". */
export const patchOf = (gameVersion: string): string => gameVersion.split('.').slice(0, 2).join('.');
/** Compares "16.16" with "16.23.1" on the first two parts. */
export const samePatch = (a: string, b: string): boolean => patchOf(a) === patchOf(b);

export const finalItems = (p: RiotParticipant): number[] => [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5].map(n);
export const trinket = (p: RiotParticipant): number => n(p.item6);
export const kda = (p: RiotParticipant): string => `${n(p.kills)} / ${n(p.deaths)} / ${n(p.assists)}`;
export const kdaRatio = (p: RiotParticipant): string => (n(p.deaths) === 0 ? 'Perfect' : ((n(p.kills) + n(p.assists)) / n(p.deaths)).toFixed(2));
export const cs = (p: RiotParticipant): number => n(p.totalMinionsKilled) + n(p.neutralMinionsKilled);
export const won = (m: RiotMatch, p: RiotParticipant): boolean => p.win ?? m.info.teams?.find((t) => t.teamId === p.teamId)?.win ?? false;
export const remake = (m: RiotMatch): boolean => durationSec(m) < 300;

/** The participant a PUUID played in this match. */
export const participantOf = (m: RiotMatch, puuid: string): RiotParticipant | undefined =>
  m.info.participants.find((p) => p.puuid === puuid) ?? m.info.participants[(m.metadata.participants ?? []).indexOf(puuid)];

/**
 * The player's item events, in order (purchases, sells, destroys, undos). Used for the purchase markers and by the
 * interim analysis; the engine replays the same events itself.
 */
export function itemEvents(tl: RiotTimeline, pid: number): ItemEvent[] {
  const out: ItemEvent[] = [];
  for (const f of tl.info.frames) for (const e of f.events ?? []) {
    if (e.participantId !== pid) continue;
    if (e.type === 'ITEM_PURCHASED') out.push({ t: e.timestamp, type: 'buy', itemId: n(e.itemId) });
    else if (e.type === 'ITEM_SOLD') out.push({ t: e.timestamp, type: 'sell', itemId: n(e.itemId) });
    else if (e.type === 'ITEM_DESTROYED') out.push({ t: e.timestamp, type: 'destroy', itemId: n(e.itemId) });
    else if (e.type === 'ITEM_UNDO') out.push({ t: e.timestamp, type: 'undo', itemId: n(e.beforeId) || n(e.afterId) });
  }
  return out.sort((a, b) => a.t - b.t);
}

/**
 * Ownership intervals per item id from the raw events: purchases open an interval, sells/destroys close the most
 * recent open one, an undo of a purchase deletes it, an undo of a sell reopens it.
 */
export function ownership(tl: RiotTimeline, pid: number, endMs: number): Map<number, OwnedSpan[]> {
  const spans = new Map<number, OwnedSpan[]>();
  const open = new Map<number, OwnedSpan[]>();
  const push = (m: Map<number, OwnedSpan[]>, id: number, s: OwnedSpan) => { const l = m.get(id) ?? []; l.push(s); m.set(id, l); };
  const closed: { id: number; span: OwnedSpan }[] = [];
  for (const f of tl.info.frames) for (const e of f.events ?? []) {
    if (e.participantId !== pid) continue;
    const id = n(e.itemId);
    if (e.type === 'ITEM_PURCHASED') push(open, id, { from: e.timestamp, to: endMs });
    else if (e.type === 'ITEM_SOLD' || e.type === 'ITEM_DESTROYED') {
      const s = open.get(id)?.pop();
      if (s) { s.to = e.timestamp; push(spans, id, s); closed.push({ id, span: s }); }
    } else if (e.type === 'ITEM_UNDO') {
      const before = n(e.beforeId), after = n(e.afterId);
      if (before && !after) open.get(before)?.pop(); // purchase undone: it was never owned
      else if (after) {
        // sell undone: reopen the interval it closed
        const i = closed.map((c) => c.id).lastIndexOf(after);
        if (i >= 0) {
          const { span } = closed.splice(i, 1)[0];
          const l = spans.get(after) ?? [];
          l.splice(l.indexOf(span), 1);
          span.to = endMs;
          push(open, after, span);
        }
      }
    }
  }
  for (const [id, l] of open) for (const s of l) push(spans, id, s);
  for (const l of spans.values()) l.sort((a, b) => a.from - b.from);
  return spans;
}
