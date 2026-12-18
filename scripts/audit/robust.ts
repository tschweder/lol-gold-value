import { data, engine, sc, item } from './h.ts';
const S = sc('mid-bruiser');
const fin = (v: any, path = ''): string[] => { const bad: string[] = []; const walk = (x: any, p: string) => { if (typeof x === 'number') { if (!Number.isFinite(x)) bad.push(p); } else if (Array.isArray(x)) x.forEach((y, i) => walk(y, `${p}[${i}]`)); else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) walk(y, `${p}.${k}`); }; walk(v, path); return bad; };
// 1. tunables at min and max for ALL items with tunables, generic + 3 champions
let n = 0; const issues: string[] = [];
const champs = [undefined, 'Jinx', 'Karthus', 'Ornn', 'Soraka', 'Zed'];
for (const m of data.models as any[]) {
  if (!m.tunables) continue;
  const base: any = {}; for (const c of champs) base[String(c)] = engine.valueItem(m.itemId, { scenario: S, championId: c });
  for (const [k, t] of Object.entries<any>(m.tunables)) for (const end of ['min', 'max'] as const) for (const c of champs) {
    const v = engine.valueItem(m.itemId, { scenario: S, championId: c, tunables: { [m.itemId]: { [k]: t[end] } } }); n++;
    const b = fin(v); if (b.length) issues.push(`NaN ${m.name} ${k}=${end} ${c}: ${b.slice(0, 3)}`);
    for (const e of v.effects) { if (e.gold < -1e-9 && !e.isCost) issues.push(`NEG ${m.name} ${k}=${end}(${t[end]}) ${c} ${e.effectId} ${e.gold.toFixed(1)}`); }
    // effects that changed although they do not use the tunable
    const b0 = base[String(c)];
    for (const e of v.effects) { const e0 = b0.effects.find((x: any) => x.effectId === e.effectId && x.passiveRef === e.passiveRef); if (!e.tunablesUsed.includes(k) && Math.abs(e.gold - e0.gold) > 0.5 && ['utility', 'gold', 'ignored'].includes(e.type)) issues.push(`LEAK ${m.name} ${k}=${end} ${c} ${e.effectId} ${e0.gold.toFixed(0)}→${e.gold.toFixed(0)}`); }
    if (v.totals.efficiency !== null && (v.totals.efficiency > 4 || v.totals.efficiency < 0)) issues.push(`EFF ${m.name} ${k}=${end}(${t[end]}) ${c}: ${(v.totals.efficiency * 100).toFixed(0)}%`);
    // monotonic direction sanity: max should not be below min by sign flip? record extremes
  }
  // out-of-range input is clamped?
  const k0 = Object.keys(m.tunables)[0]; const t0 = m.tunables[k0];
  const over = engine.valueItem(m.itemId, { scenario: S, tunables: { [m.itemId]: { [k0]: t0.max * 1000 + 1e6 } } }), atMax = engine.valueItem(m.itemId, { scenario: S, tunables: { [m.itemId]: { [k0]: t0.max } } });
  if (Math.abs(over.totals.totalGold - atMax.totals.totalGold) > 1e-6) issues.push(`CLAMP ${m.name} ${k0}: over-range not clamped`);
  const nan = engine.valueItem(m.itemId, { scenario: S, tunables: { [m.itemId]: { [k0]: NaN } } }); if (fin(nan).length) issues.push(`NaN-input ${m.name}`);
}
console.log('tunable evaluations', n, 'issues', issues.length); console.log(issues.filter((x) => !x.startsWith('EFF')).join('\n')); const cnt: any = {}; for (const x of issues) cnt[x.split(' ')[0]] = (cnt[x.split(' ')[0]] ?? 0) + 1; console.log(JSON.stringify(cnt)); console.log([...new Set(issues.filter((x) => x.startsWith('EFF')).map((x) => x.replace(/ (undefined|Jinx|Karthus|Ornn|Soraka|Zed): \d+%$/, '')))].join('; '));
// 2. edge builds
const tryB = (label: string, ids: number[], c?: string, scen = S) => { try { const v = engine.valueBuild(ids, { scenario: scen, championId: c }); const b = fin(v); console.log(`${label} [${c ?? 'generic'}]: cost ${v.totals.cost} value ${Math.round(v.totals.totalGold)} eff ${v.totals.efficiency === null ? 'null' : (v.totals.efficiency * 100).toFixed(0) + '%'} perSlot ${Math.round(v.totals.valuePerSlot)} suppressed ${v.suppressed.length} warnings ${v.warnings.length}${b.length ? ' NONFINITE ' + b.slice(0, 3) : ''}${v.items.some((i: any) => i.effects.some((e: any) => e.gold < -1e-9 && !e.isCost)) ? ' NEGATIVE' : ''}`); if (process.argv.includes('-v')) console.log('   ' + v.warnings.join(' | ').slice(0, 600)); return v; } catch (e: any) { console.log(`${label} [${c}]: THROWS ${e.message}`); } };
const I = (s: string) => item(s).id;
for (const c of [undefined, 'Jinx', 'Karthus']) {
  tryB('empty build', [], c);
  tryB('6× Infinity Edge', Array(6).fill(I('Infinity Edge')), c);
  tryB("6× Rabadon's", Array(6).fill(I("Rabadon's Deathcap")), c);
  tryB('6× Long Sword', Array(6).fill(I('Long Sword')), c);
  tryB('6× Cloak of Agility (90% crit)', Array(6).fill(I('Cloak of Agility')), c);
  tryB('two boots', [I("Berserker's Greaves"), I("Sorcerer's Shoes")], c);
  tryB('non-rankables: Muramana+Seraph+Fimbul+Bloodsong+Crimson Lucidity', [I('Muramana'), I("Seraph's Embrace"), I('Fimbulwinter'), I('Bloodsong'), I('Crimson Lucidity')], c);
  tryB('trinkets only', [I('Stealth Ward'), I('Oracle Lens')], c);
  tryB('Manamune+Muramana', [I('Manamune'), I('Muramana')], c);
  tryB('Tear+Archangel', [I('Tear of the Goddess'), I("Archangel's Staff")], c);
  tryB('Sterak+Shieldbow+Maw', [I("Sterak's Gage"), I('Immortal Shieldbow'), I('Maw of Malmortius')], c);
  tryB('Sheen+Trinity+Lich Bane+Iceborn', [I('Sheen'), I('Trinity Force'), I('Lich Bane'), I('Iceborn Gauntlet')], c);
  tryB('LDR+Mortal+Serylda+BC+Terminus', [I("Lord Dominik's Regards"), I('Mortal Reminder'), I("Serylda's Grudge"), I('Black Cleaver'), I('Terminus')], c);
  tryB('Thornmail+Morello+Mortal+Chempunk', [I('Thornmail'), I('Morellonomicon'), I('Mortal Reminder'), I('Chempunk Chainsword')], c);
  tryB("Zhonya+Seeker's", [I("Zhonya's Hourglass"), I("Seeker's Armguard")], c);
  tryB('Sunfire+Hollow+Bami', [I('Sunfire Aegis'), I('Hollow Radiance'), I("Bami's Cinder")], c);
  tryB('7 items', [I('Kraken Slayer'), I('Infinity Edge'), I('Phantom Dancer'), I('Bloodthirster'), I("Lord Dominik's Regards"), I("Runaan's Hurricane"), I("Berserker's Greaves")], c);
}
// champion who cannot use item
for (const [i, c] of [['Actualizer', 'Katarina'], ['Muramana', 'Riven'], ["Runaan's Hurricane", 'Darius'], ["Kalista's Black Spear", 'Jinx'], ['Tear of the Goddess', 'Garen'], ['Ardent Censer', 'Zed'], ['Scorchclaw Pup', 'Jinx'], ['Manamune', 'Yasuo']] as const) {
  const v = engine.valueItem(I(i), { scenario: S, championId: c });
  console.log(`${i} on ${c}: total ${Math.round(v.totals.totalGold)} (stats ${Math.round(v.totals.statGold)}, passive ${Math.round(v.totals.passiveGold)}) eff ${v.totals.efficiency === null ? 'null' : (v.totals.efficiency * 100).toFixed(0) + '%'} warnings: ${v.warnings.join(' | ')}`);
}
try { engine.valueItem(999999, { scenario: S }); } catch (e: any) { console.log('unknown item:', e.message); }
try { engine.valueItem(I('Kraken Slayer'), { scenario: S, championId: 'Nobody' }); } catch (e: any) { console.log('unknown champion:', e.message); }
// odd scenarios
for (const mod of [{ targetsHit: 1 }, { targetsHit: 5 }, { alliesAffected: 0 }, { alliesAffected: 4 }, { fightDuration: 1 }, { fightDuration: 60 }, { fightInterval: 5 }, { level: 1 }, { level: 18 }, { minutesHeld: 0 }, { target: { maxHealth: 500, armor: 0, magicResist: 0, avgHealthPercent: 100 } }, { target: { maxHealth: 8000, armor: 400, magicResist: 400, avgHealthPercent: 1 } }, { baselineGold: 0 }, { baselineGold: 30000 }]) {
  const S2 = { ...S, ...mod, id: 'x' } as any;
  let bad = 0, neg = 0, hi = 0; let worst = '';
  for (const c of [undefined, 'Jinx', 'Karthus', 'Ornn', 'Soraka']) for (const v of engine.tableRows({ scenario: S2, championId: c })) { if (fin(v.totals).length) { bad++; worst = v.name; } for (const e of v.effects) if (e.gold < -1e-9 && !e.isCost) { neg++; worst = `${v.name}/${e.effectId}=${e.gold.toFixed(0)}`; } if (!c && v.totals.efficiency !== null && v.totals.efficiency > 4 && (data.items.find((i: any) => i.id === v.itemId) as any).rankable) { hi++; worst = `${v.name} ${(v.totals.efficiency * 100).toFixed(0)}%`; } }
  console.log(`scenario ${JSON.stringify(mod)}: nonfinite ${bad}, negative ${neg}, generic>400% ${hi} ${worst}`);
}
