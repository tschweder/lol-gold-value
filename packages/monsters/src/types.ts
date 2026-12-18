// Contract of data/generated/monsters.json (SPEC-dummy-runes-items-smite.md §2). Patch 16.23.1.
// Every number carries its source: 'bin' (CommunityDragon 16.23 character / item bins), 'ddragon' (Data Dragon
// 16.23.1 summoner.json), 'wiki' (League wiki, cached in packages/monsters/wiki-cache, quoted in src/facts.ts) or
// 'fixtures' (data/fixtures/riot match timelines, aggregate only).

export type Source = 'bin' | 'ddragon' | 'wiki' | 'fixtures' | 'stringtable';

/** stat(level) = base + perLevel × (level − 1) × (0.7025 + 0.0175 × (level − 1)) — the unit stat-growth curve. */
export interface GrowthStat {
  base: number;
  perLevel: number;
  source: Source;
}

export interface SmiteTier {
  id: 'smite' | 'unleashed' | 'primal';
  name: string;
  /** true damage to the target large / medium monster (epic monsters included) or enemy minion */
  monsterDamage: number;
  /** Primal Smite also hits the other monsters near the target; see `areaNote` */
  areaDamage: boolean;
  areaNote?: string;
  /** true damage when cast on an enemy pet (and, from Unleashed on, on an enemy champion) */
  petDamage: number;
  championDamage: number | null;
  championSlow: { amount: number; duration: number } | null;
  /** how the tier is reached: jungle-pet treats fed (null = the base spell) */
  upgradeAtTreats: number | null;
  /** icon file name(s) in img/summoner/ (Primal Smite has one per jungle pet) */
  icon: string;
  iconByPet?: Record<'scorchclaw' | 'gustwalker' | 'mosstomper', string>;
  sources: Record<string, Source>;
}

export interface Smite {
  key: string; // Data Dragon key
  id: number; // summoner spell id
  name: string;
  damageType: 'true';
  /** Smite in 16.23 does not scale with champion level: every tier is flat */
  scalesWithChampionLevel: false;
  /** no extra damage against epic monsters in 16.23 (the same flat number hits every large monster) */
  bonusVsEpic: null;
  /** "unaffected by damage amplifiers" (wiki) — no runes / items / Elder change it */
  unaffectedByDamageAmplifiers: boolean;
  cooldown: number; // static cooldown between casts, seconds
  charges: number;
  rechargeTime: number; // seconds per charge
  startingCharges: number;
  secondChargeStartsAt: number; // game time (s) at which the first recharge starts
  range: number;
  tiers: SmiteTier[];
  sources: Record<string, Source>;
  notes: string[];
}

export interface SpawnInfo {
  /** first spawn, game time in seconds (null = condition-based, see `condition`) */
  firstSpawn: number | null;
  /** respawn delay after a kill, seconds (null = does not respawn) */
  respawn: number | null;
  condition?: string;
  /** despawn game time (s) if not killed; despawnInCombat when fighting */
  despawn?: number;
  despawnInCombat?: number;
  /** several units per camp (Voidgrubs) */
  groupSize?: number;
  source: Source;
}

export interface HealthRow {
  level: number;
  health: number;
  armor: number;
  magicResist: number;
}

export interface WorkedValue {
  minute: number;
  averageChampionLevel: number;
  level: number;
  health: number;
}

export interface Monster {
  id: string;
  name: string;
  /** CommunityDragon character, e.g. sru_baron */
  character: string;
  kind: 'baron' | 'drake' | 'elder' | 'herald' | 'voidgrub';
  element?: 'air' | 'chemtech' | 'earth' | 'fire' | 'hextech' | 'water';
  tags: string[];
  smiteable: boolean;
  /** Baron / Drakes / Elder: the objectives the minigame names */
  minigame: boolean;
  icon: string; // file name in img/monster/
  startingLevel: number;
  maxLevel: number;
  /** Baron keeps levelling after spawning (out of combat for 30 s); the others take the camp level at spawn */
  levelsUpAfterSpawn: boolean;
  health: GrowthStat;
  armor: GrowthStat;
  magicResist: GrowthStat;
  healthRegen: { value: number; source: Source };
  attackDamage: GrowthStat;
  attackSpeed: number;
  spawn: SpawnInfo;
  /** health / armor / MR at every level from startingLevel to maxLevel */
  byLevel: HealthRow[];
  /** health at a given game minute, using meta.levelByMinute (an empirical average-champion-level curve) */
  worked: WorkedValue[];
  notes: string[];
}

export interface Disagreement {
  subject: string;
  bin: string;
  wiki: string;
  used: 'bin' | 'wiki' | 'neither';
  why: string;
}

export interface LevelByMinute {
  minute: number;
  averageChampionLevel: number;
  games: number;
}

export interface MonstersFile {
  meta: {
    patch: string;
    generatedAt: string;
    sources: Record<string, string>;
    iconDirs: { monster: string; summoner: string };
    growthFormula: { expression: string; source: string };
    monsterLevel: { rule: string; source: string };
    levelByMinute: { source: string; note: string; values: LevelByMinute[] };
    excluded: { character: string; why: string }[];
    counts: { monsters: number; minigame: number; disagreements: number };
  };
  smite: Smite;
  monsters: Monster[];
  disagreements: Disagreement[];
}
