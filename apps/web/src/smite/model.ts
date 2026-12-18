/**
 * Smite trainer model (docs/SPEC-dummy-runes-items-smite.md §4, data from data/generated/monsters.json, patch 16.23):
 * - Smite does not scale with level: the tier sets its true damage to monsters (Smite 600, Unleashed 1000, Primal
 *   1400); 2 charges, 15 s between casts.
 * - Monster level = clamp(round(average champion level), the monster's starting level, 18); the game-time slider
 *   turns minutes into an average level with the data's `levelByMinute` (empirical), then the monster's `byLevel`.
 * - A round: the team drains the monster (steady damage + bursts, by difficulty); the enemy jungler (normal and up)
 *   smites once the monster is in range of their Smite, after a human-like reaction time. Your Smite kills when the
 *   monster's health is at or below its damage; earlier, it deals its damage and costs a charge (wasted).
 * The round is deterministic for a seed and steps on an absolute 5 ms grid, so a test clock and the animation frame
 * clock give the same result.
 */

export interface SmiteTier { id: string; name: string; monsterDamage: number; icon: string }
export interface MonsterRec {
  id: string; name: string; kind: string; element?: string; icon: string; minigame: boolean;
  startingLevel: number; maxLevel: number; health: { base: number; perLevel: number };
  spawn: { firstSpawn: number | null; respawn: number | null };
  byLevel: { level: number; health: number }[];
}
export interface MonsterData {
  meta: { patch: string; levelByMinute: { values: { minute: number; averageChampionLevel: number }[] } };
  smite: { cooldown: number; charges: number; rechargeTime: number; tiers: SmiteTier[] };
  monsters: MonsterRec[];
}

let cache: Promise<MonsterData> | null = null;
export function loadMonsters(): Promise<MonsterData> {
  cache ??= fetch(`${import.meta.env.BASE_URL}data/monsters.json`).then((r) => { if (!r.ok) throw new Error(`monsters.json: HTTP ${r.status}`); return r.json() as Promise<MonsterData>; });
  return cache;
}

/** Average champion level at a game minute (linear between the table's minutes; the last value after it). */
export function averageLevel(d: MonsterData, minute: number): number {
  const v = d.meta.levelByMinute.values;
  if (minute <= v[0].minute) return v[0].averageChampionLevel;
  for (let i = 1; i < v.length; i++) {
    if (minute <= v[i].minute) { const a = v[i - 1], b = v[i]; return a.averageChampionLevel + ((minute - a.minute) / (b.minute - a.minute)) * (b.averageChampionLevel - a.averageChampionLevel); }
  }
  return v[v.length - 1].averageChampionLevel;
}

export function monsterLevel(d: MonsterData, m: MonsterRec, minute: number): number {
  return Math.min(m.maxLevel, Math.max(m.startingLevel, Math.round(averageLevel(d, minute))));
}

/** The data's table; the growth formula as a fallback (base + perLevel × (L−1) × (0.7025 + 0.0175 × (L−1))). */
export function monsterHealth(m: MonsterRec, level: number): number {
  const row = m.byLevel.find((b) => b.level === level);
  if (row) return row.health;
  const n = level - 1;
  return m.health.base + m.health.perLevel * n * (0.7025 + 0.0175 * n);
}

/** Earliest sensible game minute per monster (first spawn; the Elder after four drakes). */
export function minMinute(m: MonsterRec): number {
  if (m.spawn.firstSpawn) return Math.ceil(m.spawn.firstSpawn / 60);
  return m.kind === 'elder' ? 25 : 5;
}

/** The art for each monster: `drake.<element>`, the Elder drake, the serpent for Baron. */
export function spriteFor(m: MonsterRec): string {
  if (m.kind === 'baron') return 'serpent';
  if (m.kind === 'elder') return 'drake.elder';
  const name = m.id.replace(/-drake$/, '');
  return `drake.${name}`;
}

export interface Difficulty {
  id: 'easy' | 'normal' | 'hard' | 'pro'; label: string; blurb: string;
  drain: [number, number];                 // seconds from the start to the Smite range (team damage)
  burstEvery: [number, number];            // seconds between team bursts
  burstSize: [number, number];             // a burst, as a share of the monster's max health
  startHp: [number, number];               // the round starts mid-fight
  enemy: null | { mean: number; sd: number; min: number };   // reaction time, ms
}
export const DIFFICULTIES: Difficulty[] = [
  { id: 'easy', label: 'Easy', blurb: 'Steady team damage, small bursts, no enemy jungler.', drain: [7, 9], burstEvery: [1.2, 2], burstSize: [0.01, 0.025], startHp: [0.5, 0.6], enemy: null },
  { id: 'normal', label: 'Normal', blurb: 'Bigger bursts; the enemy jungler smites about 450 ms after the monster is in range.', drain: [5.5, 7], burstEvery: [0.9, 1.6], burstSize: [0.02, 0.045], startHp: [0.45, 0.55], enemy: { mean: 450, sd: 90, min: 260 } },
  { id: 'hard', label: 'Hard', blurb: 'Fast drain and big bursts; the enemy reacts in about 320 ms.', drain: [4.5, 6], burstEvery: [0.7, 1.3], burstSize: [0.03, 0.06], startHp: [0.4, 0.5], enemy: { mean: 320, sd: 60, min: 200 } },
  { id: 'pro', label: 'Pro', blurb: 'Pro-level bursts; the enemy reacts in about 240 ms.', drain: [4, 5], burstEvery: [0.5, 1.1], burstSize: [0.04, 0.08], startHp: [0.38, 0.46], enemy: { mean: 240, sd: 40, min: 160 } },
];

/** mulberry32 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const between = (r: () => number, [a, b]: [number, number]) => a + (b - a) * r();

export type Outcome = 'secured' | 'stolen' | 'wasted' | 'late';
export interface Cast { t: number; hpBefore: number; kill: boolean; by: 'you' | 'enemy' }
export interface RoundResult { outcome: Outcome; t: number; marginMs?: number; hpAtSmite?: number; lateByMs?: number; earlyByHp?: number; enemyReactionMs?: number }

const STEP = 0.005;   // s

export class SmiteRound {
  readonly max: number;
  readonly threshold: number;          // your Smite damage
  readonly enemyThreshold: number;     // the enemy's (same tier)
  hp: number;
  t = 0;
  over: RoundResult | null = null;
  crossedAt: number | null = null;     // first time hp ≤ your threshold
  enemyAt: number | null = null;       // when the enemy smites
  enemyReactionMs: number | null = null;
  casts: Cast[] = [];
  charges: number;
  nextCastAt = 0;
  lastHitAt = -1;
  private dps: number;
  private bursts: { t: number; amount: number }[] = [];
  private bi = 0;
  private r: () => number;

  constructor(readonly opts: { maxHealth: number; smite: number; diff: Difficulty; seed: number; charges: number; recast: number }) {
    this.r = rng(opts.seed);
    this.max = opts.maxHealth;
    this.threshold = opts.smite;
    this.enemyThreshold = opts.smite;
    this.charges = opts.charges;
    const d = opts.diff;
    // start mid-fight, never already in range
    this.hp = Math.max(opts.smite * 2.2, this.max * between(this.r, d.startHp));
    const drain = between(this.r, d.drain);
    const toRange = this.hp - this.threshold;
    // steady damage carries ~60 % of the drain; bursts the rest (on average)
    this.dps = (0.6 * toRange) / drain;
    let t = between(this.r, d.burstEvery);
    while (t < 60) { this.bursts.push({ t, amount: this.max * between(this.r, d.burstSize) }); t += between(this.r, d.burstEvery); }
  }

  /** Move the clock to `t` (seconds), on the 5 ms grid. */
  advance(t: number): void {
    while (!this.over && this.t + STEP <= t + 1e-9) this.step();
  }

  private step(): void {
    const t1 = Math.round((this.t + STEP) * 1000) / 1000;
    let dmg = this.dps * STEP;
    while (this.bi < this.bursts.length && this.bursts[this.bi].t <= t1) { dmg += this.bursts[this.bi].amount; this.bi++; this.lastHitAt = t1; }
    this.hp = Math.max(0, this.hp - dmg);
    this.t = t1;
    this.check();
    if (!this.over && this.hp <= 0) this.finish('team');
  }

  private check(): void {
    if (this.crossedAt === null && this.hp <= this.threshold) this.crossedAt = this.t;
    const e = this.opts.diff.enemy;
    if (e && this.enemyAt === null && this.hp <= this.enemyThreshold) {
      // Box–Muller normal reaction time, floored at a human minimum
      const u = Math.max(1e-9, this.r()), v = this.r();
      const ms = Math.max(e.min, e.mean + e.sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v));
      this.enemyReactionMs = Math.round(ms);
      this.enemyAt = this.t + ms / 1000;
    }
    if (!this.over && this.enemyAt !== null && this.t >= this.enemyAt - 1e-9) {
      this.casts.push({ t: this.t, hpBefore: this.hp, kill: true, by: 'enemy' });
      this.hp = 0;
      this.finish('enemy');
    }
  }

  /** Your Smite at time `t`. Returns false when it cannot be cast (no charge, between casts, round over). */
  smite(t: number): { cast: boolean; kill?: boolean; readyIn?: number } {
    this.advance(t);
    if (this.over) return { cast: false };
    if (this.charges <= 0 || this.t < this.nextCastAt - 1e-9) return { cast: false, readyIn: Math.max(0, this.nextCastAt - this.t) };
    this.charges--;
    this.nextCastAt = this.t + this.opts.recast;
    const before = this.hp;
    if (before <= this.threshold) {
      this.casts.push({ t: this.t, hpBefore: before, kill: true, by: 'you' });
      this.hp = 0;
      this.finish('you');
      return { cast: true, kill: true };
    }
    this.casts.push({ t: this.t, hpBefore: before, kill: false, by: 'you' });
    this.hp = before - this.threshold;
    this.lastHitAt = this.t;
    this.check();
    return { cast: true, kill: false };
  }

  private finish(by: 'you' | 'enemy' | 'team'): void {
    const early = this.casts.find((c) => c.by === 'you' && !c.kill);
    const base = { t: this.t, enemyReactionMs: this.enemyReactionMs ?? undefined };
    if (by === 'you') {
      const kill = this.casts[this.casts.length - 1];
      this.over = { ...base, outcome: 'secured', marginMs: this.crossedAt !== null ? Math.round((kill.t - this.crossedAt) * 1000) : 0, hpAtSmite: Math.round(kill.hpBefore) };
    } else if (early) {
      this.over = { ...base, outcome: 'wasted', earlyByHp: Math.round(early.hpBefore - this.threshold), lateByMs: this.crossedAt !== null ? Math.round((this.t - this.crossedAt) * 1000) : undefined };
    } else if (by === 'enemy') {
      this.over = { ...base, outcome: 'stolen', lateByMs: this.crossedAt !== null ? Math.round((this.t - this.crossedAt) * 1000) : undefined };
    } else {
      this.over = { ...base, outcome: 'late', lateByMs: this.crossedAt !== null ? Math.round((this.t - this.crossedAt) * 1000) : undefined };
    }
  }
}

// ------------------------------------------------------------------ scores (this browser only)

export interface Scores { streak: number; played: number; secured: number; best: Record<string, { bestStreak: number; bestMs: number | null }> }
const SKEY = 'gv.smite.scores';
export function readScores(): Scores {
  try { const s = JSON.parse(localStorage.getItem(SKEY) ?? 'null'); if (s && typeof s.streak === 'number') return s; } catch { /* private mode */ }
  return { streak: 0, played: 0, secured: 0, best: {} };
}
export function recordResult(s: Scores, diff: string, r: RoundResult): Scores {
  const b = s.best[diff] ?? { bestStreak: 0, bestMs: null };
  const won = r.outcome === 'secured';
  const streak = won ? s.streak + 1 : 0;
  const next: Scores = {
    streak, played: s.played + 1, secured: s.secured + (won ? 1 : 0),
    best: { ...s.best, [diff]: { bestStreak: Math.max(b.bestStreak, streak), bestMs: won && r.marginMs !== undefined ? (b.bestMs === null ? r.marginMs : Math.min(b.bestMs, r.marginMs)) : b.bestMs } },
  };
  try { localStorage.setItem(SKEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

const KKEY = 'gv.smite.key';
/** C and X are site shortcuts; Escape / Enter / Space / Tab keep their usual jobs. */
export const bindable = (k: string) => /^[a-z0-9]$/i.test(k) && !/^[cx]$/i.test(k);
export function readKey(): string { try { const k = localStorage.getItem(KKEY); if (k && bindable(k)) return k.toLowerCase(); } catch { /* */ } return 'd'; }
export function writeKey(k: string): void { try { localStorage.setItem(KKEY, k.toLowerCase()); } catch { /* */ } }
