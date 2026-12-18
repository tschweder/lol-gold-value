import fs from 'node:fs';
import { data } from './h.ts';
const sr = JSON.parse(fs.readFileSync('data/research/sr-items.json', 'utf8')).items;
const srById = new Map<number, any>(sr.map((i: any) => [i.id, i]));
const issues: string[] = [];
const P = (s: string) => issues.push(s);
const nums = (v: any, out: number[] = []): number[] => { if (typeof v === 'number') out.push(v); else if (Array.isArray(v)) v.forEach((x) => nums(x, out)); else if (v && typeof v === 'object') Object.values(v).forEach((x) => nums(x, out)); return out; };
const byName = new Map<string, { item: string; group?: string; id: number }[]>();
const groups = new Map<string, string[]>();
let nEffects = 0, nTun = 0;
for (const it of data.items as any[]) {
  const m: any = data.models.find((x: any) => x.itemId === it.id);
  const s = srById.get(it.id);
  if (!m) { P(`${it.name}: NO MODEL`); continue; }
  if (m.textHash !== it.textHash) P(`${it.name}: textHash mismatch`);
  if (m.passives.length !== it.passives.length) P(`${it.name}: passive count ${m.passives.length} vs ${it.passives.length}`);
  const usedT = new Set<string>();
  const walkT = (v: any) => { if (!v || typeof v !== 'object') return; if (typeof v.$t === 'string') { usedT.add(v.$t); return; } (Array.isArray(v) ? v : Object.values(v)).forEach(walkT); };
  it.passives.forEach((p: any, idx: number) => {
    const mp = m.passives[idx];
    if (!mp) return;
    if (mp.ref !== p.ref || mp.name !== p.name || mp.kind !== p.kind) P(`${it.name}: passive ${idx} mismatch ${mp.ref}/${mp.name}/${mp.kind} vs ${p.ref}/${p.name}/${p.kind}`);
    if (!mp.effects.length) P(`${it.name} / ${p.name}: no effects`);
    (byName.get(p.name) ?? byName.set(p.name, []).get(p.name)!).push({ item: it.name, group: mp.uniqueGroup, id: it.id });
    if (mp.uniqueGroup) (groups.get(mp.uniqueGroup) ?? groups.set(mp.uniqueGroup, []).get(mp.uniqueGroup)!).push(`${it.name}/${p.name}`);
    const sp = s?.passives?.[idx];
    const binNums = new Set<number>();
    for (const n of nums(sp?.values ?? [])) { binNums.add(+n.toFixed(6)); binNums.add(+(n * 100).toFixed(6)); binNums.add(+(n / 100).toFixed(6)); }
    for (const n of nums(s?.hiddenDataValues ?? {})) { binNums.add(+n.toFixed(6)); binNums.add(+(n * 100).toFixed(6)); binNums.add(+(n / 100).toFixed(6)); }
    for (const n of nums(sp?.cooldown ?? {})) binNums.add(n);
    if (sp?.wikiCooldown) binNums.add(Number(sp.wikiCooldown));
    for (const ef of mp.effects) {
      nEffects++;
      walkT(ef);
      if (ef.uniqueGroup) (groups.get('effect:' + ef.uniqueGroup) ?? groups.set('effect:' + ef.uniqueGroup, []).get('effect:' + ef.uniqueGroup)!).push(`${it.name}/${ef.id}`);
      // grade conventions
      const tunUp = (x: any) => x && typeof x === 'object' && ('$t' in x || 'melee' in x);
      if (ef.type === 'utility' && ef.grade !== 'C') P(`${it.name}/${ef.id}: utility not grade C (${ef.grade})`);
      if (ef.type === 'gold' && ef.grade !== 'A') P(`${it.name}/${ef.id}: gold grade ${ef.grade}`);
      if (ef.type === 'stat' && ef.grade === 'A' && (tunUp(ef.uptime) || (typeof ef.uptime === 'number' && ef.uptime !== 1) || ef.stacks)) P(`${it.name}/${ef.id}: stat grade A with assumed uptime/stacks`);
      if (ef.type === 'stat' && ef.grade === 'C') P(`${it.name}/${ef.id}: stat grade C`);
      if (['damage', 'heal', 'shield', 'penetration', 'damageAmp', 'damageReduction', 'cooldownRefund', 'resource', 'healingReceived', 'manaCost'].includes(ef.type) && ef.grade !== 'B') P(`${it.name}/${ef.id}: ${ef.type} grade ${ef.grade}`);
      if (ef.type === 'statAmp' && ef.grade !== 'A' && ef.uptime === undefined) P(`${it.name}/${ef.id}: statAmp grade ${ef.grade}`);
      // stat block repeats
      if (ef.type === 'stat') for (const k of Object.keys(ef.stats)) if (it.stats[k] !== undefined) { const a = ef.stats[k]; P(`${it.name}/${ef.id}: stat effect on ${k} which is also in the stat block (block ${it.stats[k]}, effect ${JSON.stringify(a)})`); }
      // constants vs bin
      const fields: any = {}; for (const k of ['amount', 'percent', 'stats', 'targetHealth', 'manaRestore', 'duration', 'flatPerHit', 'seconds', 'missingHealthAmp', 'percentOfDamageDealt', 'percentMore', 'adaptiveForce']) if (ef[k] !== undefined) fields[k] = ef[k];
      if (ef.trigger?.cooldown !== undefined && typeof ef.trigger.cooldown === 'number') fields.cd = ef.trigger.cooldown;
      if (ef.trigger?.everyN) fields.everyN = ef.trigger.everyN;
      const strip = (v: any): any => { if (!v || typeof v !== 'object') return v; if ('$t' in v) return undefined; if (Array.isArray(v)) return v.map(strip); const o: any = {}; for (const [k, x] of Object.entries(v)) o[k] = strip(x); return o; };
      const lits = nums(strip(fields)).filter((n) => n !== 0 && n !== 1);
      const missing = [...new Set(lits.filter((n) => !binNums.has(+n.toFixed(6))))];
      if (missing.length && ef.type !== 'utility' && ef.type !== 'ignored') P(`CONST ${it.name}/${ef.id} (${ef.type}): literals not in bin values: ${missing.slice(0, 12).join(', ')}${missing.length > 12 ? '…' : ''}   | bin: ${[...new Set(nums(sp?.values ?? []))].slice(0, 14).join(', ')}`);
    }
  });
  for (const [k, t] of Object.entries<any>(m.tunables ?? {})) {
    nTun++;
    if (!(t.default >= t.min && t.default <= t.max)) P(`${it.name}: tunable ${k} default ${t.default} outside [${t.min}, ${t.max}]`);
    if (!t.help || t.help.length < 15) P(`${it.name}: tunable ${k} lacks help`);
    if (!usedT.has(k)) P(`${it.name}: tunable ${k} unused`);
    if (!(t.step > 0)) P(`${it.name}: tunable ${k} step ${t.step}`);
  }
  for (const k of usedT) if (!m.tunables?.[k]) P(`${it.name}: tunable ref ${k} undefined`);
}
console.log(`effects ${nEffects}, tunables ${nTun}`);
console.log(issues.filter((x) => !x.startsWith('CONST')).join('\n'));
console.log('\n--- passive names on 2+ items');
for (const [n, l] of byName) if (l.length > 1) { const gs = new Set(l.map((x) => x.group ?? '(none)')); console.log(`${n}: ${l.map((x) => `${x.item}[${x.group ?? '-'}]`).join(', ')}${gs.size > 1 ? '   <<< MIXED' : ''}`); }
console.log('\n--- unique groups');
for (const [g, l] of groups) console.log(`${g}: ${l.join(', ')}`);
fs.writeFileSync('const-issues.txt', issues.filter((x) => x.startsWith('CONST')).join('\n'));
console.log('\nCONST issues:', issues.filter((x) => x.startsWith('CONST')).length);
