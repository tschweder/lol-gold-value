#!/usr/bin/env node
// Downloads the League wiki pages used as a CROSS-CHECK for monsters.json into packages/monsters/wiki-cache/.
// DATA ONLY: scripts/wiki-check.ts reads them with string functions, nothing is evaluated.
//
//   npm run wiki:fetch        (skips pages already cached; delete wiki-cache/<file> to refresh)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const CACHE = path.resolve(here, '..', 'wiki-cache');
const API = 'https://wiki.leagueoflegends.com/en-us/api.php';
const UA = 'Mozilla/5.0 (lolgv monsters cross-check)';
export const PAGES = [
  'Smite', 'Baron Nashor', 'Elder Dragon', 'Rift Herald', 'Voidgrub', 'Atakhan',
  'Infernal Drake', 'Ocean Drake', 'Mountain Drake', 'Cloud Drake', 'Hextech Drake', 'Chemtech Drake',
  'Monster', 'Dragon pit (League of Legends)', 'Baron pit', 'Template:Growth scaling',
  // Lua DATA table read as text (never executed): Smite / Unleashed Smite / Primal Smite numbers
  'Module:SpellData/data',
];
const file = (t: string) => t.replace(/[^A-Za-z0-9]+/g, '_') + '.wikitext';
fs.mkdirSync(CACHE, { recursive: true });
const todo = PAGES.filter((t) => !fs.existsSync(path.join(CACHE, file(t))));
for (let i = 0; i < todo.length; i += 20) {
  const batch = todo.slice(i, i + 20);
  const url = `${API}?action=query&prop=revisions&rvprop=content|timestamp&rvslots=main&format=json&formatversion=2&redirects=1&titles=${encodeURIComponent(batch.join('|'))}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json: any = await res.json();
  const norm = new Map<string, string>(); for (const n of json.query?.normalized ?? []) norm.set(n.from, n.to);
  const redir = new Map<string, string>(); for (const n of json.query?.redirects ?? []) redir.set(n.from, n.to);
  const pages = new Map<string, string>(); for (const p of json.query?.pages ?? []) if (!p.missing) pages.set(p.title, p.revisions?.[0]?.slots?.main?.content ?? '');
  for (const t0 of batch) {
    let t = norm.get(t0) ?? t0; t = redir.get(t) ?? t;
    const c = pages.get(t);
    if (c === undefined) { console.error(`missing ${t0}`); continue; }
    fs.writeFileSync(path.join(CACHE, file(t0)), c);
    console.log(`${t0}${t !== t0 ? ` -> ${t}` : ''}: ${c.length} chars`);
  }
  await new Promise((ok) => setTimeout(ok, 400));
}
fs.writeFileSync(path.join(CACHE, 'index.json'), JSON.stringify({ fetched: new Date().toISOString().slice(0, 10), source: API, pages: Object.fromEntries(PAGES.map((t) => [t, file(t)])) }, null, 1) + '\n');
