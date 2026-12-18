import fs from 'node:fs';
const sr = JSON.parse(fs.readFileSync('data/research/sr-items.json', 'utf8')).items;
const dir = 'packages/models/src/items/';
const files = fs.readdirSync(dir);
const compact = (v) => {
  const f = (x) => { if (!x) return ''; const parts = []; if (x.flat) parts.push(x.flat.byLevel ? `L1 ${x.flat.level1}→L18 ${x.flat.level18} [L6 ${x.flat.byLevel[5]}, L11 ${x.flat.byLevel[10]}, L16 ${x.flat.byLevel[15]}]` : JSON.stringify(x.flat)); for (const k of Object.keys(x)) if (!['flat', 'key', 'kind', 'scalesWithLevel', 'ranged'].includes(k)) parts.push(`${k}=${JSON.stringify(x[k])}`); return parts.join(' '); };
  return `${v.key} (${v.kind}): ${f(v)}${v.ranged ? ' | RANGED ' + f(v.ranged) : ''}`;
};
const noModel = process.argv.includes('--nomodel');
for (const q of process.argv.slice(2).filter((a) => !a.startsWith('--'))) {
  const it = sr.find((i) => String(i.id) === q || i.name.toLowerCase() === q.toLowerCase());
  if (!it) { console.log('NOT FOUND', q); continue; }
  console.log(`\n################ ${it.name} (${it.id}) ${it.class} cost ${it.cost.total} stats ${JSON.stringify(it.stats)} limits ${JSON.stringify(it.limits)} rules ${JSON.stringify(it.rules)}`);
  for (const p of it.passives) {
    console.log(`--- [${p.kind}] ${p.name} unique=${p.unique} cd=${JSON.stringify(p.cooldown)} wikiCd=${JSON.stringify(p.wikiCooldown)}`);
    console.log(`TEXT: ${p.text}`);
    for (const v of p.values ?? []) console.log('   ' + compact(v));
    if (p.wikiText) console.log(`WIKI: ${p.wikiText}`);
  }
  console.log('hidden:', JSON.stringify(it.hiddenDataValues));
  if (it.active) console.log('active:', JSON.stringify(it.active));
  if (!noModel) { const f = files.find((x) => x.startsWith(it.id + '-')); console.log(`=== MODEL ${f}`); console.log(fs.readFileSync(dir + f, 'utf8').replace(/^\/\/.*\n/gm, '')); }
}
