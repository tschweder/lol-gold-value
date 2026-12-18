#!/usr/bin/env node
// Builds data/generated/monsters.json: Smite (all 16.23 tiers) and the smiteable epic monsters of Summoner's Rift.
//
// Evidence, in order:
//   bin       CommunityDragon 16.23 character bins (raw/*.bin.json): health / armor / MR / AD base and per-level,
//             regen, tags; map11.bin.json: the camps and drake types that exist; items.cdtb.bin.json: jungle pets.
//   ddragon   Data Dragon 16.23.1 summoner.json: Smite cooldown, charges, range, icon.
//   wiki      League wiki (wiki-cache/), only where the export has no data: Smite damage (the SummonerSmite spell
//             bin is not exported), starting levels, spawn timers, the level rule. Quoted in src/facts.ts.
//   fixtures  data/fixtures/riot timelines (read only, aggregate): average champion level by minute.
// Disagreements between bin and wiki are written to `disagreements` with the value used and why.
//
//   node src/generate.ts
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FACTS, type FactKey } from './facts.ts';
import { MONSTER_ICONS, SUMMONER_ICONS, DDRAGON_VERSION } from './icons.ts';
import { clock, fact as factOf, growth, infobox, page } from './lib/wiki.ts';
import type { Disagreement, GrowthStat, HealthRow, LevelByMinute, Monster, MonstersFile, Smite, SmiteTier, SpawnInfo, WorkedValue } from './types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(here, '..');
const ROOT = path.resolve(PKG, '..', '..');
const RAW = path.join(PKG, 'raw');
const CACHE = path.join(PKG, 'wiki-cache');
const OUT = path.join(ROOT, 'data/generated/monsters.json');
const read = (f: string): any => JSON.parse(fs.readFileSync(f, 'utf8'));
const fact = (k: FactKey) => factOf(CACHE, FACTS[k], k);
const r2 = (x: number) => Math.round(x * 100) / 100;

const sources = read(path.join(RAW, 'SOURCES.json'));
const strings: Record<string, string> = read(path.join(ROOT, 'data/raw/cdragon/lol.stringtable.json')).entries;
const ddSummoner = read(path.join(ROOT, 'data/raw/ddragon/summoner.json'));
if (ddSummoner.version !== DDRAGON_VERSION) throw new Error(`Data Dragon summoner.json is ${ddSummoner.version}, expected ${DDRAGON_VERSION}`);
const ddItems = read(path.join(ROOT, 'data/raw/ddragon/item.json')).data;
const itemsBin = read(path.join(ROOT, 'data/raw/cdragon/items.cdtb.bin.json'));
const spellsJson: any[] = read(path.join(RAW, 'summoner-spells.json'));
const map11 = read(path.join(RAW, 'map11.bin.json'));
const disagreements: Disagreement[] = [];

/** f(level) = base + perLevel × (level − 1) × (0.7025 + 0.0175 × (level − 1)) */
export const atLevel = (s: { base: number; perLevel: number }, level: number) =>
  s.base + s.perLevel * (level - 1) * (0.7025 + 0.0175 * (level - 1));

// ---------------------------------------------------------------- camps present on the 16.23 Rift (map11.bin)
const camps = Object.values(map11).filter((v: any) => v?.__type === 'NeutralCampIdentifier') as any[];
const campNames = new Set(camps.map((c) => c.CampName));
const dragonTypes = new Set<string>((camps.find((c) => c.CampName === 'Dragon')?.['{7511a599}'] ?? []).map((t: any) => t.TypeName));
const srCharacters = new Set<string>((map11['{41a43e4c}']?.characters ?? []).map((c: string) => c.toLowerCase()));

// ---------------------------------------------------------------- Smite
function buildSmite(): Smite {
  const dd = ddSummoner.data.SummonerSmite;
  if (!dd || !dd.modes.includes('CLASSIC')) throw new Error('SummonerSmite missing from Data Dragon or not in CLASSIC');
  const cdSpell = spellsJson.find((s) => s.name === 'Smite' && s.gameModes.includes('CLASSIC'));
  if (!cdSpell || String(cdSpell.id) !== dd.key) throw new Error('summoner-spells.json Smite id disagrees with Data Dragon key');
  const name = (k: string) => { const v = strings[k]; if (!v) throw new Error(`string ${k} missing`); return v; };
  // jungle pets (bin): the treats needed for the final evolution (Primal Smite)
  const pets = ['1101', '1102', '1103'].map((id) => {
    const it = itemsBin[`Items/${id}`];
    if (!it || it.mRequiredSpellName !== 'SummonerSmite') throw new Error(`pet item ${id} missing or not tied to Smite`);
    const dv = Object.fromEntries((it.mDataValues ?? []).map((d: any) => [d.mName, d.mValue]));
    return { id, name: ddItems[id]?.name as string, total: dv.TotalCounters as number, breakpoint1: dv.Breakpoint1 as number };
  });
  const primalAt = fact('primalAt') as number;
  const unleashedAt = fact('smiteUnleashedAt') as number;
  for (const p of pets) if (p.total !== primalAt) throw new Error(`pet ${p.id} TotalCounters ${p.total} != wiki ${primalAt}`);
  if (pets.some((p) => p.breakpoint1 !== unleashedAt)) disagreements.push({
    subject: 'Smite: treats needed for Unleashed Smite',
    bin: `pet items 1101/1102/1103 Breakpoint1 = ${[...new Set(pets.map((p) => p.breakpoint1))].join('/')} (TotalCounters = ${primalAt} matches the wiki's Primal Smite threshold)`,
    wiki: `${unleashedAt} treats (Module:SpellData "Transforms into Unleashed Smite once a jungle pet is fed ${unleashedAt} treats"; Scorchclaw Pup gallery "Evolve VFX (${unleashedAt} Treats)")`,
    used: 'wiki',
    why: 'the bin field is not named for Smite and its meaning is undocumented; two wiki statements agree. The minigame picks a tier directly, so this only affects the tier description',
  });
  // stale bin values (removed items / other modes) — recorded, not used
  const tooltip900 = ['1035', '1039', '1040'].filter((id) => itemsBin[`Items/${id}`]?.mDataValues?.some((d: any) => d.mName === 'TooltipUpgradedSmiteValue' && d.mValue === 900));
  const unleashed = fact('unleashedDamage') as number;
  if (tooltip900.length) disagreements.push({
    subject: 'Smite: Unleashed Smite monster damage',
    bin: `items ${tooltip900.join('/')} (Emberknife, Hailblade, Obsidian Edge — removed jungle items) TooltipUpgradedSmiteValue = 900; the Ultimate Spellbook copy ItemUltbookJunglerBootsActive has SmiteUpradedDamage = 900`,
    wiki: `${unleashed} (V26.01: "Monster damage increased to 1000 from 900")`,
    used: 'wiki',
    why: 'the SummonerSmite spell bin (Shared/Spells/SummonerSmite) is not in the CommunityDragon export; the 900s sit on removed items and on a mode-only copy and match the pre-V26.01 value',
  });
  const slowQuote = FACTS.unleashedChampion.quote;
  const slow = { amount: Number(/by (\d+)%/.exec(slowQuote)![1]) / 100, duration: Number(/for (\d+) seconds/.exec(slowQuote)![1]) };
  const pet = fact('smitePetDamage') as number;
  const champ = fact('unleashedChampion') as number;
  const areaHalf = strings.spell_avatarsmite_shared_passive ?? '';
  const tiers: SmiteTier[] = [
    { id: 'smite', name: name('spell_summonersmite_name'), monsterDamage: fact('smiteDamage') as number, areaDamage: false,
      petDamage: pet, championDamage: null, championSlow: null, upgradeAtTreats: null, icon: 'SummonerSmite.png',
      sources: { monsterDamage: 'wiki', petDamage: 'wiki', name: 'stringtable', icon: 'ddragon' } },
    { id: 'unleashed', name: name('generatedtip_summonerspell_s5_summonersmiteplayerganker_displayname'), monsterDamage: unleashed,
      areaDamage: false, petDamage: champ, championDamage: champ, championSlow: slow, upgradeAtTreats: unleashedAt, icon: 'UnleashedSmite.png',
      sources: { monsterDamage: 'wiki', championDamage: 'wiki', championSlow: 'wiki', upgradeAtTreats: 'wiki', name: 'stringtable', icon: 'bin' } },
    { id: 'primal', name: name('generatedtip_summonerspell_summonersmiteavataroffensive_displayname'), monsterDamage: fact('primalDamage') as number,
      areaDamage: true,
      areaNote: `also hits the other monsters near the target. Wiki: "and to all nearby monsters" (full damage); the game string Spell_AvatarSmite_Shared_Passive says "${areaHalf.includes('half that damage') ? 'deals @f1@ true damage and half that damage to nearby monsters' : '(string missing)'}". Irrelevant for a single epic monster`,
      petDamage: champ, championDamage: champ, championSlow: slow, upgradeAtTreats: primalAt, icon: 'PrimalSmiteScorchclaw.png',
      iconByPet: { scorchclaw: 'PrimalSmiteScorchclaw.png', gustwalker: 'PrimalSmiteGustwalker.png', mosstomper: 'PrimalSmiteMosstomper.png' },
      sources: { monsterDamage: 'wiki', championDamage: 'wiki', upgradeAtTreats: 'bin', name: 'stringtable', icon: 'bin' } },
  ];
  for (let i = 1; i < tiers.length; i++) if (tiers[i].monsterDamage <= tiers[i - 1].monsterDamage) throw new Error('Smite tiers not ascending');
  const charges = Number(dd.maxammo);
  if (charges !== fact('smiteCharges')) throw new Error(`Smite charges: Data Dragon ${charges} vs wiki ${FACTS.smiteCharges.value}`);
  fact('smiteStartingCharges'); fact('smiteNoAmp'); fact('smitePatch');
  const [mm, ss] = String(fact('smiteSecondChargeAt')).split(':').map(Number);
  const ultbook = itemsBin['Items/Spells/ItemUltbookJunglerBootsActive']?.mSpell?.DataValues ?? [];
  const ub = Object.fromEntries(ultbook.map((d: any) => [d.name, d.values?.[0]]));
  return {
    key: dd.id, id: Number(dd.key), name: dd.name, damageType: 'true', scalesWithChampionLevel: false, bonusVsEpic: null,
    unaffectedByDamageAmplifiers: true, cooldown: dd.cooldown[0], charges, rechargeTime: fact('smiteRecharge') as number,
    startingCharges: 1, secondChargeStartsAt: mm * 60 + ss, range: dd.range[0], tiers,
    sources: { cooldown: 'ddragon', charges: 'ddragon', range: 'ddragon', rechargeTime: 'wiki', startingCharges: 'wiki',
      secondChargeStartsAt: 'wiki', damage: 'wiki', unaffectedByDamageAmplifiers: 'wiki' },
    notes: [
      'Flat true damage: no champion-level scaling and no extra damage against epic monsters in 16.23 (the base tooltip reads "@SmiteBaseDamage@ true damage to target large monster or lane minion"; tier numbers from the wiki, the SummonerSmite spell bin is not exported).',
      'True damage ignores armor and magic resist, so monster resistances do not change Smite; they matter only for the simulated team damage.',
      `cooldown ${dd.cooldown[0]} s is the static cooldown between two casts; charges come back one per ${FACTS.smiteRecharge.value} s (recharge reduced by summoner spell haste).`,
      'The tier is set by the jungle pet (treats fed), not by champion level: a "champion level" slider should map to a tier, or the minigame should offer the tier directly.',
      `Other-mode copy, not Summoner's Rift: the Ultimate Spellbook item spell ItemUltbookJunglerBootsActive has SmiteBaseDamage ${ub.SmiteBaseDamage}, SmiteUpradedDamage ${ub.SmiteUpradedDamage}, SmiteBaseHeal ${ub.SmiteBaseHeal} + ${r2((ub.SmiteHealPercentMaxHP ?? 0) * 100)}% max health — not used.`,
    ],
  };
}

// ---------------------------------------------------------------- monsters
interface Def { id: string; character: string; kind: Monster['kind']; element?: Monster['element']; wiki: string; infobox?: string; icon: string; minigame: boolean; campType: string }
const DEFS: Def[] = [
  { id: 'baron', character: 'sru_baron', kind: 'baron', wiki: 'Baron_Nashor', icon: 'baron.png', minigame: true, campType: 'camp:Baron' },
  { id: 'infernal-drake', character: 'sru_dragon_fire', kind: 'drake', element: 'fire', wiki: 'Infernal_Drake', icon: 'dragon_infernal.png', minigame: true, campType: 'DragonFire' },
  { id: 'ocean-drake', character: 'sru_dragon_water', kind: 'drake', element: 'water', wiki: 'Ocean_Drake', icon: 'dragon_ocean.png', minigame: true, campType: 'DragonWater' },
  { id: 'mountain-drake', character: 'sru_dragon_earth', kind: 'drake', element: 'earth', wiki: 'Mountain_Drake', icon: 'dragon_mountain.png', minigame: true, campType: 'DragonEarth' },
  { id: 'cloud-drake', character: 'sru_dragon_air', kind: 'drake', element: 'air', wiki: 'Cloud_Drake', icon: 'dragon_cloud.png', minigame: true, campType: 'DragonAir' },
  { id: 'hextech-drake', character: 'sru_dragon_hextech', kind: 'drake', element: 'hextech', wiki: 'Hextech_Drake', icon: 'dragon_hextech.png', minigame: true, campType: 'DragonHextech' },
  { id: 'chemtech-drake', character: 'sru_dragon_chemtech', kind: 'drake', element: 'chemtech', wiki: 'Chemtech_Drake', icon: 'dragon_chemtech.png', minigame: true, campType: 'DragonChemtech' },
  { id: 'elder-dragon', character: 'sru_dragon_elder', kind: 'elder', wiki: 'Elder_Dragon', icon: 'dragon_elder.png', minigame: true, campType: 'DragonElder' },
  { id: 'rift-herald', character: 'sru_riftherald', kind: 'herald', wiki: 'Rift_Herald', infobox: 'Rift Herald', icon: 'riftherald.png', minigame: false, campType: 'camp:SRU_RiftHerald' },
  { id: 'voidgrub', character: 'sru_horde', kind: 'voidgrub', wiki: 'Voidgrub', infobox: 'Voidgrub', icon: 'grub.png', minigame: false, campType: 'camp:Horde' },
];

const levelByMinute = ((): LevelByMinute[] => {
  const dir = path.join(ROOT, 'data/fixtures/riot');
  const games = fs.readdirSync(dir).filter((f) => f.endsWith('.match.json')).map((f) => f.replace('.match.json', ''))
    .filter((g) => String(read(path.join(dir, `${g}.match.json`)).info.gameVersion).startsWith('16.'));
  const acc = new Map<number, number[]>();
  for (const g of games) {
    const tl = read(path.join(dir, `${g}.timeline.json`)).info;
    for (const fr of tl.frames) {
      const minute = Math.round(fr.timestamp / 60000);
      if (Math.abs(fr.timestamp - minute * 60000) > 2000) continue; // the final partial frame
      const lv = Object.values(fr.participantFrames).map((p: any) => p.level as number);
      acc.set(minute, [...(acc.get(minute) ?? []), lv.reduce((a, b) => a + b, 0) / lv.length]);
    }
  }
  return [...acc.entries()].sort((a, b) => a[0] - b[0]).map(([minute, v]) => ({ minute, averageChampionLevel: r2(v.reduce((a, b) => a + b, 0) / v.length), games: v.length }));
})();
const fixtureGames = Math.max(...levelByMinute.map((x) => x.games));

function stat(rec: any, base: string, per: string): GrowthStat {
  return { base: rec[base]?.baseValue ?? 0, perLevel: rec[per]?.baseValue ?? 0, source: 'bin' };
}

function compare(subject: string, bin: { base: number; perLevel: number }, wikiText: string | undefined, label: string) {
  const w = growth(wikiText);
  if (!w) return;
  const same = Math.abs(w.base - bin.base) < 0.5 && Math.abs(w.perLevel - bin.perLevel) < 0.5;
  if (same) return;
  disagreements.push({ subject: `${subject}: ${label}`, bin: `${bin.base} + ${bin.perLevel}/level`, wiki: `${r2(w.base)} + ${r2(w.perLevel)}/level (infobox ${wikiText})`, used: 'bin', why: 'the character bin is the game data; the wiki infobox is a hand-entered copy' });
}

function buildMonster(d: Def): Monster {
  const bin = read(path.join(RAW, `${d.character}.bin.json`));
  const recKey = Object.keys(bin).find((k) => bin[k]?.__type === 'CharacterRecord' && k.endsWith('/CharacterRecords/Root'));
  if (!recKey) throw new Error(`${d.character}: no root CharacterRecord`);
  const rec = bin[recKey];
  const tags = String(rec.unitTagsString ?? '').split('|').map((t) => t.trim()).filter(Boolean);
  if (!tags.includes('Monster_Epic')) throw new Error(`${d.character}: not tagged Monster_Epic`);
  if (!srCharacters.has(`characters/${d.character}`)) throw new Error(`${d.character}: not in the Summoner's Rift character list`);
  if (d.campType.startsWith('camp:') ? !campNames.has(d.campType.slice(5)) : !dragonTypes.has(d.campType)) throw new Error(`${d.character}: camp ${d.campType} not on map11`);
  const name = strings[String(rec.name).toLowerCase()];
  if (!name) throw new Error(`${d.character}: display name ${rec.name} missing`);
  const ib = infobox(page(CACHE, d.wiki), d.infobox);
  const health = stat(rec, 'baseHPModifiable', 'hpPerLevelModifiable');
  const armor = stat(rec, 'baseArmorModifiable', 'armorPerLevelModifiable');
  const magicResist = stat(rec, 'baseMR', 'mrPerLevel');
  const attackDamage = stat(rec, 'baseDamageModifiable', 'damagePerLevelModifiable');
  const regen = rec.baseStaticHPRegenModifiable?.baseValue ?? 0;
  compare(name, health, ib.hp, 'health');
  compare(name, armor, ib.armor, 'armor');
  compare(name, magicResist, ib.magicresist, 'magic resist');
  compare(name, attackDamage, ib.damage, 'attack damage');
  if (ib.healthregen !== undefined && Number(ib.healthregen) !== regen) disagreements.push({ subject: `${name}: health regeneration`, bin: `baseStaticHPRegen ${regen}`, wiki: `healthregen ${ib.healthregen}`, used: 'bin', why: 'no regen in the character record; the minigame should not regenerate the monster' });
  const startingLevel = Number(ib.startinglevel);
  const hpRange = growth(ib.hp);
  if (!Number.isInteger(startingLevel) || hpRange?.from !== startingLevel) throw new Error(`${name}: starting level ${ib.startinglevel} / infobox hp ${ib.hp}`);
  const maxLevel = hpRange.to!;
  const notes: string[] = [];

  let spawn: SpawnInfo;
  const first = clock(ib.spawntime), re = clock(ib.respawntime);
  switch (d.kind) {
    case 'baron': spawn = { firstSpawn: first, respawn: re, source: 'wiki' }; break;
    case 'drake':
      spawn = { firstSpawn: first, respawn: Number(/(\d+) minutes/.exec(String(fact('drakeRespawn')))![1]) * 60, condition: 'random element; from the 3rd drake on the element is fixed (Elemental Rift); after a team\'s 4th drake the camp spawns the Elder Dragon instead', source: 'wiki' };
      break;
    case 'elder':
      fact('elderSpawn');
      spawn = { firstSpawn: null, respawn: re, condition: `spawns ${re! / 60}:00 after a team kills its 4th elemental drake, then respawns ${re! / 60}:00 after each kill`, source: 'wiki' };
      break;
    case 'herald': {
      fact('heraldOnce');
      const [gone, goneInCombat] = [...FACTS.heraldOnce.quote.matchAll(/\{\{sbc\|(\d+:\d\d)\}\}/g)].map((x) => clock(x[1])!);
      spawn = { firstSpawn: first, respawn: null, despawn: gone, despawnInCombat: goneInCombat, condition: 'once per game; Baron Nashor takes the pit at 20:00', source: 'wiki' };
      break;
    }
    case 'voidgrub': {
      fact('grubsOnce'); fact('grubsGroup');
      const alt = clock(String(fact('grubsSpawnBaronPit')));
      const [gone, goneInCombat] = [...FACTS.grubsOnce.quote.matchAll(/\{\{sbc\|(\d+:\d\d)\}\}/g)].map((x) => clock(x[1])!);
      spawn = { firstSpawn: first, respawn: null, despawn: gone, despawnInCombat: goneInCombat, groupSize: FACTS.grubsGroup.value, condition: 'once per game, a group of 3 (each Voidgrub has the stats below)', source: 'wiki' };
      if (alt !== first) disagreements.push({ subject: 'Voidgrubs: first spawn', bin: 'no spawn timer in the export (camp scripts are not exported). Fixtures: the three 15.14 / 16.16 games killed their first Voidgrub at 8.27-8.69 min', wiki: `Voidgrub infobox spawntime ${ib.spawntime}; Baron pit page "spawn at ${FACTS.grubsSpawnBaronPit.value}"`, used: 'wiki', why: `two wiki pages disagree; ${ib.spawntime} is the monster's own infobox and fits the fixtures` });
      break;
    }
  }
  if (d.kind === 'baron') {
    fact('baronEvolution'); fact('baronPerLevel');
    const melee = bin['Characters/SRU_Baron/Spells/BaronAttackMelee']?.mSpell?.DataValues ?? [];
    const hpm = melee.find((x: any) => x.name === 'HealthPerMinute')?.values?.[0];
    if (hpm !== undefined) disagreements.push({ subject: 'Baron Nashor: health growth', bin: `CharacterRecord ${health.base} + ${health.perLevel}/level; the spell BaronAttackMelee still carries DataValue HealthPerMinute = ${hpm}`, wiki: `level based {{gs|16300|170|11|18}}; V26.01 "Health changed to {{gs|16300|170|11|18}} from 11800 (+ 190 per minute from match start)"`, used: 'bin', why: 'the character record and the wiki agree on the level formula; HealthPerMinute is a leftover of the pre-V26.01 per-minute growth and is not applied' });
    notes.push('Levels up after spawning too: 30 s after leaving combat it takes the current camp level (wiki "Delayed Evolution").');
  }
  if (d.element === 'earth') { fact('mountainHealth'); notes.push('Mountain Drake has its own health in the bin (4200 + 430/level); the wiki models it as the drake numbers × 1.15.'); }
  if (d.kind === 'herald' || d.kind === 'voidgrub') notes.push('Smiteable epic monster, not in the minigame\'s Baron / Drake / Elder list.');

  const byLevel: HealthRow[] = [];
  for (let L = startingLevel; L <= maxLevel; L++) byLevel.push({ level: L, health: r2(atLevel(health, L)), armor: r2(atLevel(armor, L)), magicResist: r2(atLevel(magicResist, L)) });
  const levelAt = (avg: number) => Math.min(maxLevel, Math.max(startingLevel, Math.round(avg)));
  const minutes = d.kind === 'elder' ? [25, 30, 35] : [5, 8, 10, 14, 15, 18, 20, 25, 30, 35];
  const worked: WorkedValue[] = minutes.filter((m) => (spawn.firstSpawn === null || m * 60 >= spawn.firstSpawn) && (spawn.despawn === undefined || m * 60 < spawn.despawn))
    .map((m) => {
      const row = levelByMinute.find((x) => x.minute === m);
      if (!row) throw new Error(`no fixture level at minute ${m}`);
      const level = levelAt(row.averageChampionLevel);
      return { minute: m, averageChampionLevel: row.averageChampionLevel, level, health: r2(atLevel(health, level)) };
    });
  return {
    id: d.id, name, character: d.character, kind: d.kind, ...(d.element ? { element: d.element } : {}), tags,
    smiteable: true, minigame: d.minigame, icon: d.icon, startingLevel, maxLevel, levelsUpAfterSpawn: d.kind === 'baron',
    health, armor, magicResist, healthRegen: { value: regen, source: 'bin' }, attackDamage,
    attackSpeed: rec.attackSpeedModifiable?.baseValue ?? 0, spawn, byLevel, worked, notes,
  };
}

const smite = buildSmite();
const monsters = DEFS.map(buildMonster);
fact('growth'); fact('campLevel'); fact('atakhanRemoved');
// epic characters shipped in the 16.23 Rift list that are not built, with the reason
const excluded = [
  { character: 'sru_atakhan', why: `the bin and the map11 character list / camp "Atakhan" still ship it, but the wiki marks it removed in V26.01 ("${FACTS.atakhanRemoved.quote.replace(/\n/g, ' ')}"); the 16.16 fixtures record no Atakhan kill` },
  { character: 'sru_dragon_ruined', why: `in the Rift character list but not one of the Dragon camp types on map11 (${[...dragonTypes].join(', ')}); no level growth in its record — a mode / event variant` },
  { character: 'sru_dragon', why: 'generic dragon record (no element); the Dragon camp spawns the typed drakes above (DragonParty is a mutator type without its own character)' },
  { character: 'sru_riftherald_mercenary', why: 'the summoned ally Herald, not a monster to smite' },
  { character: 'sru_horde_mini', why: 'Voidmites: small monsters spawned by Voidgrubs, not epic' },
  { character: 'sru_baronspawn', why: 'Baron spawn-animation prop' },
];
if (campNames.has('Atakhan') === false) excluded[0].why = 'not on map11';

const file: MonstersFile = {
  meta: {
    patch: DDRAGON_VERSION,
    generatedAt: new Date().toISOString(),
    sources: {
      bin: `CommunityDragon 16.23 character bins game/data/characters/<x>/<x>.bin.json, map11.bin.json (${sources.contentBuild})`,
      items: 'data/raw/cdragon/items.cdtb.bin.json (jungle pets 1101-1103, same content build)',
      strings: 'data/raw/cdragon/lol.stringtable.json (names)',
      ddragon: `Data Dragon ${DDRAGON_VERSION} summoner.json (Smite cooldown, charges, range, icon)`,
      wiki: `League wiki ${read(path.join(CACHE, 'index.json')).fetched}: Module:SpellData/data, Smite, the monster pages (infobox starting level, spawn timers), Monster, Dragon pit, Baron pit, Template:Growth scaling — quotes in packages/monsters/src/facts.ts`,
      fixtures: `data/fixtures/riot: ${fixtureGames} ranked games on 16.x (aggregate average champion level per minute only)`,
    },
    iconDirs: { monster: 'img/monster', summoner: 'img/summoner' },
    growthFormula: { expression: 'stat(level) = base + perLevel × (level − 1) × (0.7025 + 0.0175 × (level − 1))', source: 'wiki Template:Growth scaling (the {{gs}} used by every monster infobox); base and perLevel from the character bins' },
    monsterLevel: { rule: 'level = clamp(round(average level of all 10 champions), startingLevel, maxLevel), taken when the monster spawns; Baron Nashor also levels up after spawning (30 s out of combat)', source: 'wiki Monster "Camp level", Baron Nashor "Delayed Evolution", infobox startinglevel' },
    levelByMinute: { source: `data/fixtures/riot (${fixtureGames} games, patch 16.16)`, note: 'EMPIRICAL, not a game rule: the game sets monster level from the average champion level, not from the clock. Use it to turn a "game time" slider into a level; `worked` values below use it.', values: levelByMinute },
    excluded,
    counts: { monsters: monsters.length, minigame: monsters.filter((m) => m.minigame).length, disagreements: disagreements.length },
  },
  smite,
  monsters,
  disagreements,
};
for (const f of [...Object.keys(SUMMONER_ICONS)]) if (![...smite.tiers.map((t) => t.icon), ...smite.tiers.flatMap((t) => Object.values(t.iconByPet ?? {}))].includes(f)) throw new Error(`summoner icon ${f} unused`);
for (const m of monsters) if (!MONSTER_ICONS[m.icon]) throw new Error(`${m.id}: no icon source for ${m.icon}`);
fs.writeFileSync(OUT, JSON.stringify(file, null, 1) + '\n');
console.log(`monsters.json: ${monsters.length} monsters (${file.meta.counts.minigame} for the minigame), Smite ${smite.tiers.map((t) => `${t.name} ${t.monsterDamage}`).join(' / ')}, ${disagreements.length} disagreements`);
