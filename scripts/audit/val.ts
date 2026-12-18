import { data, engine, sc, item } from './h.ts';
// usage: val.ts "Item|Champion|scenario?|k=v,k=v" ...
for (const a of process.argv.slice(2)) {
  const [iq, champ, scen, sets] = a.split('|');
  const it: any = item(iq); const S = sc(scen || 'mid-bruiser');
  const ctx: any = { scenario: S }; if (champ) ctx.championId = data.kits.find((k: any) => k.id.toLowerCase() === champ.toLowerCase() || k.name.toLowerCase() === champ.toLowerCase())!.id;
  if (sets) { const t: any = {}; for (const kv of sets.split(',')) { const [k, v] = kv.split('='); t[k] = Number(v); } ctx.tunables = { [it.id]: t }; }
  const v = engine.valueItem(it.id, ctx);
  console.log(`\n### ${v.name} / ${champ || 'generic'} / ${S.id}${sets ? ' / ' + sets : ''}: stats ${Math.round(v.totals.statGold)} passive ${Math.round(v.totals.passiveGold)} total ${Math.round(v.totals.totalGold)} eff ${v.totals.efficiency === null ? 'n/a' : (v.totals.efficiency * 100).toFixed(1)}% (generic ${(v.totals.genericEfficiency * 100).toFixed(1)}%)`);
  if (!champ) console.log('   refs: ' + v.referenceUsers.championIds.join(', '));
  for (const l of v.stats) if (champ) console.log(`   stat ${l.stat} ${l.amount} fit ${l.fit.toFixed(2)} → ${Math.round(l.gold)}${l.note ? ' (' + l.note.slice(0, 60) + ')' : ''}`);
  for (const e of v.effects) {
    console.log(`   [${e.grade}] ${e.effectId} (${e.type}) generic ${Math.round(e.genericGold)} → ${Math.round(e.gold)}`);
    for (const s of e.steps) if (!/^Gold value|^Estimate|^Not valued/.test(s.label)) console.log(`        ${s.label}: ${s.value}${s.unit ? ' ' + s.unit : ''}${s.formula ? `  [${String(s.formula).slice(0, 150)}]` : ''}`);
  }
}
