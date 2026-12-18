#!/usr/bin/env node
// Downloads the League wiki rune data templates (Template:Rune data <Rune name>) for every rune in runes.json into
// packages/runes/wiki-cache/<id>.wikitext. DATA ONLY: scripts/wiki-check.ts reads them with string functions, nothing is evaluated.
//
//   npm run wiki:fetch        (skips files already cached; --refresh re-downloads into an empty wiki-cache)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(here, '..');
const ROOT = path.resolve(PKG, '..', '..');
const CACHE = path.join(PKG, 'wiki-cache');
const API = 'https://wiki.leagueoflegends.com/en-us/api.php';
const UA = 'Mozilla/5.0 (lolgv runes cross-check)';
const runes = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/generated/runes.json'), 'utf8')).runes as { id: number; name: string; tree: string }[];
// wiki page names that differ from the game name
const WIKI_NAME: Record<number, string> = { 8316: 'Jack of All Trades', 5008: 'Adaptive Force (Rune)', 5005: 'Attack Speed (Rune)', 5007: 'Ability Haste (Rune)', 5010: 'Move Speed (Rune)', 5001: 'Health Scaling (Rune)', 5011: 'Health (Rune)', 5013: 'Tenacity and Slow Resist (Rune)' };
fs.mkdirSync(CACHE, { recursive: true });
const todo = runes.filter((r) => r.tree !== 'Shards' && !fs.existsSync(path.join(CACHE, `${r.id}.wikitext`)));
const index: Record<number, string> = {};
for (const r of runes) index[r.id] = `Template:Rune data ${WIKI_NAME[r.id] ?? r.name}`;
for (let i = 0; i < todo.length; i += 20) {
  const batch = todo.slice(i, i + 20);
  const url = `${API}?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&redirects=1&titles=${encodeURIComponent(batch.map((r) => index[r.id]).join('|'))}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json: any = await res.json();
  const norm = new Map<string, string>(); for (const n of json.query?.normalized ?? []) norm.set(n.from, n.to);
  const redir = new Map<string, string>(); for (const n of json.query?.redirects ?? []) redir.set(n.from, n.to);
  const pages = new Map<string, string>(); for (const p of json.query?.pages ?? []) if (!p.missing) pages.set(p.title, p.revisions?.[0]?.slots?.main?.content ?? '');
  for (const r of batch) {
    let t = norm.get(index[r.id]) ?? index[r.id]; t = redir.get(t) ?? t;
    const c = pages.get(t);
    if (c === undefined) { console.error(`missing ${index[r.id]}`); continue; }
    fs.writeFileSync(path.join(CACHE, `${r.id}.wikitext`), c);
  }
  await new Promise((ok) => setTimeout(ok, 400));
}
fs.writeFileSync(path.join(CACHE, 'index.json'), JSON.stringify({ fetched: new Date().toISOString().slice(0, 10), source: API, titles: index }, null, 1) + '\n');
console.log(`wiki-cache: ${fs.readdirSync(CACHE).filter((f) => f.endsWith('.wikitext')).length} templates`);
