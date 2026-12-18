import fs from 'node:fs';
import { data } from './h.ts';
const sr = JSON.parse(fs.readFileSync('data/research/sr-items.json', 'utf8')).items;
const srById = new Map<number, any>(sr.map((i: any) => [i.id, i]));
const skip = new Set((process.argv[3] ?? '').split(',').filter(Boolean));
const cls = process.argv[2];
const short = (v: any): string => JSON.stringify(v, (k, x) => (Array.isArray(x) && x.length === 18 && typeof x[0] === 'number' ? `[L1 ${x[0]} L11 ${x[10]} L18 ${x[17]}]` : x)).replace(/"/g, '');
const cv = (v: any) => { const f = (x: any) => { if (!x) return ''; const parts: string[] = []; if (x.flat) parts.push(x.flat.byLevel ? `${x.flat.level1}→${x.flat.level18}(L11 ${x.flat.byLevel[10]})` : JSON.stringify(x.flat)); for (const k of Object.keys(x)) if (!['flat', 'key', 'kind', 'scalesWithLevel', 'ranged', 'displayMultiplier', 'raw'].includes(k)) parts.push(`${k}=${JSON.stringify(x[k])}`); return parts.join(' ').replace(/"/g, ''); }; return `${v.key}: ${f(v)}${v.ranged ? ' |R ' + f(v.ranged) : ''}`; };
for (const it of data.items as any[]) {
  if (cls && it.class !== cls) continue;
  if (skip.has(String(it.id))) continue;
  const m: any = data.models.find((x: any) => x.itemId === it.id);
  if (!it.passives.length) continue;
  const s = srById.get(it.id);
  console.log(`\n## ${it.name} (${it.id}) ${it.cost.total}g ${short(it.stats)} ${m.referenceUsers ? 'HINT:' + short({ ...m.referenceUsers, why: undefined }) : ''}${it.requires ? ' REQ:' + short(it.requires) : ''}`);
  for (const [k, t] of Object.entries<any>(m.tunables ?? {})) console.log(`   T ${k}=${t.default} [${t.min}..${t.max}] ${t.help?.slice(0, 230)}`);
  it.passives.forEach((p: any, i: number) => {
    const sp = s.passives[i];
    console.log(` [${p.kind}] ${p.name}${m.passives[i].uniqueGroup ? ' {' + m.passives[i].uniqueGroup + '}' : ''} cd=${sp.cooldown?.seconds ?? '-'}: ${p.text}`);
    console.log(`    bin: ${(sp.values ?? []).map(cv).join('; ').slice(0, 600)}${s.hiddenDataValues ? ' | hidden ' + short(s.hiddenDataValues).slice(0, 200) : ''}`);
    for (const ef of m.passives[i].effects) {
      const { id, label, grade, type, notes, sourceKeys, rationale, reason, ...rest } = ef;
      console.log(`    - [${grade}] ${type} ${id}: ${short(rest).slice(0, 420)}${reason ? ' REASON: ' + reason.slice(0, 160) : ''}${rationale ? ' RAT: ' + rationale.slice(0, 330) : ''}`);
    }
  });
}
