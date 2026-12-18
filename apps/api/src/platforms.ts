// Riot routing: platform ids, the regional cluster that serves Match-V5 for each, and the cluster used for
// Account-V1 lookups (Account-V1 has no `sea`; "you can query for any account in any region", so SEA/OCE
// platforms resolve Riot IDs on the nearest of americas/asia/europe). Source: docs/research/riot-api.md §1.

export type Region = 'americas' | 'asia' | 'europe' | 'sea';
export type AccountRegion = 'americas' | 'asia' | 'europe';

export interface PlatformInfo {
  /** Match-V5 regional routing value. */
  region: Region;
  /** Account-V1 routing value (nearest cluster that serves Account-V1). */
  accountRegion: AccountRegion;
}

/** Platform ids (lowercase, as in the platform hosts `{id}.api.riotgames.com`). */
export const PLATFORMS: Readonly<Record<string, PlatformInfo>> = Object.freeze({
  na1: { region: 'americas', accountRegion: 'americas' },
  br1: { region: 'americas', accountRegion: 'americas' },
  la1: { region: 'americas', accountRegion: 'americas' },
  la2: { region: 'americas', accountRegion: 'americas' },
  kr: { region: 'asia', accountRegion: 'asia' },
  jp1: { region: 'asia', accountRegion: 'asia' },
  euw1: { region: 'europe', accountRegion: 'europe' },
  eun1: { region: 'europe', accountRegion: 'europe' },
  tr1: { region: 'europe', accountRegion: 'europe' },
  ru: { region: 'europe', accountRegion: 'europe' },
  me1: { region: 'europe', accountRegion: 'europe' },
  oc1: { region: 'sea', accountRegion: 'asia' },
  sg2: { region: 'sea', accountRegion: 'asia' },
  tw2: { region: 'sea', accountRegion: 'asia' },
  vn2: { region: 'sea', accountRegion: 'asia' },
  // Merged into SG2, kept so that older match ids with these prefixes still route.
  ph2: { region: 'sea', accountRegion: 'asia' },
  th2: { region: 'sea', accountRegion: 'asia' },
});

export const REGIONS: readonly Region[] = ['americas', 'asia', 'europe', 'sea'];

/** Summoner's Rift matchmade queues served by the API (SPEC-match §1). Never custom games (queue 0). */
export const SR_QUEUES: readonly number[] = [400, 420, 430, 440, 480, 490];

/** Normalises a platform id (case-insensitive) or returns null if unknown. */
export function normalizePlatform(value: string): string | null {
  const id = value.toLowerCase();
  return Object.hasOwn(PLATFORMS, id) ? id : null;
}

export function platformInfo(platform: string): PlatformInfo {
  const info = PLATFORMS[platform];
  if (!info) throw new Error(`unknown platform ${platform}`);
  return info;
}

/** `EUW1_123` → `euw1`; null when the prefix is not a known platform. Expects an already-validated id. */
export function platformOfMatchId(matchId: string): string | null {
  const underscore = matchId.indexOf('_');
  if (underscore <= 0) return null;
  return normalizePlatform(matchId.slice(0, underscore));
}

/** Regional host that serves Match-V5 for this match id, or null. */
export function regionOfMatchId(matchId: string): Region | null {
  const platform = platformOfMatchId(matchId);
  return platform ? PLATFORMS[platform].region : null;
}
