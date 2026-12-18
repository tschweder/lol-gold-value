#!/usr/bin/env node
// Command-line front end for the engine: inspect one item, one champion, a build or the exchange rates.
//
//   node packages/engine/cli.ts item <id|name> [--champion Karthus] [--scenario mid-bruiser] [--set key=value ...] [--json]
//   node packages/engine/cli.ts champion <id> [--scenario mid-bruiser]
//   node packages/engine/cli.ts build <id|name> <id|name> ... [--champion X] [--scenario ...]
//   node packages/engine/cli.ts next <id|name> ... --champion X [--limit 10]
//   node packages/engine/cli.ts rates [--scenario ...]
//   node packages/engine/cli.ts fits <champion> <champion> ... [--scenario ...]
//   node packages/engine/cli.ts table [--champion X] [--class legendary] [--encoded]
//   node packages/engine/cli.ts refs [--class legendary]          reference users R(item) of every item, to read as a player
//
// Options: --kits real|fixture|auto (default auto: the generated kits when present, else the test fixture).

import { createEngine } from './src/index.ts';
import type { AppData, EngineDebug, EvalContext, ItemRecord, ItemValuation, StatKey } from './src/index.ts';
import { STAT_KEYS, STAT_LABELS, TODO_REASON_PREFIX } from './src/index.ts';
import { findScenario, loadAppData } from './node/load-data.ts';

const argv = process.argv.slice(2);
const cmd = argv[0];
const positional: string[] = [];
const opt: Record<string, string[]> = {};
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith('--')) { (opt[key] ??= []).push(next); i++; } else (opt[key] ??= []).push('true');
  } else positional.push(a);
}
const one = (k: string) => opt[k]?.[0];
const f0 = (x: number) => Math.round(x).toString();
const f2 = (x: number) => (Math.round(x * 100) / 100).toString();
const pct = (x: number | null) => (x === null ? 'n/a' : `${(x * 100).toFixed(1)}%`);

function usage(): never {
  console.log(`usage:
  cli.ts item <id|name> [--champion <ChampionId>] [--scenario <id>] [--set <tunable>=<value>] [--json]
  cli.ts champion <ChampionId> [--scenario <id>]
  cli.ts build <item> <item> ... [--champion <ChampionId>]
  cli.ts next <item> ... --champion <ChampionId> [--limit 10] [--class legendary] [--by-cost]
  cli.ts rates [--scenario <id>]
  cli.ts damage <ChampionId> [item ...] [--level 11] [--health 2000] [--armor 80] [--mr 60] [--hp% 100] [--crit expected|none|always] [--combo QAWAER]
  cli.ts fits <ChampionId> ... [--scenario <id>]
  cli.ts table [--champion <ChampionId>] [--class legendary] [--encoded]
  cli.ts refs [--class legendary]
  cli.ts sim <ChampionId> [item ...] [--duration 10] [--mode auto|autos-only|custom] [--priority QWEA] [--level 11] [--health 2000] [--armor 80] [--mr 60] [--hp% 100] [--crit expected|none|always] [--runes …] [--no-ult] [--no-resources] [--no-stop] [--events 30]
  cli.ts rune <id|name> --champion <ChampionId> [item ...] [--scenario <id>] [--set <tunable>=<value>]   (one rune on its own page, next to the items)
options: --runes default|none|<id,id,...> (champion mode, build / next / item / damage; default: the champion's default page)
         --match-stage (judge a build at the stage nearest its cost)   --offense-share <0..1|neutral>   --kits real|fixture|auto   --scenario early|mid|late|full-squishy|bruiser|tank (default mid-bruiser)`);
  process.exit(cmd ? 1 : 0);
}
if (!cmd || cmd === 'help' || cmd === '--help') usage();

const data: AppData & { kitsSource: string } = await loadAppData({ kits: (one('kits') as 'real' | 'fixture' | 'auto') ?? 'auto' });
const engine = createEngine(data) as ReturnType<typeof createEngine> & { debug: EngineDebug };
const scenario = findScenario(data.scenarios, one('scenario') ?? 'mid-bruiser');

function findItem(q: string): ItemRecord {
  const byId = data.items.find((i) => String(i.id) === q);
  if (byId) return byId;
  const lc = q.toLowerCase();
  const exact = data.items.filter((i) => i.name.toLowerCase() === lc);
  if (exact.length) return exact[0];
  const partial = data.items.filter((i) => i.name.toLowerCase().includes(lc));
  if (partial.length === 1) return partial[0];
  throw new Error(partial.length ? `"${q}" is ambiguous: ${partial.map((i) => `${i.name} (${i.id})`).join(', ')}` : `No item matches "${q}"`);
}
function findChampion(q: string): string {
  const lc = q.toLowerCase();
  const k = data.kits.find((x) => x.id.toLowerCase() === lc || x.name.toLowerCase() === lc);
  if (!k) throw new Error(`No champion "${q}" in the ${data.kitsSource} kits (${data.kits.length} champions)`);
  return k.id;
}
function findRune(q: string) {
  const runes = data.runes?.runes ?? [];
  const lc = q.toLowerCase();
  const r = runes.find((x) => String(x.id) === q) ?? runes.find((x) => x.name.toLowerCase() === lc) ?? runes.filter((x) => x.name.toLowerCase().includes(lc))[0];
  if (!r) throw new Error(`No rune matches "${q}"${runes.length ? '' : ' (no data/generated/runes.json)'}`);
  return r;
}
/** --runes default | none | id,id,... (runes of the Shards tree become the shards) */
function runeOption(): EvalContext['runes'] {
  const v = one('runes');
  if (v === undefined || v === 'true') return undefined;
  if (v === 'default' || v === 'none') return v;
  const ids = v.split(',').map((x) => findRune(x.trim()));
  const perks = ids.filter((r) => r.tree !== 'Shards'), shards = ids.filter((r) => r.tree === 'Shards');
  return { primaryStyle: perks[0]?.treeId ?? 0, subStyle: perks.find((r) => r.treeId !== perks[0]?.treeId)?.treeId ?? 0, perks: perks.map((r) => r.id), shards: shards.map((r) => r.id) };
}
function context(item?: ItemRecord): EvalContext {
  const ctx: EvalContext = { scenario };
  const runes = runeOption();
  if (runes !== undefined) ctx.runes = runes;
  const champ = one('champion');
  if (champ) ctx.championId = findChampion(champ);
  if (one('match-stage')) ctx.matchStageToBuild = true;
  const share = one('offense-share');
  if (share !== undefined && share !== 'true') ctx.offenseShare = share === 'neutral' ? 'neutral' : Math.max(0, Math.min(1, Number(share)));
  if (opt.set && item) {
    const t: Record<string, number> = {};
    for (const kv of opt.set) { const [k, v] = kv.split('='); t[k] = Number(v); }
    ctx.tunables = { [item.id]: t };
  }
  return ctx;
}

function printItem(v: ItemValuation, verbose = true) {
  const model = data.models.find((m) => m.itemId === v.itemId);
  console.log(`\n${v.name} (${v.itemId})  cost ${v.cost} g`);
  console.log('  stats');
  for (const l of v.stats) console.log(`    ${STAT_LABELS[l.stat].padEnd(28)} ${f2(l.amount).padStart(7)} × ${f2(l.goldPerPoint).padStart(6)} g = ${f0(l.genericGold).padStart(5)} g   fit ${f2(l.fit).padStart(4)} → ${f0(l.gold).padStart(5)} g${l.note ? `   (${l.note})` : ''}`);
  if (v.effects.length) console.log('  effects');
  for (const e of v.effects) {
    console.log(`    [${e.grade}] ${e.passiveName} / ${e.label}  (${e.type})   generic ${f0(e.genericGold)} g, fit ${f2(e.fit)} → ${f0(e.gold)} g${e.suppressedBy ? `   SUPPRESSED: ${e.suppressedBy}` : ''}`);
    if (verbose) for (const s of e.steps) console.log(`        ${s.label}: ${s.value}${s.unit ? ' ' + s.unit : ''}${s.formula ? `   [${s.formula}]` : ''}`);
    if (verbose && e.tunablesUsed.length) console.log(`        tunables: ${e.tunablesUsed.map((t) => `${t}=${model?.tunables?.[t]?.default}`).join(', ')}`);
    if (verbose && e.notes) console.log(`        note: ${e.notes}`);
  }
  const t = v.totals;
  console.log(`  totals: stat gold ${f0(t.statGold)}  passive gold ${f0(t.passiveGold)} (A ${f0(t.passiveGoldByGrade.A)} / B ${f0(t.passiveGoldByGrade.B)} / C ${f0(t.passiveGoldByGrade.C)})  total ${f0(t.totalGold)} g`);
  console.log(`          efficiency ${pct(t.efficiency)}   wiki stats-only ${pct(t.statEfficiency)}   generic ${f0(t.genericTotalGold)} g = ${pct(t.genericEfficiency)}`);
  for (const w of v.warnings) console.log(`  ! ${w}`);
}

function header() {
  console.log(`scenario ${scenario.id}: level ${scenario.level}, target ${scenario.target.maxHealth} HP / ${scenario.target.armor} armor / ${scenario.target.magicResist} MR, ${scenario.fightDuration} s fight every ${scenario.fightInterval} s, baseline ${scenario.baselineGold} g   [kits: ${data.kitsSource}, ${data.kits.length} champions]`);
}

switch (cmd) {
  case 'item': {
    if (!positional.length) usage();
    const item = findItem(positional.join(' '));
    const ctx = context(item);
    const v = engine.valueItem(item.id, ctx);
    if (one('json')) { console.log(JSON.stringify(v, null, 1)); break; }
    header();
    console.log(ctx.championId ? `champion: ${ctx.championId}` : `generic (no champion): stats at wiki prices, passives as the mean over reference users`);
    printItem(v);
    if (!ctx.championId) console.log(`  reference users: ${engine.debug.referenceUsers(item.id, scenario).slice(0, 12).join(', ')}${engine.debug.referenceUsers(item.id, scenario).length > 12 ? ', …' : ''}`);
    break;
  }
  case 'champion': {
    if (!positional.length) usage();
    const id = findChampion(positional[0]);
    const p = engine.championProfile(id, scenario);
    if (one('json')) { console.log(JSON.stringify(p, null, 1)); break; }
    header();
    const lo = engine.debug.loadout(id, scenario);
    console.log(`\n${id}: offense ${f0(p.offense.total)} per fight, effective health ${f0(p.effectiveHealth)}, kit quality ${p.parseQuality}`);
    console.log(`  offense by source: ${Object.entries(p.offense.bySource).map(([k, v]) => `${k} ${f0(v)} (${pct(v / Math.max(p.offense.total, 1e-9))})`).join(', ')}`);
    console.log(`  ultimate: cooldown ${f2(p.ultimate.cooldown)} s, availability ${pct(p.ultimate.availability)}, ${pct(p.ultimate.shareOfOffense)} of offense${p.ultimate.isToggle ? ', toggle' : ''}`);
    console.log(`  playstyle: offense share ${p.offenseShareDefault} by default (${p.offenseShareBasis}); skill order ${lo.skillOrder.join(' > ')}`);
    console.log(`  loadout (${lo.style}, ${lo.variant}): ${Object.entries(lo.bag).map(([k, v]) => `${k} ${f0(v as number)}`).join(', ')}`);
    console.log(`  mana: factor ${f2(lo.rotation.manaFactor)} (need ${f0(lo.rotation.manaNeed)}, supply ${f0(lo.rotation.manaSupply)})`);
    console.log('  stat fit');
    for (const s of STAT_KEYS) {
      const f = p.statFit[s]!;
      console.log(`    ${STAT_LABELS[s].padEnd(28)} fit ${f2(f.fit).padStart(4)}  (unclamped ${f2(f.unclamped).padStart(5)}; ${f.elasticity.toFixed(2)} g per point vs reference ${f.reference.toFixed(2)} g)  ${f.reason}`);
    }
    for (const c of p.caveats) console.log(`  - ${c}`);
    break;
  }
  case 'fits': {
    header();
    const ids = positional.map(findChampion);
    const profiles = ids.map((id) => engine.championProfile(id, scenario));
    console.log(`\n${'stat'.padEnd(28)}${ids.map((i) => i.padStart(12)).join('')}`);
    for (const s of STAT_KEYS) console.log(`${STAT_LABELS[s].padEnd(28)}${profiles.map((p) => f2(p.statFit[s]!.fit).padStart(12)).join('')}`);
    break;
  }
  case 'rates': {
    header();
    const x = engine.debug.exchangeRates(scenario);
    console.log(`\nGPO (gold per 1% of the typical champion's offense) = ${f2(x.GPO)}   anchored on attack damage and ability power (mean); per stat: ${x.offense.map((o) => `${o.stat} ${f2(o.goldPerPercent)}`).join(', ')}`);
    console.log(`GPE (gold per 1% of the typical champion's effective health) = ${f2(x.GPE)}   anchored on health; per stat: ${x.defense.map((o) => `${o.stat} ${f2(o.goldPerPercent)}`).join(', ')}`);
    console.log(`gold per point of damage ${f2(x.goldPerDamage)}; a point of health given to an ally counts as ${f2(x.allyHealWeight)} damage (= the health price)`);
    console.log('\nprices, reference gold per point (what fit 1 means) and reference marginal gains (% per point)');
    for (const s of STAT_KEYS) console.log(`  ${STAT_LABELS[s].padEnd(28)} ${f2(x.prices[s]).padStart(8)} g   ref ${f2(x.ref[s as StatKey] ?? 0).padStart(8)} g   refO ${(x.refO[s as StatKey] ?? 0).toFixed(4)}   refE ${(x.refE[s as StatKey] ?? 0).toFixed(4)}`);
    break;
  }
  case 'build':
  case 'next': {
    const items = positional.map(findItem);
    const ctx = context();
    header();
    console.log(ctx.championId ? `champion: ${ctx.championId}` : 'generic (no champion)');
    const b = engine.valueBuild(items.map((i) => i.id), ctx);
    if (cmd === 'build') {
      for (const v of b.items) printItem(v, false);
      if (b.stage) console.log(`\njudged at the stage nearest the build's cost: ${b.stage.label} (${b.stage.baselineGold} g; asked for ${b.stage.requestedScenarioId})`);
      console.log(`\nbuild: cost ${b.totals.cost} g, value ${f0(b.totals.totalGold)} g, efficiency ${pct(b.totals.efficiency)}, per slot ${f0(b.totals.valuePerSlot)} g, generic ${f0(b.totals.genericTotalGold)} g`);
      console.log('stat breakdown: ' + b.statBreakdown.map((l) => `${l.stat} ${f2(l.amount)} → ${f0(l.gold)} g (fit ${f2(l.fit)})`).join('; '));
      for (const r of b.runes ?? []) console.log(`rune: ${r.name} (${r.runeId}) ${f0(r.gold)} g${r.lines.length ? ` - ${r.lines.map((l) => `${l.label} ${f0(l.gold)} g`).join(', ')}` : ''}`);
      if (b.runes) console.log(`runes: ${f0(b.totals.runeGold ?? 0)} g (free; not in the build value or the efficiency)`);
      for (const s of b.suppressed) console.log(`suppressed: ${s.passiveRef} - ${s.reason}`);
      for (const w of b.warnings) console.log(`! ${w}`);
    } else {
      const ranked = engine.rankNextItems(items.map((i) => i.id), ctx, { limit: Number(one('limit') ?? 15), ...(opt.class ? { classes: opt.class } : {}), ...(one('by-cost') ? { sortBy: 'goldPerGold' as const } : {}) });
      console.log(`\ngold added${ctx.championId ? ` for ${ctx.championId}` : ''} by the next item after [${items.map((i) => i.name).join(', ')}] (build value ${f0(b.totals.totalGold)} g)`);
      for (const r of ranked) console.log(`  ${r.valuation.name.padEnd(30)} +${f0(r.goldGained).padStart(5)} g   ${f2(r.goldPerGold).padStart(5)} g per g   cost ${r.valuation.cost}`);
    }
    break;
  }
  case 'table': {
    const ctx = context();
    header();
    const classes = opt.class;
    const encodedOnly = Boolean(one('encoded'));
    const isStub = (id: number) => { const m = data.models.find((x) => x.itemId === id); return !m || m.passives.some((p) => p.effects.some((e) => e.type === 'ignored' && e.reason.startsWith(TODO_REASON_PREFIX))); };
    const t0 = performance.now();
    const rows = engine.tableRows(ctx);
    const ms = performance.now() - t0;
    console.log(`\n${'item'.padEnd(30)}${'cost'.padStart(6)}${'stats'.padStart(8)}${'passive'.padStart(9)}${'total'.padStart(8)}${'eff'.padStart(8)}${'wiki'.padStart(8)}`);
    for (const v of rows) {
      const item = data.items.find((i) => i.id === v.itemId)!;
      if (classes && !classes.includes(item.class)) continue;
      if (encodedOnly && isStub(v.itemId)) continue;
      console.log(`${v.name.slice(0, 29).padEnd(30)}${String(v.cost).padStart(6)}${f0(v.totals.statGold).padStart(8)}${f0(v.totals.passiveGold).padStart(9)}${f0(v.totals.totalGold).padStart(8)}${pct(v.totals.efficiency).padStart(8)}${pct(v.totals.statEfficiency).padStart(8)}`);
    }
    console.log(`\n${rows.length} rows in ${ms.toFixed(0)} ms (first call, not memoised)`);
    break;
  }
  case 'damage': {
    if (!positional.length) usage();
    const id = findChampion(positional[0]);
    const items = positional.slice(1).map(findItem);
    const num = (k: string, d: number) => { const v = one(k); return v === undefined ? d : Number(v); };
    const r = engine.damageCalc({ championId: id, level: num('level', 11), itemIds: items.map((i) => i.id),
      target: { maxHealth: num('health', 2000), armor: num('armor', 80), magicResist: num('mr', 60), currentHealthPercent: num('hp%', 100) },
      crit: (one('crit') as 'none' | 'expected' | 'always' | undefined) ?? 'expected', ...(one('combo') ? { combo: String(one('combo')).split('') } : {}),
      ...(runeOption() !== undefined ? { runes: runeOption() } : {}) });
    console.log(`${id} level ${r.level}, ranks ${Object.entries(r.ranks).map(([k, v]) => `${k}${v}`).join(' ')}; AD ${f0(r.stats.attackDamage)}, AP ${f0(r.stats.abilityPower)}, crit ${f0(r.stats.critChancePercentEffective)}%`);
    console.log(`dummy: effective armor ${f2(r.mitigation.effectiveArmor)} (× ${f2(r.mitigation.physical)}), effective magic resist ${f2(r.mitigation.effectiveMagicResist)} (× ${f2(r.mitigation.magic)})`);
    console.log(`basic attack: ${f0(r.autoAttack.raw)} → ${f0(r.autoAttack.afterMitigation)}${r.autoAttack.onHit.map((l) => ` + ${l.label} ${f0(l.afterMitigation)}`).join('')} = ${f0(r.autoAttack.total)}`);
    for (const a of r.abilities) {
      console.log(`\n${a.slot} ${a.name} (rank ${a.rank}/${a.maxRank}${a.cooldown !== undefined ? `, ${f2(a.cooldown)} s` : ''}${a.cost ? `, ${f0(a.cost.amount)} ${a.cost.resource}${a.cost.healthCost ? ` + ${f0(a.cost.healthCost)} health` : ''}` : ''}) ${a.quality}: ${f0(a.totalAfterMitigation)} (${f2(a.percentOfCurrentHealth)}% of current health)`);
      for (const l of a.lines) console.log(`    ${l.label}${l.variantOf ? ` [or: ${l.variantOf}${l.counted ? ', counted' : ''}]` : ''}${l.blend ? ` [modelled: ${l.blend}]` : ''}: ${l.formula}`);
      if (a.toggle) console.log(`    toggle: ${f2(a.toggle.damagePerSecond)} damage per second while it is on`);
      for (const n of a.notes ?? []) console.log(`    - ${n}`);
    }
    for (const p of r.itemProcs) for (const l of p.lines) console.log(`\n${p.name} / ${l.label}: ${l.formula}   (${(l.notes ?? []).join('; ')})`);
    if (r.runePage) console.log(`\nrune page (${r.runePage.source}): ${r.runePage.page.perks.join(', ')} / shards ${r.runePage.page.shards.join(', ')}${r.runePage.problems.length ? `   NOT LEGAL: ${r.runePage.problems.join('; ')}` : ''}`);
    for (const p of r.runeProcs) for (const l of p.lines) console.log(`${p.name} / ${l.label}: ${l.formula}   (${(l.notes ?? []).join('; ')})`);
    console.log(`\ncombo ${r.combo.sequence.join(' ')}: ${f0(r.combo.total)} (${f2(r.combo.percentOfCurrentHealth)}%)${r.combo.kills ? `, kills (overkill ${f0(r.combo.overkill)})` : ''}`);
    for (const st of r.combo.steps) console.log(`    ${st.what.padEnd(40)} ${f0(st.damage).padStart(6)}  → ${f0(st.remainingHealth)}${st.afterKill ? '   (after the kill)' : ''}`);
    for (const w of r.warnings) console.log(`! ${w}`);
    break;
  }
  case 'refs': {
    header();
    const classes = opt.class ?? ['legendary'];
    for (const item of data.items) {
      if (!classes.includes(item.class)) continue;
      const users = engine.debug.referenceUsers(item.id, scenario);
      const model = data.models.find((m) => m.itemId === item.id);
      const hint = model?.referenceUsers ? `   hint ${JSON.stringify({ ...model.referenceUsers, why: undefined })}` : '';
      console.log(`${item.name.padEnd(28)} ${String(users.length).padStart(3)}: ${users.slice(0, 14).join(', ')}${users.length > 14 ? ', …' : ''}${hint}`);
    }
    break;
  }
  case 'sim': {
    if (!positional.length) usage();
    const id = findChampion(positional[0]);
    const items = positional.slice(1).map(findItem);
    const num = (k: string, d: number) => { const v = one(k); return v === undefined ? d : Number(v); };
    const t0 = performance.now();
    const r = engine.simulateFight({ championId: id, level: num('level', 11), itemIds: items.map((i) => i.id),
      target: { maxHealth: num('health', 2000), armor: num('armor', 80), magicResist: num('mr', 60), currentHealthPercent: num('hp%', 100) },
      crit: (one('crit') as 'none' | 'expected' | 'always' | undefined) ?? 'expected', duration: num('duration', 10),
      mode: (one('mode') as 'auto' | 'autos-only' | 'custom' | undefined) ?? (one('priority') ? 'custom' : 'auto'),
      ...(one('priority') ? { priority: String(one('priority')).toUpperCase().split('') as ('Q' | 'W' | 'E' | 'R' | 'A')[] } : {}),
      useUltimate: !one('no-ult'), resources: !one('no-resources'), stopAtKill: !one('no-stop'),
      ...(runeOption() !== undefined ? { runes: runeOption() } : {}) });
    const ms = performance.now() - t0;
    console.log(`${id}: ${f0(r.totalDamage)} damage in ${f2(r.duration)} s = ${f2(r.dps)} DPS${r.timeToKill !== undefined ? `; dummy dead at ${f2(r.timeToKill)} s` : ''}   (priority ${(r.priority ?? []).join(' > ')}; ${ms.toFixed(1)} ms)`);
    console.log(`by type: physical ${f0(r.byType.physical)}, magic ${f0(r.byType.magic)}, true ${f0(r.byType.true)}`);
    for (const b of r.bySource) console.log(`  ${b.label.padEnd(36)} ${f0(b.damage).padStart(7)}  ${(b.share * 100).toFixed(1).padStart(5)}%${b.casts !== undefined ? `  casts ${b.casts}` : ''}${b.hits !== undefined ? `  hits ${b.hits}` : ''}`);
    const n = num('events', 30);
    if (n > 0) { console.log(`events (first ${Math.min(n, r.events.length)} of ${r.events.length}):`); for (const e of r.events.slice(0, n)) console.log(`  ${e.t.toFixed(2).padStart(6)} s  ${e.what.slice(0, 60).padEnd(60)} ${f0(e.damage).padStart(6)} ${e.damageType.padEnd(8)} → ${f0(e.remainingHealth)}`); }
    for (const a of r.assumptions) console.log(`- ${a}`);
    for (const w of r.warnings) console.log(`! ${w}`);
    break;
  }
  case 'rune': {
    if (!positional.length || !one('champion')) usage();
    const rune = findRune(positional[0]);
    const items = positional.slice(1).map(findItem);
    const ctx = context();
    ctx.runes = { primaryStyle: rune.treeId, subStyle: 0, perks: rune.tree === 'Shards' ? [] : [rune.id], shards: rune.tree === 'Shards' ? [rune.id] : [] };
    if (opt.set) { const t: Record<string, number> = {}; for (const kv of opt.set) { const [k, v] = kv.split('='); t[k] = Number(v); } ctx.runeTunables = { [rune.id]: t }; }
    header();
    const b = engine.valueBuild(items.map((i) => i.id), ctx);
    const model = data.runeModels?.find((m) => m.runeId === rune.id);
    console.log(`champion: ${ctx.championId}${items.length ? `, next to ${items.map((i) => i.name).join(', ')}` : ''}\n\n${rune.name} (${rune.id}) - ${rune.tree}${rune.tree === 'Shards' ? '' : `, row ${rune.row}`}\n  ${rune.text.replace(/\n+/g, ' / ')}`);
    for (const r of b.runes ?? []) for (const e of r.lines) {
      console.log(`  [${e.grade}] ${e.label}  (${e.type})   ${f0(e.gold)} g`);
      for (const st of e.steps) console.log(`      ${st.label}: ${st.value}${st.unit ? ' ' + st.unit : ''}${st.formula ? `   [${st.formula}]` : ''}`);
      if (e.tunablesUsed.length) console.log(`      tunables: ${e.tunablesUsed.map((t) => `${t}=${model?.tunables?.[t]?.default}`).join(', ')}`);
    }
    console.log(`  total ${f0(b.totals.runeGold ?? 0)} g (gold equivalent; runes are free)`);
    for (const w of b.warnings) if (!/^Rune page:/.test(w)) console.log(`  ! ${w}`);
    break;
  }
  default:
    usage();
}
