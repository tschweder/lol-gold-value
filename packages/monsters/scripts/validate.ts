#!/usr/bin/env node
// Validates data/generated/monsters.json against the contract (src/types.ts) and against its own evidence:
// numbers re-read from the bins, health tables recomputed, wiki quotes still present, icons present as PNGs.
//
//   node scripts/validate.ts        (exit 1 on any problem)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FACTS, type FactKey } from '../src/facts.ts';
import { MONSTER_ICONS, SUMMONER_ICONS } from '../src/icons.ts';
import { fact } from '../src/lib/wiki.ts';
import type { MonstersFile } from '../src/types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(here, '..');
const ROOT = path.resolve(PKG, '..', '..');
const file: MonstersFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/generated/monsters.json'), 'utf8'));
const errors: string[] = [];
const err = (s: string) => errors.push(s);
const num = (v: unknown, what: string, min = -Infinity) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < min) err(`${what}: ${JSON.stringify(v)} is not a number >= ${min}`); };
const close = (a: number, b: number) => Math.abs(a - b) <= 0.011;
const curve = (b: number, p: number, L: number) => b + p * (L - 1) * (0.7025 + 0.0175 * (L - 1));
const png = (f: string) => fs.existsSync(f) && fs.readFileSync(f).subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
const SOURCES = new Set(['bin', 'ddragon', 'wiki', 'fixtures', 'stringtable']);

// ---- meta
const m = file.meta;
if (m.patch !== '16.23.1') err(`meta.patch ${m.patch}`);
for (const k of ['bin', 'ddragon', 'wiki', 'fixtures']) if (!m.sources?.[k]) err(`meta.sources.${k} missing`);
if (!m.growthFormula?.expression?.includes('0.7025 + 0.0175')) err('meta.growthFormula');
const lbm = m.levelByMinute?.values ?? [];
if (lbm.length < 30) err('levelByMinute has fewer than 30 minutes');
lbm.forEach((r, i) => { num(r.averageChampionLevel, `levelByMinute[${r.minute}]`, 1); if (i && r.averageChampionLevel < lbm[i - 1].averageChampionLevel) err(`levelByMinute decreases at minute ${r.minute}`); if (r.averageChampionLevel > 18) err(`levelByMinute > 18 at ${r.minute}`); });

// ---- Smite
const s = file.smite;
if (s.key !== 'SummonerSmite' || s.damageType !== 'true') err('smite key / damage type');
num(s.cooldown, 'smite.cooldown', 1); num(s.charges, 'smite.charges', 1); num(s.rechargeTime, 'smite.rechargeTime', 1); num(s.range, 'smite.range', 1);
if (s.startingCharges > s.charges) err('smite starting charges > charges');
const ids = s.tiers.map((t) => t.id).join(',');
if (ids !== 'smite,unleashed,primal') err(`smite tiers ${ids}`);
s.tiers.forEach((t, i) => {
  num(t.monsterDamage, `smite.${t.id}.monsterDamage`, 1); num(t.petDamage, `smite.${t.id}.petDamage`, 0);
  if (i && t.monsterDamage <= s.tiers[i - 1].monsterDamage) err(`smite tier ${t.id} not stronger than ${s.tiers[i - 1].id}`);
  if (i && (t.upgradeAtTreats ?? 0) <= (s.tiers[i - 1].upgradeAtTreats ?? 0)) err(`smite tier ${t.id} upgrade threshold not ascending`);
  for (const f of [t.icon, ...Object.values(t.iconByPet ?? {})]) {
    if (!SUMMONER_ICONS[f]) err(`smite icon ${f} has no source`);
    if (!png(path.join(ROOT, 'apps/web/public/img/summoner', f))) err(`img/summoner/${f} missing or not a PNG`);
  }
  for (const [k, v] of Object.entries(t.sources)) if (!SOURCES.has(v)) err(`smite.${t.id}.sources.${k} = ${v}`);
});
const dd = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/raw/ddragon/summoner.json'), 'utf8')).data.SummonerSmite;
if (s.cooldown !== dd.cooldown[0] || s.charges !== Number(dd.maxammo) || s.range !== dd.range[0]) err('smite cooldown / charges / range differ from Data Dragon');

// ---- monsters
const want = ['baron', 'infernal-drake', 'ocean-drake', 'mountain-drake', 'cloud-drake', 'hextech-drake', 'chemtech-drake', 'elder-dragon'];
const minigame = file.monsters.filter((x) => x.minigame).map((x) => x.id);
for (const w of want) if (!minigame.includes(w)) err(`minigame monster ${w} missing`);
if (new Set(file.monsters.map((x) => x.id)).size !== file.monsters.length) err('duplicate monster ids');
for (const x of file.monsters) {
  const at = `monster ${x.id}`;
  const bin = JSON.parse(fs.readFileSync(path.join(PKG, 'raw', `${x.character}.bin.json`), 'utf8'));
  const rec: any = Object.entries(bin).find(([k, v]: [string, any]) => v?.__type === 'CharacterRecord' && k.endsWith('/CharacterRecords/Root'))![1];
  const pairs: [string, { base: number; perLevel: number }, string, string][] = [
    ['health', x.health, 'baseHPModifiable', 'hpPerLevelModifiable'], ['armor', x.armor, 'baseArmorModifiable', 'armorPerLevelModifiable'],
    ['magicResist', x.magicResist, 'baseMR', 'mrPerLevel'], ['attackDamage', x.attackDamage, 'baseDamageModifiable', 'damagePerLevelModifiable']];
  for (const [n, st, b, p] of pairs) if (st.base !== (rec[b]?.baseValue ?? 0) || st.perLevel !== (rec[p]?.baseValue ?? 0)) err(`${at}: ${n} differs from the bin`);
  if (!x.tags.includes('Monster_Epic') || !x.smiteable) err(`${at}: not an epic smiteable monster`);
  if (!(x.startingLevel >= 1 && x.startingLevel <= x.maxLevel && x.maxLevel <= 18)) err(`${at}: levels ${x.startingLevel}-${x.maxLevel}`);
  if (x.byLevel.length !== x.maxLevel - x.startingLevel + 1) err(`${at}: byLevel rows`);
  x.byLevel.forEach((r, i) => {
    if (r.level !== x.startingLevel + i) err(`${at}: byLevel level ${r.level}`);
    if (!close(r.health, curve(x.health.base, x.health.perLevel, r.level))) err(`${at}: health at ${r.level}`);
    if (!close(r.armor, curve(x.armor.base, x.armor.perLevel, r.level)) || !close(r.magicResist, curve(x.magicResist.base, x.magicResist.perLevel, r.level))) err(`${at}: resists at ${r.level}`);
    if (i && r.health < x.byLevel[i - 1].health) err(`${at}: health decreases at ${r.level}`);
  });
  for (const w of x.worked) {
    const row = lbm.find((r) => r.minute === w.minute);
    const lv = Math.min(x.maxLevel, Math.max(x.startingLevel, Math.round(row?.averageChampionLevel ?? NaN)));
    if (!row || w.level !== lv || !close(w.health, curve(x.health.base, x.health.perLevel, lv))) err(`${at}: worked value at ${w.minute} min`);
    if (x.spawn.firstSpawn !== null && w.minute * 60 < x.spawn.firstSpawn) err(`${at}: worked value before spawn`);
  }
  if (x.spawn.firstSpawn === null && !x.spawn.condition) err(`${at}: no spawn time and no condition`);
  if (x.spawn.firstSpawn !== null) num(x.spawn.firstSpawn, `${at}.spawn.firstSpawn`, 60);
  if (x.spawn.respawn !== null) num(x.spawn.respawn, `${at}.spawn.respawn`, 60);
  if (!MONSTER_ICONS[x.icon] || !png(path.join(ROOT, 'apps/web/public/img/monster', x.icon))) err(`${at}: icon ${x.icon}`);
  if (x.healthRegen.value !== (rec.baseStaticHPRegenModifiable?.baseValue ?? 0)) err(`${at}: regen differs from the bin`);
}

// ---- disagreements and evidence
for (const d of file.disagreements) if (!d.subject || !d.bin || !d.wiki || !['bin', 'wiki', 'neither'].includes(d.used) || !d.why) err(`disagreement ${d.subject}: incomplete`);
if (m.counts.disagreements !== file.disagreements.length || m.counts.monsters !== file.monsters.length) err('meta.counts');
for (const k of Object.keys(FACTS) as FactKey[]) { try { fact(path.join(PKG, 'wiki-cache'), FACTS[k], k); } catch (e) { err((e as Error).message); } }
const smiteFacts: [number, FactKey][] = [[s.tiers[0].monsterDamage, 'smiteDamage'], [s.tiers[1].monsterDamage, 'unleashedDamage'], [s.tiers[2].monsterDamage, 'primalDamage'], [s.rechargeTime, 'smiteRecharge']];
for (const [v, k] of smiteFacts) if (v !== FACTS[k].value) err(`smite ${k}: ${v} != fact ${FACTS[k].value}`);

if (errors.length) { console.error(`monsters.json: ${errors.length} problem(s)\n- ${errors.join('\n- ')}`); process.exit(1); }
console.log(`monsters.json valid: Smite ${s.tiers.map((t) => t.monsterDamage).join('/')}, ${file.monsters.length} monsters, ${file.disagreements.length} disagreements recorded, ${Object.keys(FACTS).length} wiki quotes present, ${Object.keys(SUMMONER_ICONS).length + Object.keys(MONSTER_ICONS).length} icons`);
