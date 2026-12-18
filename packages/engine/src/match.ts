// Match analysis (docs/SPEC-match.md §2): how much each item contributed to one player's game, distributing Riot's
// MEASURED totals (damage to champions by type per minute, damage taken per minute, total healing) with the engine's
// own model. Browser-safe, pure. The engine supplies the stat sheet, the fight model and the valuation (MatchServices).
//
// Method in short. The game is cut into pieces at every frame (60 s), item change, level-up and skill point. In each
// piece the measured damage (the frame delta, spread evenly over the frame) is split by the model's shares: the fight
// model is run at the player's ACTUAL stats (the engine's sheet of the items owned, plus a residual "runes, levels,
// buffs" bag that makes the sheet equal Riot's championStats) against the enemy team's average resistances; the
// stats are credited with the build attribution (secant over all of each stat, scaled so the stats claim exactly
// what they give together), each item gets its stat block's and passive grants' part of each stat, and its passives'
// own damage (procs, amplifiers, penetration) as evaluated by the item models. What the items do not claim is
// "base & kit". The shares of one piece sum to its measured damage exactly.

import { CONSTANTS } from './constants.ts';
import { evaluateEffect, resolveDamageType, resolveNum } from './effects.ts';
import type { EvalPoint, StatPricing } from './effects.ts';
import { effectiveResistance, rotate } from './rotation.ts';
import type { Mods, RotationResult } from './rotation.ts';
import { derive } from './stats.ts';
import type { Derived } from './stats.ts';
import type { StatBag, StatKey } from './stat-keys.ts';
import type { AbilitySlot, ChampionKit } from './kit-types.ts';
import type { Effect, ItemModel } from './model-types.ts';
import type { ItemRecord, Scenario, Step } from './types.ts';
import { runePageFromPerks } from './rune-types.ts';
import type { RunePage, RuneRecord } from './rune-types.ts';
import type {
  AnalyzeMatchInput, AnalyzeMatchOptions, DamageByType, MatchAnalysis, MatchItemContribution, MatchMinute, MatchRuneContribution, Mitigation,
  OwnedSpan, ReconciliationLine, RiotChampionStats, RiotEvent, RiotFrame, RiotParticipant,
} from './match-types.ts';

/** One owned item for the sheet: limits and unique passives already applied by the engine. */
export interface SheetEntry { itemId: number; model?: ItemModel; tun?: Record<string, number>; suppressed: Set<string>;
  /** set on a rune of the page: its index in the page (0 keystone … 6-8 shards); itemId is then the rune id */
  runeSlot?: number }
export interface MatchServices {
  patch: string;
  defaultScenario: Scenario;
  kitFor(championId: number, championName: string): ChampionKit | undefined;
  item(id: number): ItemRecord | undefined;
  modelOf(id: number): ItemModel | undefined;
  /** items that are a transformation of this one (Manamune → Muramana) */
  allTransforms(id: number): number[];
  skillOrder(kit: ChampionKit): AbilitySlot[] | undefined;
  /** the engine's stat sheet of these items for this champion: item stats + the stats their passives grant (three passes) */
  sheet(kit: ChampionKit, level: number, itemIds: number[], S: Scenario, ranks: Record<AbilitySlot, number>, tunables?: Record<number, Record<string, number>>, runePage?: RunePage):
    { bag: StatBag; perItem: Map<number, StatBag>; entries: SheetEntry[]; averaged: string[];
      /** ADDITIVE (runes): the stats each rune slot of the page puts on the sheet (index = page slot) */
      perRune?: StatBag[] };
  /** the item's valuation for this champion at the stage whose gold is nearest `gold` (bruiser target), with the page */
  goldValue(itemId: number, kitId: string, gold: number, runePage?: RunePage): number;
  /** ADDITIVE (runes): the rune's record from runes.json, and whether a rune model exists for it */
  rune?(id: number): RuneRecord | undefined;
  /** ADDITIVE (rune round 2): the stage of the preset nearest a level (stage-dependent tunable defaults) */
  stageForLevel?(level: number): Scenario['stage'];
  hasRuneModel?(id: number): boolean;
}

const ZERO = (): DamageByType => ({ physical: 0, magic: 0, true: 0 });
const ZM = (): Mitigation => ({ armor: 0, mr: 0, other: 0 });
const TYPES = ['physical', 'magic', 'true'] as const;
const n = (x: number | undefined) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const fmt = (x: number) => Math.round(x).toLocaleString('en-US');
const SLOT_OF: Record<number, AbilitySlot> = { 1: 'Q', 2: 'W', 3: 'E', 4: 'R' };
/** Stats that do not change damage dealt in the fight model: no secant needed. */
const NO_DAMAGE_STATS: ReadonlySet<string> = new Set(['moveSpeedFlat', 'moveSpeedPercent', 'tenacityPercent', 'slowResistPercent', 'goldPer10',
  'baseHealthRegenPercent', 'healthRegenFlatPerSecond', 'summonerSpellHaste', 'lifeStealPercent', 'omnivampPercent', 'physicalVampPercent',
  'healShieldPowerPercent', 'baseManaRegenPercent', 'armor', 'magicResist']);
const ACTIVE_NAMES: Record<string, number> = { itemknightsvow: 3109, itemredemption: 3107 };

interface Instance { itemId: number; from: number; to?: number; closedBy?: 'sell' | 'destroy' | 'undo' | 'end'; removed?: boolean }

/** Replay the item events of one participant into ownership instances (an item can be owned more than once). */
export function replayInventory(events: RiotEvent[], participantId: number, durationMs: number, transformOf: (id: number) => number[], upgradeAtEnd: (id: number) => number[] = () => []): { instances: Instance[]; ignored: number } {
  const evs = events.filter((e) => e.participantId === participantId && (e.type === 'ITEM_PURCHASED' || e.type === 'ITEM_SOLD' || e.type === 'ITEM_DESTROYED' || e.type === 'ITEM_UNDO'));
  const all: Instance[] = [];
  const destroyedAt = new Map<number, Instance[]>();
  let ignored = 0;
  const open = (id: number) => { for (let i = all.length - 1; i >= 0; i--) if (all[i].itemId === id && all[i].to === undefined && !all[i].removed) return all[i]; return undefined; };
  for (let k = 0; k < evs.length; k++) {
    const e = evs[k];
    const t = e.timestamp;
    if (e.type === 'ITEM_PURCHASED' && e.itemId) all.push({ itemId: e.itemId, from: t });
    else if ((e.type === 'ITEM_SOLD' || e.type === 'ITEM_DESTROYED') && e.itemId) {
      let inst = open(e.itemId);
      // a destroyed item becomes its transformation (Seeker's Armguard → Shattered Armguard, Manamune → Muramana, the
      // support quest's stages), or the free upgrade it ends the game as, when nothing is bought at the same moment
      const boughtNow = evs.some((x) => x.timestamp === t && x.type === 'ITEM_PURCHASED');
      const targets = e.type === 'ITEM_DESTROYED' && !boughtNow ? [...transformOf(e.itemId), ...upgradeAtEnd(e.itemId)] : [];
      // an item the game hands out without a purchase event (the support quest item at the start) was owned from the start
      if (!inst && targets.length) { inst = { itemId: e.itemId, from: 0 }; all.push(inst); }
      if (!inst) { ignored++; continue; }
      inst.to = t; inst.closedBy = e.type === 'ITEM_SOLD' ? 'sell' : 'destroy';
      if (e.type === 'ITEM_DESTROYED') {
        destroyedAt.set(t, [...(destroyedAt.get(t) ?? []), inst]);
        if (targets.length) all.push({ itemId: targets[0], from: t });
      }
    } else if (e.type === 'ITEM_UNDO') {
      const before = n(e.beforeId), after = n(e.afterId);
      if (before && !after) {
        // undo of a purchase: the item was never really bought; the components it consumed come back
        const inst = open(before);
        if (!inst) { ignored++; continue; }
        inst.removed = true;
        for (const c of destroyedAt.get(inst.from) ?? []) if (c !== inst && c.closedBy === 'destroy') { c.to = undefined; c.closedBy = undefined; }
      } else if (!before && after) {
        // undo of a sale: the item comes back
        for (let i = all.length - 1; i >= 0; i--) if (all[i].itemId === after && all[i].closedBy === 'sell') { all[i].to = undefined; all[i].closedBy = undefined; break; }
      } else ignored++;
    }
  }
  for (const i of all) if (i.to === undefined && !i.removed) { i.to = durationMs; i.closedBy = 'end'; }
  return { instances: all.filter((i) => !i.removed && (i.to ?? 0) > i.from), ignored };
}

function damageByType(r: RotationResult): DamageByType {
  const out = ZERO();
  for (const c of r.components) out[c.damageType] += c.dealt;
  return out;
}

export function analyzeMatchWith(svc: MatchServices, input: AnalyzeMatchInput, opts: AnalyzeMatchOptions = {}): MatchAnalysis {
  const { match, timeline, participantId } = input;
  const warnings: string[] = [];
  const P = match.info.participants.find((p) => p.participantId === participantId);
  if (!P) throw new Error(`No participant ${participantId} in match ${match.metadata.matchId}`);
  const kit = svc.kitFor(P.championId, P.championName);
  if (!kit) throw new Error(`No champion kit for ${P.championName} (${P.championId})`);
  if (kit.parseQuality !== 'full') warnings.push(`${kit.name}'s kit data is ${kit.parseQuality}: the split between base & kit and items is less certain.`);
  // the player's rune page and the end-of-game rune values (docs/SPEC-runes.md §2)
  const perks = runePageFromPerks(P.perks);
  const runePage = perks?.page;
  const runeSlots = runePage ? [...runePage.perks, ...runePage.shards] : [];
  const frames: RiotFrame[] = timeline.info.frames ?? [];
  if (frames.length < 2) throw new Error('The timeline has fewer than two frames');
  const durationMs = Math.max(n(match.info.gameDuration) * 1000, frames[frames.length - 1].timestamp);
  const gamePatch = match.info.gameVersion.split('.').slice(0, 2).join('.');
  const dataPatch = svc.patch;
  const patchMismatch = gamePatch !== dataPatch.split('.').slice(0, 2).join('.');
  if (patchMismatch) warnings.push(`The game was played on patch ${gamePatch}; items are valued with the site's ${dataPatch} data. Items that no longer exist are not modelled${opts.patchItems ? ', items whose text changed since are marked' : '; changes to an item\'s numbers between the two patches are not detected (no item data for that patch)'}.`);
  const team = P.teamId;
  const enemies = match.info.participants.filter((p) => p.teamId !== team).map((p) => String(p.participantId));
  const events = frames.flatMap((f) => f.events ?? []);
  const S0 = svc.defaultScenario;
  const fight = S0.fightInterval;

  // ---- inventory
  const transformOf = (id: number) => [...svc.allTransforms(id)];
  const endSlots = [P.item0, P.item1, P.item2, P.item3, P.item4, P.item5, P.item6].map(n).filter((x) => x > 0);
  const upgradeAtEnd = (id: number) => endSlots.filter((x) => svc.item(x)?.freeUpgradeOf === id);
  const { instances, ignored } = replayInventory(events, participantId, durationMs, transformOf, upgradeAtEnd);
  if (ignored) warnings.push(`${ignored} item event(s) referred to items not in the replayed inventory and were ignored (role-quest items, transforms the timeline does not report).`);
  const isAttributed = (id: number) => { const it = svc.item(id); return !!it && it.class !== 'consumable' && it.class !== 'trinket'; };
  const endItems = [P.item0, P.item1, P.item2, P.item3, P.item4, P.item5].map(n).filter((x) => x > 0);
  const openAtEnd = instances.filter((i) => i.closedBy === 'end').map((i) => i.itemId);
  let missingFromReplay = endItems.filter((id) => !openAtEnd.includes(id));
  let extraInReplay = openAtEnd.filter((id) => !endItems.includes(id) && id !== n(P.item6) && isAttributed(id));
  // free upgrades (tier-3 boots, support quest stages) happen without an event: the item the replay holds was upgraded
  for (const x of [...missingFromReplay]) {
    const from = svc.item(x)?.freeUpgradeOf;
    if (from !== undefined && extraInReplay.includes(from)) {
      missingFromReplay = missingFromReplay.filter((y) => y !== x);
      extraInReplay = extraInReplay.filter((y) => y !== from);
      warnings.push(`${svc.item(from)?.name ?? from} was upgraded to ${svc.item(x)?.name ?? x} at a time the timeline does not record; it is analysed as ${svc.item(from)?.name ?? from} throughout.`);
    }
  }
  if (missingFromReplay.length || extraInReplay.length) warnings.push(`The replayed inventory differs from the end-of-game items: ${missingFromReplay.length ? `missing ${missingFromReplay.join(', ')}` : ''}${missingFromReplay.length && extraInReplay.length ? '; ' : ''}${extraInReplay.length ? `extra ${extraInReplay.join(', ')}` : ''}.`);
  const changed = new Set<number>();
  if (opts.patchItems) for (const pi of opts.patchItems) { const it = svc.item(pi.id); if (it && it.textHash !== pi.textHash) changed.add(pi.id); }

  // ---- level and skill points over time
  const levelUps = events.filter((e) => e.type === 'LEVEL_UP' && e.participantId === participantId).map((e) => ({ t: e.timestamp, level: n(e.level) }));
  const skillUps = events.filter((e) => e.type === 'SKILL_LEVEL_UP' && e.participantId === participantId && (e.levelUpType ?? 'NORMAL') === 'NORMAL' && SLOT_OF[n(e.skillSlot)]).map((e) => ({ t: e.timestamp, slot: SLOT_OF[n(e.skillSlot)] }));
  const levelAt = (t: number) => { let l = 1; for (const u of levelUps) if (u.t <= t) l = Math.max(l, u.level); return Math.min(18, l); };
  const ranksAt = (t: number) => {
    const r: Record<AbilitySlot, number> = { Q: 0, W: 0, E: 0, R: 0 };
    for (const u of skillUps) if (u.t <= t) r[u.slot] = Math.min(kit.abilities[u.slot].maxRank, r[u.slot] + 1);
    return r;
  };
  const ownedAt = (t: number) => instances.filter((i) => i.from <= t && t < (i.to ?? durationMs) && isAttributed(i.itemId)).map((i) => i.itemId).sort((a, b) => a - b);

  // ---- frames: actual stats, enemy average, measured cumulative damage
  const pf = (f: RiotFrame, id: string) => f.participantFrames?.[id] ?? {};
  const enemyAvg = (f: RiotFrame) => {
    const s = enemies.map((id) => pf(f, id).championStats ?? {});
    const avg = (k: keyof RiotChampionStats) => s.reduce((t, x) => t + n(x[k]), 0) / Math.max(1, s.length);
    return { armor: avg('armor'), magicResist: avg('magicResist'), health: avg('healthMax'), armorPen: avg('armorPen'), armorPenPercent: avg('armorPenPercent'), magicPen: avg('magicPen'), magicPenPercent: avg('magicPenPercent') };
  };
  const me = String(participantId);
  // Some games report abilityHaste as 0 for everyone in every frame: then the field is not populated and the engine's
  // own haste is used.
  const hasteReported = frames.some((f) => Object.values(f.participantFrames ?? {}).some((x) => n(x.championStats?.abilityHaste) > 0));
  if (!hasteReported) warnings.push('Riot reports ability haste as 0 for every player in this game\'s timeline; the engine\'s own ability haste of the items is used.');

  // the residual "runes, levels, buffs" bag at a frame: Riot's total stats minus the engine's sheet of the same items and level
  const residualCache = new Map<number, { bag: StatBag; model: Derived; actual: RiotChampionStats; key: string }>();
  const stateKey = (t: number) => `${levelAt(t)}|${ownedAt(t).join(',')}`;
  const sheetCache = new Map<string, ReturnType<MatchServices['sheet']>>();
  const runeModels = new Map<number, ItemModel>();     // rune slot → the rune's effects as the sheet carries them
  const sheetFor = (t: number, S: Scenario) => {
    const key = `${stateKey(t)}|${JSON.stringify(ranksAt(t))}`;
    let sh = sheetCache.get(key);
    if (!sh) {
      sh = svc.sheet(kit, levelAt(t), ownedAt(t), S, ranksAt(t), opts.tunables, runePage); sheetCache.set(key, sh);
      for (const a of sh.averaged) if (!warnings.includes(a)) warnings.push(a);
      for (const e of sh.entries) if (e.runeSlot !== undefined && e.model && !runeModels.has(e.runeSlot)) runeModels.set(e.runeSlot, e.model);
    }
    return sh;
  };
  const residualAt = (k: number) => {
    let hit = residualCache.get(k);
    if (hit) return hit;
    const f = frames[k];
    const t = Math.min(f.timestamp, durationMs - 1);
    const actual = pf(f, me).championStats ?? {};
    const S = { ...S0, level: levelAt(t), baselineGold: 0, ...(svc.stageForLevel ? { stage: svc.stageForLevel(levelAt(t)) } : {}) };
    const sh = sheetFor(t, S);
    const d = derive(kit, levelAt(t), sh.bag);
    const bag: StatBag = {
      attackDamage: n(actual.attackDamage) - d.AD,
      abilityPower: n(actual.abilityPower) - d.AP,
      armor: n(actual.armor) - d.armor,
      magicResist: n(actual.magicResist) - d.mr,
      health: n(actual.healthMax) - d.health,
      abilityHaste: hasteReported ? n(actual.abilityHaste) - d.abilityHaste : 0,
      // Riot's attackSpeed is 100 + bonus attack speed % (100 for every champion at level 1 without items)
      attackSpeedPercent: n(actual.attackSpeed) > 0 ? (n(actual.attackSpeed) - 100) - d.bonusAttackSpeedPercent : 0,
      lethality: n(actual.armorPen) - d.lethality,
      armorPenPercent: n(actual.armorPenPercent) - d.armorPenPercent,
      magicPenFlat: n(actual.magicPen) - d.magicPenFlat,
      magicPenPercent: n(actual.magicPenPercent) - d.magicPenPercent,
      lifeStealPercent: n(actual.lifesteal) - d.lifeSteal * 100,
      omnivampPercent: n(actual.omnivamp) - d.omnivamp * 100,
      physicalVampPercent: n(actual.physicalVamp) - d.physicalVamp * 100,
      ...(kit.usesMana ? { mana: n(actual.powerMax) - d.mana } : {}),
    };
    hit = { bag, model: d, actual, key: stateKey(t) };
    residualCache.set(k, hit);
    return hit;
  };

  // ---- pieces
  const cuts = new Set<number>();
  for (const f of frames) cuts.add(Math.min(f.timestamp, durationMs));
  for (const i of instances) if (isAttributed(i.itemId)) { cuts.add(i.from); cuts.add(Math.min(i.to ?? durationMs, durationMs)); }
  for (const u of levelUps) cuts.add(u.t);
  for (const u of skillUps) cuts.add(u.t);
  const sortedCuts = [...cuts].filter((t) => t >= 0 && t <= durationMs).sort((a, b) => a - b);

  const items = new Map<number, { damage: DamageByType; mitigated: Mitigation; selfHeal: number; allyHeal: number; allyShield: number; valueTime: number; valueSum: number }>();
  const itemRow = (id: number) => { let r = items.get(id); if (!r) { r = { damage: ZERO(), mitigated: ZM(), selfHeal: 0, allyHeal: 0, allyShield: 0, valueTime: 0, valueSum: 0 }; items.set(id, r); } return r; };
  const runeRows = runeSlots.map(() => ({ damage: ZERO(), mitigated: ZM(), selfHeal: 0, allyHeal: 0, allyShield: 0 }));
  const base = { damage: ZERO(), mitigated: ZM() };
  const perMinute: MatchMinute[] = [];
  let overClaims = 0;
  const statSums = new Map<string, { a: number; m: number; c: number }>();
  const noPricing = (): StatPricing => ({ gold: 0, fit: 1, price: 0, cross: 0 });
  const rotCache = new Map<string, RotationResult>();
  const rot = (bag: StatBag, level: number, S: Scenario, mods: Mods) => {
    const key = `${level}|${S.target.armor}|${S.target.magicResist}|${S.target.maxHealth}|${JSON.stringify(mods.ranks)}|${JSON.stringify(bag)}`;
    let r = rotCache.get(key);
    if (!r) { r = rotate(kit, level, bag, S, mods); rotCache.set(key, r); }
    return r;
  };
  const skillOrder = svc.skillOrder(kit);

  for (let k = 1; k < frames.length; k++) {
    const a0 = frames[k - 1].timestamp, a1 = Math.min(frames[k].timestamp, durationMs);
    if (!(a1 > a0)) continue;
    const d0 = pf(frames[k - 1], me).damageStats ?? {}, d1 = pf(frames[k], me).damageStats ?? {};
    const delta = (key: string) => Math.max(0, n((d1 as Record<string, number>)[key]) - n((d0 as Record<string, number>)[key]));
    const dealt: DamageByType = { physical: delta('physicalDamageDoneToChampions'), magic: delta('magicDamageDoneToChampions'), true: delta('trueDamageDoneToChampions') };
    const taken: DamageByType = { physical: delta('physicalDamageTaken'), magic: delta('magicDamageTaken'), true: delta('trueDamageTaken') };
    const doneAll = { physical: delta('physicalDamageDone'), total: delta('totalDamageDone') };
    const e0 = enemyAvg(frames[k - 1]), e1 = enemyAvg(frames[k]);
    const enemy = { armor: (e0.armor + e1.armor) / 2, magicResist: (e0.magicResist + e1.magicResist) / 2, health: (e0.health + e1.health) / 2,
      armorPen: (e0.armorPen + e1.armorPen) / 2, armorPenPercent: (e0.armorPenPercent + e1.armorPenPercent) / 2, magicPen: (e0.magicPen + e1.magicPen) / 2, magicPenPercent: (e0.magicPenPercent + e1.magicPenPercent) / 2 };
    const minute: MatchMinute = { minute: k, from: a0, to: a1, level: levelAt(a1 - 1), items: ownedAt(a1 - 1), actual: {}, model: {}, enemy,
      measured: { dealt, taken }, itemDamage: [], base: ZERO(), itemMitigated: [], baseMitigated: ZM() };
    const minuteItems = new Map<number, { damage: DamageByType; mitigated: Mitigation }>();
    const mi = (id: number) => { let r = minuteItems.get(id); if (!r) { r = { damage: ZERO(), mitigated: ZM() }; minuteItems.set(id, r); } return r; };
    const minuteRunes = runeSlots.map(() => ZERO());

    const pieces = sortedCuts.filter((t) => t > a0 && t < a1);
    const bounds = [a0, ...pieces, a1];
    for (let p = 0; p + 1 < bounds.length; p++) {
      const t0 = bounds[p], t1 = bounds[p + 1];
      if (!(t1 > t0)) continue;
      const f = (t1 - t0) / (a1 - a0);
      const level = levelAt(t0), ranks = ranksAt(t0), owned = [...new Set(ownedAt(t0))];
      const S: Scenario = { ...S0, id: 'match', level, baselineGold: 0, ...(svc.stageForLevel ? { stage: svc.stageForLevel(level) } : {}),
        target: { maxHealth: Math.max(1, enemy.health), armor: enemy.armor, magicResist: enemy.magicResist, avgHealthPercent: S0.target.avgHealthPercent } };
      const sh = sheetFor(t0, S);
      // residual from the frame whose state matches this piece (the end frame if it does, else the start frame)
      const resEnd = residualAt(k), resStart = residualAt(k - 1);
      const res = resEnd.key === stateKey(t0) ? resEnd : resStart.key === stateKey(t0) ? resStart : resEnd;
      const full: StatBag = { ...sh.bag };
      for (const key in res.bag) full[key as StatKey] = (full[key as StatKey] ?? 0) + (res.bag[key as StatKey] ?? 0);
      const mods: Mods = { utilityRef: 0, ranks, ...(skillOrder ? { skillOrder } : {}) };
      const r = rot(full, level, S, mods);
      const bare = rot({}, level, S, mods);
      const dmg = damageByType(r), dmg0 = damageByType(bare);

      // stat attribution: secant over all of each stat, rescaled per damage type so the stats claim the joint gain
      const statClaim = new Map<StatKey, DamageByType>();
      const sum = ZERO();
      for (const key in full) {
        const s = key as StatKey;
        const A = full[s] ?? 0;
        if (Math.abs(A) < 1e-9 || NO_DAMAGE_STATS.has(s)) continue;
        const without = rot({ ...full, [s]: 0 }, level, S, mods);
        const dw = damageByType(without);
        const c = ZERO();
        for (const ty of TYPES) { c[ty] = Math.max(0, dmg[ty] - dw[ty]); sum[ty] += c[ty]; }
        statClaim.set(s, c);
      }
      const kShare = ZERO();
      for (const ty of TYPES) { const joint = Math.max(0, dmg[ty] - dmg0[ty]); kShare[ty] = sum[ty] > joint && sum[ty] > 1e-9 ? joint / sum[ty] : 1; }

      // items' and runes' passives: their own damage in the fight (procs, amplifiers, penetration, cooldown refunds).
      // Contributors are keyed "i<itemId>" (items) and "r<slot>" (rune slots of the page: rune and item ids overlap).
      const pt = { kit, S, bag: full, preAmpBag: full, r, O0: 1, E0: 1, GPO: 0, GPE: 0, ally: { rawHealth: 1 }, price: () => 0, statGold: noPricing,
        tunables: undefined, tunableValues: undefined, ranks, ...(skillOrder ? { skillOrder } : {}), utilityRef: 0 } as EvalPoint;
      const passive = new Map<string, DamageByType>();
      const otherMit = new Map<string, number>();
      const selfHeal = new Map<string, number>(), allyHeal = new Map<string, number>(), allyShield = new Map<string, number>();
      const mix = (v: number): DamageByType => { const tot = dmg.physical + dmg.magic + dmg.true; return tot > 0 ? { physical: v * dmg.physical / tot, magic: v * dmg.magic / tot, true: v * dmg.true / tot } : ZERO(); };
      const perFight = (t1 - t0) / 1000 / fight;          // fights in this piece (one every fightInterval)
      const takenPiece = { physical: taken.physical * f, magic: taken.magic * f, true: taken.true * f };
      const takenTotal = takenPiece.physical + takenPiece.magic + takenPiece.true;
      const add = (m: Map<string, number>, key: string, v: number) => m.set(key, (m.get(key) ?? 0) + v);
      for (const e of sh.entries) {
        const key = e.runeSlot !== undefined ? `r${e.runeSlot}` : `i${e.itemId}`;
        for (const ps of e.model?.passives ?? []) {
          if (e.suppressed.has(ps.ref)) continue;
          for (const ef of ps.effects) {
            if (e.suppressed.has(`${ps.ref}/${ef.id}`)) continue;
            const ben = (ef as { beneficiary?: string }).beneficiary ?? 'self';
            const point = { ...pt, tunables: e.model?.tunables, tunableValues: e.tun } as EvalPoint;
            if (ef.type === 'damage' || ef.type === 'damageAmp' || ef.type === 'penetration' || ef.type === 'cooldownRefund') {
              if (ben === 'ally' || ben === 'oneAlly') continue;
              const res2 = evaluateEffect(ef, point);
              if (!(res2.dO > 0)) continue;
              let split: DamageByType;
              if (ef.type === 'damage') split = { ...ZERO(), [resolveDamageType(ef.damageType, kit, r.d)]: res2.dO };
              else if (ef.type === 'penetration') split = /^(armor|lethality)/.test(ef.kind) ? { ...ZERO(), physical: res2.dO } : { ...ZERO(), magic: res2.dO };
              else if (ef.type === 'damageAmp' && (ef.appliesTo === 'physical' || ef.appliesTo === 'magic')) split = { ...ZERO(), [ef.appliesTo]: res2.dO };
              else split = mix(res2.dO);
              const cur = passive.get(key) ?? ZERO();
              for (const ty of TYPES) cur[ty] += split[ty];
              passive.set(key, cur);
            } else if (ef.type === 'shield' || ef.type === 'heal') {
              // per fight, as health: the holder's own (shields: mitigation; heals: healing) or the allies'
              const asSelf = ben === 'self' ? ef : ({ ...ef, beneficiary: 'self' } as Effect);
              const res2 = evaluateEffect(asSelf, point);
              const health = Math.max(0, res2.dE / Math.max(1e-9, r.ehpMult)) * perFight;
              if (!(health > 0)) continue;
              const allies = ben === 'oneAlly' ? 1 : ben === 'ally' || ben === 'team' ? S.alliesAffected : 0;
              if (ben === 'self' || ben === 'team') {
                if (ef.type === 'shield') add(otherMit, key, health);
                else add(selfHeal, key, health);
              }
              if (allies > 0) {
                if (ef.type === 'shield') add(allyShield, key, health * allies);
                else add(allyHeal, key, health * allies);
              }
            } else if (ef.type === 'damageReduction' && ben === 'self' && ef.percent !== undefined) {
              const pctv = resolveNum(ef.percent, 0, kit, e.model?.tunables, e.tun, S);
              const up = resolveNum(ef.uptime, 1, kit, e.model?.tunables, e.tun, S);
              const q = Math.min(0.9, Math.max(0, pctv / 100 * up));
              const match = ef.appliesTo === 'physical' ? takenPiece.physical : ef.appliesTo === 'magic' ? takenPiece.magic
                : ef.appliesTo === 'attacks' ? takenPiece.physical * CONSTANTS.ATTACK_SHARE_OF_PHYSICAL : ef.appliesTo === 'abilities' ? takenTotal - takenPiece.physical * CONSTANTS.ATTACK_SHARE_OF_PHYSICAL : takenTotal;
              add(otherMit, key, match * q / (1 - q));
            } else if (ef.type === 'healingGiven') {
              const pctv = resolveNum(ef.percent, 0, kit, e.model?.tunables, e.tun, S);
              add(allyHeal, key, r.allyHealShield * pctv / 100 * perFight);
            }
          }
        }
      }

      // the contributors' fractions of each damage type, and the measured damage of this piece
      const contributors: { key: string; stats: StatBag }[] = [
        ...owned.map((id) => ({ key: `i${id}`, stats: sh.perItem.get(id) ?? {} })),
        ...(sh.perRune ?? []).map((b, j) => ({ key: `r${j}`, stats: b })),
      ];
      const total = ZERO();
      for (const ty of TYPES) total[ty] = dmg[ty] + [...passive.values()].reduce((t, v) => t + v[ty], 0);
      const share = new Map<string, DamageByType>();
      for (const { key, stats: mine } of contributors) {
        const c = ZERO();
        for (const [s, claim] of statClaim) {
          const amount = mine[s] ?? 0;
          if (!(amount > 0)) continue;
          const itemsTotal = contributors.reduce((t, x) => t + Math.max(0, x.stats[s] ?? 0), 0);
          const denom = Math.max(full[s] ?? 0, itemsTotal);
          if (!(denom > 0)) continue;
          for (const ty of TYPES) c[ty] += claim[ty] * kShare[ty] * amount / denom;
        }
        const pv = passive.get(key);
        for (const ty of TYPES) { if (pv) c[ty] += pv[ty]; c[ty] = total[ty] > 1e-9 ? c[ty] / total[ty] : 0; }
        share.set(key, c);
      }
      for (const ty of TYPES) {
        const F = [...share.values()].reduce((t, v) => t + v[ty], 0);
        if (F > 1 + 1e-9) { overClaims++; for (const v of share.values()) v[ty] /= F; }
      }
      const credit = (key: string, ty: typeof TYPES[number], x: number) => {
        if (key[0] === 'r') { const j = Number(key.slice(1)); runeRows[j].damage[ty] += x; minuteRunes[j][ty] += x; }
        else { const id = Number(key.slice(1)); itemRow(id).damage[ty] += x; mi(id).damage[ty] += x; }
      };
      for (const ty of TYPES) {
        const m = dealt[ty] * f;
        let given = 0;
        for (const [key, v] of share) { const x = m * v[ty]; given += x; credit(key, ty, x); }
        base.damage[ty] += m - given; minute.base[ty] += m - given;
      }

      // mitigation: armor and magic resist (actual, after the enemies' average penetration), shared by resist
      const actual = res.actual;
      const effArmor = effectiveResistance(n(actual.armor), 0, 0, enemy.armorPenPercent, enemy.armorPen);
      const effMr = effectiveResistance(n(actual.magicResist), 0, 0, enemy.magicPenPercent, enemy.magicPen);
      const prevented = { armor: takenPiece.physical * Math.max(0, effArmor) / 100, mr: takenPiece.magic * Math.max(0, effMr) / 100 };
      const resistShare = (stat: 'armor' | 'magicResist', total: number) => {
        const out = new Map<string, number>();
        const itemsTotal = contributors.reduce((t, x) => t + Math.max(0, x.stats[stat] ?? 0), 0);
        const denom = Math.max(total, itemsTotal);
        for (const x of contributors) out.set(x.key, denom > 0 ? Math.max(0, x.stats[stat] ?? 0) / denom : 0);
        return out;
      };
      const aShare = resistShare('armor', n(actual.armor)), mShare = resistShare('magicResist', n(actual.magicResist));
      const otherSum = [...otherMit.values()].reduce((t, v) => t + v, 0);
      const otherScale = otherSum > takenTotal && otherSum > 0 ? takenTotal / otherSum : 1;
      let givenA = 0, givenM = 0;
      for (const { key } of contributors) {
        const xa = prevented.armor * (aShare.get(key) ?? 0), xm = prevented.mr * (mShare.get(key) ?? 0), xo = (otherMit.get(key) ?? 0) * otherScale;
        givenA += xa; givenM += xm;
        if (key[0] === 'r') { const row = runeRows[Number(key.slice(1))]; row.mitigated.armor += xa; row.mitigated.mr += xm; row.mitigated.other += xo; continue; }
        const id = Number(key.slice(1));
        const row = itemRow(id); row.mitigated.armor += xa; row.mitigated.mr += xm; row.mitigated.other += xo;
        const m2 = mi(id); m2.mitigated.armor += xa; m2.mitigated.mr += xm; m2.mitigated.other += xo;
      }
      base.mitigated.armor += prevented.armor - givenA; base.mitigated.mr += prevented.mr - givenM;
      minute.baseMitigated.armor += prevented.armor - givenA; minute.baseMitigated.mr += prevented.mr - givenM;

      // healing: life steal, omnivamp and physical vamp on what the player dealt to every unit, plus heal effects
      const attackShare = r.physicalDealt > 0 ? r.attackDealt / r.physicalDealt : 0;
      const vampOf = (b: StatBag) => Math.max(0, b.lifeStealPercent ?? 0) / 100 * doneAll.physical * f * attackShare
        + Math.max(0, b.omnivampPercent ?? 0) / 100 * doneAll.total * f
        + Math.max(0, b.physicalVampPercent ?? 0) / 100 * doneAll.physical * f;
      for (const id of owned) {
        const key = `i${id}`;
        const row = itemRow(id);
        row.selfHeal += vampOf(sh.perItem.get(id) ?? {}) + (selfHeal.get(key) ?? 0);
        row.allyHeal += allyHeal.get(key) ?? 0;
        row.allyShield += allyShield.get(key) ?? 0;
        // gold value of the item at the stage matching the gold the player had in items then
        const gold = owned.reduce((t, x) => t + (svc.item(x)?.cost.total ?? 0), 0);
        row.valueSum += svc.goldValue(id, kit.id, gold, runePage) * (t1 - t0);
        row.valueTime += t1 - t0;
      }
      (sh.perRune ?? []).forEach((b, j) => {
        const key = `r${j}`;
        runeRows[j].selfHeal += vampOf(b) + (selfHeal.get(key) ?? 0);
        runeRows[j].allyHeal += allyHeal.get(key) ?? 0;
        runeRows[j].allyShield += allyShield.get(key) ?? 0;
      });
    }

    // the minute's actual vs model sheet (stat check)
    const resK = residualAt(k);
    const d = resK.model, act = resK.actual;
    const pairs: [string, number, number][] = [
      ['attackDamage', n(act.attackDamage), d.AD], ['abilityPower', n(act.abilityPower), d.AP], ['armor', n(act.armor), d.armor],
      ['magicResist', n(act.magicResist), d.mr], ['healthMax', n(act.healthMax), d.health], ['bonusAttackSpeed', n(act.attackSpeed) - 100, d.bonusAttackSpeedPercent],
      ['abilityHaste', n(act.abilityHaste), d.abilityHaste], ['armorPen', n(act.armorPen), d.lethality], ['armorPenPercent', n(act.armorPenPercent), d.armorPenPercent],
      ['magicPen', n(act.magicPen), d.magicPenFlat], ['magicPenPercent', n(act.magicPenPercent), d.magicPenPercent],
      ['lifesteal', n(act.lifesteal), d.lifeSteal * 100], ['omnivamp', n(act.omnivamp), d.omnivamp * 100],
    ];
    for (const [s, a, m] of pairs) {
      minute.actual[s] = a; minute.model[s] = m;
      const cur = statSums.get(s) ?? { a: 0, m: 0, c: 0 };
      cur.a += a; cur.m += m; cur.c++; statSums.set(s, cur);
    }
    minute.itemDamage = [...minuteItems].map(([itemId, v]) => ({ itemId, damage: v.damage }));
    minute.itemMitigated = [...minuteItems].map(([itemId, v]) => ({ itemId, mitigated: v.mitigated }));
    if (runeSlots.length) minute.runeDamage = runeSlots.map((runeId, slot) => ({ runeId, slot, damage: minuteRunes[slot] }));
    perMinute.push(minute);
  }
  if (overClaims) warnings.push(`In ${overClaims} piece(s) of the game the items' modelled shares of a damage type added up to more than the whole; they were scaled down to 100%.`);

  // ---- measured totals
  const measured = {
    damageToChampions: { physical: n(P.physicalDamageDealtToChampions), magic: n(P.magicDamageDealtToChampions), true: n(P.trueDamageDealtToChampions), total: n(P.totalDamageDealtToChampions) },
    damageTaken: { physical: n(P.physicalDamageTaken), magic: n(P.magicDamageTaken), true: n(P.trueDamageTaken), total: n(P.totalDamageTaken) },
    damageSelfMitigated: n(P.damageSelfMitigated),
    totalHeal: n(P.totalHeal),
    healFromMapSources: n(P.challenges?.HealFromMapSources as number | undefined),
    healsOnTeammates: n(P.totalHealsOnTeammates),
    shieldsOnTeammates: n(P.totalDamageShieldedOnTeammates),
    itemActiveDamage: ZERO(),
  };
  // the frames end where the match does: their last cumulative values ARE the totals (Riot: identical). If they differ,
  // the per-minute split is rescaled to the match totals so the shares still sum to them exactly.
  for (const ty of TYPES) {
    const framesTotal = base.damage[ty] + [...items.values()].reduce((t, v) => t + v.damage[ty], 0) + runeRows.reduce((t, v) => t + v.damage[ty], 0);
    const want = measured.damageToChampions[ty];
    if (Math.abs(framesTotal - want) > 0.5) {
      if (framesTotal > 0) { const k2 = want / framesTotal; base.damage[ty] *= k2; for (const v of items.values()) v.damage[ty] *= k2; for (const v of runeRows) v.damage[ty] *= k2; }
      else base.damage[ty] = want;
      warnings.push(`The timeline's ${ty} damage (${fmt(framesTotal)}) differs from the match total (${fmt(want)}); the shares were rescaled to the match total.`);
    }
  }

  // ---- runes: the measured end-of-game values replace the estimate where runes.json says what they mean
  const runeOut: MatchRuneContribution[] = [];
  const runeMeasured = runeSlots.map(() => ({ damage: false, healing: false, shielding: false, mitigated: false }));
  const runeMeasuredHeal = runeSlots.map(() => 0), runeMeasuredShield = runeSlots.map(() => 0);
  runeSlots.forEach((id, j) => {
    const rec = svc.rune?.(id);
    const vars = perks?.vars.get(id);
    const row = runeRows[j];
    if (!vars || !rec?.endOfGameStats?.length) return;
    const seenMeaning = new Set<string>();
    for (const st of rec.endOfGameStats) {
      const value = vars[st.var - 1] ?? 0;
      // one value per meaning: the first var that reports it (Press the Attack reports the same damage twice)
      if (!st.meaning || seenMeaning.has(st.meaning)) continue;
      seenMeaning.add(st.meaning);
      if (st.meaning === 'damage') {
        // the rune's measured damage to champions: the difference to the estimate moves between it and base & kit,
        // minute by minute in proportion to what is left in base & kit (or, when the measured value is lower, to the
        // rune's own estimate), so no share goes negative and every minute still sums to the measured damage
        const est = row.damage.physical + row.damage.magic + row.damage.true;
        const typeOf = (): DamageByType => {
          if (est > 0) return { physical: row.damage.physical / est, magic: row.damage.magic / est, true: row.damage.true / est };
          const ef0 = runeModels.get(j)?.passives.flatMap((ps) => ps.effects).find((ef) => ef.type === 'damage');
          const ty = ef0?.type === 'damage' ? (ef0.damageType === 'adaptive' ? (kit.adaptive === 'magic' ? 'magic' : 'physical') : ef0.damageType) : undefined;
          if (ty) return { ...ZERO(), [ty]: 1 };
          const tot = measured.damageToChampions.physical + measured.damageToChampions.magic + measured.damageToChampions.true;
          return tot > 0 ? { physical: measured.damageToChampions.physical / tot, magic: measured.damageToChampions.magic / tot, true: measured.damageToChampions.true / tot } : { physical: 1, magic: 0, true: 0 };
        };
        const w = typeOf();
        let capped = false;
        for (const ty of TYPES) {
          const want = value * w[ty];
          let delta = want - row.damage[ty];
          if (delta > base.damage[ty]) { delta = Math.max(0, base.damage[ty]); capped = true; }
          if (Math.abs(delta) < 1e-9) continue;
          if (delta > 0) {
            const pool = perMinute.reduce((t, m) => t + Math.max(0, m.base[ty]), 0);
            for (const m of perMinute) { const x = pool > 0 ? delta * Math.max(0, m.base[ty]) / pool : 0; m.base[ty] -= x; const rd = m.runeDamage?.[j]; if (rd) rd.damage[ty] += x; }
          } else {
            const own = perMinute.reduce((t, m) => t + (m.runeDamage?.[j]?.damage[ty] ?? 0), 0);
            for (const m of perMinute) { const rd = m.runeDamage?.[j]; const x = own > 0 && rd ? -delta * rd.damage[ty] / own : 0; if (rd) rd.damage[ty] -= x; m.base[ty] += x; }
          }
          row.damage[ty] += delta; base.damage[ty] -= delta;
        }
        runeMeasured[j].damage = true;
        if (capped) warnings.push(`${rec.name}: its measured damage (${fmt(value)}) is more than the damage left after the items' estimate; it is credited up to that.`);
      } else if (st.meaning === 'healing') { runeMeasuredHeal[j] = value; runeMeasured[j].healing = true; }
      else if (st.meaning === 'shielding') { runeMeasuredShield[j] = value; runeMeasured[j].shielding = true; }
      else if (st.meaning === 'mitigated') { row.mitigated = { armor: 0, mr: 0, other: value }; runeMeasured[j].mitigated = true; }
    }
    if (runeMeasured[j].healing) { row.selfHeal = runeMeasuredHeal[j]; row.allyHeal = 0; }
    if (runeMeasured[j].shielding) { row.allyShield = runeMeasuredShield[j]; }
  });

  // ---- healing: scale the model down where it exceeds Riot's totals; remainders are never negative
  // (measured rune healing is taken off the pool first; the items' and the runes' estimated healing share the rest)
  const measuredRuneHeal = runeRows.reduce((t, v, j) => t + (runeMeasured[j].healing ? v.selfHeal : 0), 0);
  const healPool = Math.max(0, measured.totalHeal - measured.healFromMapSources - measuredRuneHeal);
  const estRunes = runeRows.filter((_, j) => !runeMeasured[j].healing);
  const modelHeal = [...items.values()].reduce((t, v) => t + v.selfHeal + v.allyHeal, 0) + estRunes.reduce((t, v) => t + v.selfHeal + v.allyHeal, 0);
  if (modelHeal > healPool && modelHeal > 0) { const k2 = healPool / modelHeal; for (const v of [...items.values(), ...estRunes]) { v.selfHeal *= k2; v.allyHeal *= k2; } warnings.push(`The items' modelled healing (${fmt(modelHeal)}) is more than Riot's total healing minus map sources${measuredRuneHeal > 0 ? ' and measured rune healing' : ''} (${fmt(healPool)}); it was scaled down to fit.`); }
  const modelAllyHeal = [...items.values()].reduce((t, v) => t + v.allyHeal, 0);
  if (modelAllyHeal > measured.healsOnTeammates && modelAllyHeal > 0) {
    const excess = modelAllyHeal - measured.healsOnTeammates;
    const k2 = measured.healsOnTeammates / modelAllyHeal;
    for (const v of items.values()) v.allyHeal *= k2;
    warnings.push(`The items' modelled heals on teammates (${fmt(modelAllyHeal)}) exceed Riot's total (${fmt(measured.healsOnTeammates)}) by ${fmt(excess)}; they were scaled down to fit.`);
  }
  const modelAllyShield = [...items.values()].reduce((t, v) => t + v.allyShield, 0);
  if (modelAllyShield > measured.shieldsOnTeammates && modelAllyShield > 0) {
    const k2 = measured.shieldsOnTeammates / modelAllyShield;
    for (const v of items.values()) v.allyShield *= k2;
    warnings.push(`The items' modelled shields on teammates (${fmt(modelAllyShield)}) exceed Riot's total (${fmt(measured.shieldsOnTeammates)}); they were scaled down to fit.`);
  }
  if (measured.healFromMapSources > 0) warnings.push(`${fmt(measured.healFromMapSources)} of the ${fmt(measured.totalHeal)} healing came from map sources (Riot's HealFromMapSources) and is not shared with items.`);

  // ---- measured item actives (kill breakdowns: the player's damage to enemies that died)
  const active = new Map<number, DamageByType & { entries: number }>();
  for (const e of events) {
    if (e.type !== 'CHAMPION_KILL') continue;
    for (const x of e.victimDamageReceived ?? []) {
      if (x.participantId !== participantId || x.type !== 'OTHER') continue;
      const name = (x.spellName ?? '').toLowerCase();
      const m = /^(\d{4})_?active$/.exec(name);
      let id = m ? Number(m[1]) : ACTIVE_NAMES[name];
      if (!id) continue;
      const ownedNow = ownedAt(e.timestamp);
      if (!ownedNow.includes(id)) { const up = ownedNow.find((o) => (svc.item(o)?.buildsFrom ?? []).includes(id!)); if (up) id = up; }
      const cur = active.get(id) ?? { ...ZERO(), entries: 0 };
      cur.physical += n(x.physicalDamage); cur.magic += n(x.magicDamage); cur.true += n(x.trueDamage); cur.entries++;
      active.set(id, cur);
      measured.itemActiveDamage.physical += n(x.physicalDamage); measured.itemActiveDamage.magic += n(x.magicDamage); measured.itemActiveDamage.true += n(x.trueDamage);
    }
  }

  // ---- the item table
  const spans = new Map<number, OwnedSpan[]>();
  for (const i of instances) spans.set(i.itemId, [...(spans.get(i.itemId) ?? []), { from: i.from, to: i.to ?? durationMs }]);
  const rows: MatchItemContribution[] = [];
  const listed = [...new Set(instances.map((i) => i.itemId))].filter((id) => isAttributed(id) || (!svc.item(id) && endItems.includes(id)));
  const notInData: number[] = [];
  for (const id of listed) {
    const it = svc.item(id);
    const owned = (spans.get(id) ?? []).sort((a, b) => a.from - b.from);
    const ownedMs = owned.reduce((t, s) => t + (s.to - s.from), 0);
    if (!it) {
      notInData.push(id);
      rows.push({ itemId: id, name: `Item ${id}`, owned, ownedMs, cost: 0, damage: ZERO(), mitigated: ZM(), healing: 0, shielding: 0, goldValue: 0,
        confidence: 'not-modelled', notModelled: `not in the site's item data (patch ${dataPatch}): it was removed or renamed after patch ${gamePatch}`, steps: [{ label: 'Not modelled', value: 'no item data for this patch' }] });
      continue;
    }
    const row = items.get(id) ?? { damage: ZERO(), mitigated: ZM(), selfHeal: 0, allyHeal: 0, allyShield: 0, valueTime: 0, valueSum: 0 };
    const model = svc.modelOf(id);
    const hasPassives = !!model && model.passives.some((p) => p.effects.some((e) => e.type !== 'ignored'));
    const conf: MatchItemContribution['confidence'] = changed.has(id) ? 'not-modelled' : !it.passives.length || hasPassives ? 'estimate' : 'stats-only';
    const dmgTotal = row.damage.physical + row.damage.magic + row.damage.true;
    const steps: Step[] = [
      { label: 'Owned', value: owned.map((s) => `${mmss(s.from)}–${mmss(s.to)}`).join(', ') },
      { label: 'Damage to champions (estimate)', value: Math.round(dmgTotal), formula: 'its stats\' share of each minute\'s measured damage (attribution of the build owned then, at the player\'s actual stats against the enemy team\'s average resistances) plus its passives\' modelled damage' },
      { label: 'Mitigation (estimate)', value: Math.round(row.mitigated.armor + row.mitigated.mr + row.mitigated.other), formula: 'damage taken × resistance ÷ 100 after the enemies\' penetration, shared by the item\'s part of the resistance; shields and damage reduction from the item model' },
      { label: 'Healing (estimate)', value: Math.round(row.selfHeal + row.allyHeal), formula: 'its life steal / omnivamp × the damage the player dealt to every unit while owned, plus heal effects per fight (one fight every ' + fight + ' s)' },
      { label: 'Gold value', value: Math.round(row.valueTime > 0 ? row.valueSum / row.valueTime : 0), unit: 'g', formula: 'model value of the item in the build it sat in, not weighted by time owned (engine.valueItem for this champion at the stage matching the gold in items; averaged over the stages it sat in when that changed while owned)' },
    ];
    rows.push({
      itemId: id, name: it.name, owned, ownedMs, cost: it.cost.total, damage: row.damage, mitigated: row.mitigated,
      healing: row.selfHeal + row.allyHeal, shielding: row.allyShield,
      ...(active.has(id) ? { measuredActiveDamage: active.get(id)! } : {}),
      goldValue: row.valueTime > 0 ? row.valueSum / row.valueTime : 0,
      confidence: conf, ...(changed.has(id) ? { notModelled: `its text changed between patch ${gamePatch} and ${dataPatch}` } : {}), steps,
    });
  }
  for (const [id, v] of active) if (!rows.some((r) => r.itemId === id)) warnings.push(`Measured item-active damage for item ${id} (${fmt(v.physical + v.magic + v.true)}) while the replay shows it not owned.`);
  if (notInData.length) warnings.push(`Not modelled for this patch (not in the ${dataPatch} item data): ${notInData.join(', ')}.`);
  rows.sort((a, b) => (a.owned[0]?.from ?? 0) - (b.owned[0]?.from ?? 0));

  // ---- the rune table
  runeSlots.forEach((id, j) => {
    const rec = svc.rune?.(id);
    const row = runeRows[j];
    const vars = perks?.vars.get(id);
    const hasModel = svc.hasRuneModel?.(id) ?? runeModels.has(j);
    const values = (rec?.endOfGameStats ?? []).map((st) => ({ var: st.var, label: st.label, ...(st.meaning ? { meaning: st.meaning } : {}), value: vars?.[st.var - 1] ?? 0 }));
    const basis = { damage: runeMeasured[j].damage ? 'measured' : 'estimate', healing: runeMeasured[j].healing ? 'measured' : 'estimate',
      shielding: runeMeasured[j].shielding ? 'measured' : 'estimate', mitigated: runeMeasured[j].mitigated ? 'measured' : 'estimate' } as MatchRuneContribution['basis'];
    const anyMeasured = Object.values(basis).includes('measured');
    const dmgTotal = row.damage.physical + row.damage.magic + row.damage.true;
    const word = (b: string) => (b === 'measured' ? 'measured' : 'estimate');
    const steps: Step[] = [
      { label: `Damage to champions (${word(basis.damage)})`, value: Math.round(dmgTotal), formula: basis.damage === 'measured' ? `the rune's end-of-game value (${values.find((v) => v.meaning === 'damage')?.label ?? 'damage'}); the difference to the model moved between it and base & kit` : "its stats' share of each minute's measured damage plus its effects' modelled damage, like an item" },
      { label: `Healing (${word(basis.healing)})`, value: Math.round(row.selfHeal + row.allyHeal), ...(basis.healing === 'measured' ? { formula: "the rune's end-of-game value" } : {}) },
      { label: `Mitigation (${word(basis.mitigated)})`, value: Math.round(row.mitigated.armor + row.mitigated.mr + row.mitigated.other), ...(basis.mitigated === 'measured' ? { formula: "the rune's end-of-game value" } : {}) },
    ];
    if (basis.shielding === 'measured' || row.allyShield > 0) steps.push({ label: `Shielding (${word(basis.shielding)})`, value: Math.round(row.allyShield) });
    for (const v of values) if (!v.meaning || !['damage', 'healing', 'shielding', 'mitigated'].includes(v.meaning)) steps.push({ label: `${v.label} (measured)`, value: v.value });
    if (!rec) steps.push({ label: 'Not modelled', value: 'no rune data for this rune' });
    else if (!hasModel) steps.push({ label: 'Not modelled', value: 'no rune model yet: only its measured values count' });
    runeOut.push({
      runeId: id, name: rec?.name ?? `Rune ${id}`, slot: j,
      ...(vars && (vars[0] || vars[1] || vars[2] || values.length) ? { measured: { vars, values } } : {}),
      damage: row.damage, healing: row.selfHeal + row.allyHeal, shielding: row.allyShield, mitigated: row.mitigated, basis,
      confidence: !rec || !hasModel ? (anyMeasured ? 'measured' : 'not-modelled') : anyMeasured ? 'measured' : 'estimate', steps,
    });
  });
  if (runeSlots.length && !runeSlots.some((id) => svc.rune?.(id))) warnings.push('The site has no rune data yet: the rune page is listed but its runes count nothing.');

  // ---- totals and reconciliation
  const sumItems = (f2: (r: MatchItemContribution) => number) => rows.reduce((t, r) => t + f2(r), 0);
  const sumRunes = (f2: (r: MatchRuneContribution) => number) => runeOut.reduce((t, r) => t + f2(r), 0);
  const itemsHeal = sumItems((r) => r.healing), itemsShield = sumItems((r) => r.shielding);
  const runesHeal = sumRunes((r) => r.healing), runesShield = sumRunes((r) => r.shielding);
  const allyHealItems = [...items.values()].reduce((t, v) => t + v.allyHeal, 0);
  const hasRunes = runeOut.length > 0;
  const rt = (x: number) => (hasRunes ? ` + runes ${fmt(x)}` : '');
  const lines: ReconciliationLine[] = [];
  for (const ty of TYPES) {
    const it = sumItems((r) => r.damage[ty]), ru = sumRunes((r) => r.damage[ty]);
    lines.push({ quantity: `${ty} damage to champions`, measured: measured.damageToChampions[ty], items: it, ...(hasRunes ? { runes: ru } : {}), baseAndKit: measured.damageToChampions[ty] - it - ru,
      text: `measured ${ty} damage ${fmt(measured.damageToChampions[ty])} = items ${fmt(it)}${rt(ru)} + base & kit ${fmt(measured.damageToChampions[ty] - it - ru)}` });
  }
  const itTot = sumItems((r) => r.damage.physical + r.damage.magic + r.damage.true), ruTot = sumRunes((r) => r.damage.physical + r.damage.magic + r.damage.true);
  lines.push({ quantity: 'damage to champions', measured: measured.damageToChampions.total, items: itTot, ...(hasRunes ? { runes: ruTot } : {}), baseAndKit: measured.damageToChampions.total - itTot - ruTot,
    text: `measured damage to champions ${fmt(measured.damageToChampions.total)} = items ${fmt(itTot)}${rt(ruTot)} + base & kit ${fmt(measured.damageToChampions.total - itTot - ruTot)}` });
  lines.push({ quantity: 'healing', measured: measured.totalHeal, items: itemsHeal, ...(hasRunes ? { runes: runesHeal } : {}), baseAndKit: Math.max(0, measured.totalHeal - itemsHeal - runesHeal),
    text: `measured healing ${fmt(measured.totalHeal)} = items ${fmt(itemsHeal)}${rt(runesHeal)} + map sources ${fmt(measured.healFromMapSources)} + kit, ${hasRunes ? '' : 'runes, '}potions, other ${fmt(Math.max(0, measured.totalHeal - itemsHeal - runesHeal - measured.healFromMapSources))}` });
  lines.push({ quantity: 'heals on teammates', measured: measured.healsOnTeammates, items: allyHealItems, baseAndKit: Math.max(0, measured.healsOnTeammates - allyHealItems),
    text: `measured heals on teammates ${fmt(measured.healsOnTeammates)} = items ${fmt(allyHealItems)} + kit and other ${fmt(Math.max(0, measured.healsOnTeammates - allyHealItems))}` });
  lines.push({ quantity: 'shields on teammates', measured: measured.shieldsOnTeammates, items: itemsShield, baseAndKit: Math.max(0, measured.shieldsOnTeammates - itemsShield),
    text: `measured shields on teammates ${fmt(measured.shieldsOnTeammates)} = items ${fmt(itemsShield)} + kit and other ${fmt(Math.max(0, measured.shieldsOnTeammates - itemsShield))}` });
  const mitItems = { armor: sumItems((r) => r.mitigated.armor), mr: sumItems((r) => r.mitigated.mr), other: sumItems((r) => r.mitigated.other) };
  const mitRunes = { armor: sumRunes((r) => r.mitigated.armor), mr: sumRunes((r) => r.mitigated.mr), other: sumRunes((r) => r.mitigated.other) };
  const modelMit = { armor: mitItems.armor + mitRunes.armor + base.mitigated.armor, mr: mitItems.mr + mitRunes.mr + base.mitigated.mr, other: mitItems.other + mitRunes.other + base.mitigated.other };
  const modelMitTotal = modelMit.armor + modelMit.mr + modelMit.other;
  const mitI = mitItems.armor + mitItems.mr + mitItems.other, mitR = mitRunes.armor + mitRunes.mr + mitRunes.other;
  lines.push({ quantity: 'damage mitigated (model)', measured: measured.damageSelfMitigated, items: mitI, ...(hasRunes ? { runes: mitR } : {}), baseAndKit: modelMitTotal - mitI - mitR,
    text: `modelled mitigation ${fmt(modelMitTotal)} (armor ${fmt(modelMit.armor)}, magic resist ${fmt(modelMit.mr)}, item${hasRunes ? ' and rune' : ''} shields and reduction ${fmt(modelMit.other)}) = items ${fmt(mitI)}${rt(mitR)} + base, levels${hasRunes ? '' : ' and runes'} ${fmt(modelMitTotal - mitI - mitR)}; Riot's damageSelfMitigated is ${fmt(measured.damageSelfMitigated)} (its definition is undocumented: it also counts the kit's own shields and reductions)` });
  void runesShield;

  const statCheck = [...statSums].map(([stat, v]) => {
    const meanActual = v.a / v.c, meanModel = v.m / v.c;
    return { stat, meanActual, meanModel, meanDifference: meanActual - meanModel,
      note: stat === 'bonusAttackSpeed' ? 'bonus attack speed % (Riot\'s attackSpeed − 100)' : stat === 'abilityHaste' && !hasteReported ? 'not reported by Riot in this game (0 everywhere)' : /pen|lifesteal|omnivamp/i.test(stat) ? 'runes and passives explain differences' : 'runes, stat shards, champion passives, stacking items and buffs explain the difference' };
  });

  return {
    matchId: match.metadata.matchId, participantId, championId: kit.id, championName: kit.name,
    gameVersion: match.info.gameVersion, gamePatch, dataPatch, patchMismatch, durationMs,
    items: rows,
    ...(runePage ? { runePage, runes: runeOut } : {}),
    baseAndKit: { damage: base.damage, mitigated: base.mitigated, healing: Math.max(0, measured.totalHeal - measured.healFromMapSources - itemsHeal - runesHeal), shielding: Math.max(0, measured.shieldsOnTeammates - itemsShield) },
    measured, modelMitigation: { ...modelMit, total: modelMitTotal },
    reconciliation: lines, perMinute, statCheck,
    inventoryCheck: { missingFromReplay, extraInReplay },
    warnings,
  };
}

const mmss = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export type { RiotParticipant };
