// Downloads the League wiki ability templates (Template:Data <Champion>/<Ability>)
// used by the wiki cross-check. Output: wiki-cache/<ChampionId>/<slot><n>.wikitext
// plus wiki-cache/index.json. The downloads are DATA ONLY: they are parsed with
// regular expressions by scripts/wiki-crosscheck.ts and never evaluated.
//
//   node scripts/fetch-wiki.ts            (all champions; skips files already cached)
//   node scripts/fetch-wiki.ts Karthus Anivia
//   node scripts/fetch-wiki.ts --out=wiki-live Karthus Anivia   (fresh download into a new directory, nothing skipped; used by
//                                                               scripts/tooltip-check.ts to compare against the live wiki)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(here, '..');
const ROOT = path.resolve(PKG, '..', '..');
const OUT = process.argv.find((a) => a.startsWith('--out='))?.slice(6);
const CACHE = OUT ? path.resolve(PKG, OUT) : path.join(PKG, 'wiki-cache');
if (OUT && fs.existsSync(CACHE) && fs.readdirSync(CACHE).length) throw new Error(`--out directory ${CACHE} must be new or empty`);
const API = 'https://wiki.leagueoflegends.com/en-us/api.php';
const UA = 'Mozilla/5.0 (lolgv kits cross-check)';

const lua = fs.readFileSync(path.join(ROOT, 'data/raw/wiki/ChampionData.lua'), 'utf8');
interface Entry { wikiName: string; apiname: string; skills: Record<string, string[]> }
const entries: Entry[] = [];
{
  const re = /^  \["([^"]+)"\] = \{$/gm;
  const heads = [...lua.matchAll(re)];
  heads.forEach((m, i) => {
    const block = lua.slice(m.index!, i + 1 < heads.length ? heads[i + 1].index! : lua.length);
    const api = /\["apiname"\]\s*=\s*"([^"]+)"/.exec(block)?.[1];
    if (!api) return;
    const skills: Record<string, string[]> = {};
    for (const s of ['i', 'q', 'w', 'e', 'r']) {
      const line = new RegExp(`\\["skill_${s}"\\]\\s*=\\s*\\{([^}]*)\\}`).exec(block)?.[1] ?? '';
      skills[s.toUpperCase()] = [...line.matchAll(/"([^"]+)"/g)].map((x) => x[1]);
    }
    entries.push({ wikiName: m[1], apiname: api, skills });
  });
}
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const todo = entries.filter((e) => e.apiname !== 'GnarBig' && (only.length === 0 || only.includes(e.apiname)));

const indexPath = path.join(CACHE, 'index.json');
const index: Record<string, { wikiName: string; files: { slot: string; ability: string; file: string; title: string }[] }> = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : {};

const jobs: { e: Entry; slot: string; n: number; ability: string; title: string; file: string }[] = [];
for (const e of todo) {
  index[e.apiname] = { wikiName: e.wikiName, files: [] };
  for (const [slot, list] of Object.entries(e.skills))
    list.forEach((ability, n) => {
      const title = `Template:Data ${e.wikiName}/${ability}`;
      const file = `${e.apiname}/${slot}${n + 1}.wikitext`;
      index[e.apiname].files.push({ slot, ability, file, title });
      if (!fs.existsSync(path.join(CACHE, file))) jobs.push({ e, slot, n, ability, title, file });
    });
}
console.log(`${todo.length} champions, ${jobs.length} templates to fetch`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let missing = 0;
for (let i = 0; i < jobs.length; i += 20) {
  const batch = jobs.slice(i, i + 20);
  const url = `${API}?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&formatversion=2&redirects=1&titles=${encodeURIComponent(batch.map((j) => j.title).join('|'))}`;
  let json: any = null;
  for (let attempt = 0; attempt < 4 && !json; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      json = await res.json();
    } catch (err) {
      console.error(`retry ${attempt + 1}: ${(err as Error).message}`);
      await sleep(2000 * (attempt + 1));
    }
  }
  if (!json) { console.error('giving up on batch', i); continue; }
  const norm = new Map<string, string>();
  for (const n of json.query?.normalized ?? []) norm.set(n.from, n.to);
  const redir = new Map<string, string>();
  for (const n of json.query?.redirects ?? []) redir.set(n.from, n.to);
  const pages = new Map<string, string>();
  for (const p of json.query?.pages ?? []) if (!p.missing) pages.set(p.title, p.revisions?.[0]?.slots?.main?.content ?? '');
  for (const j of batch) {
    let t = norm.get(j.title) ?? j.title;
    t = redir.get(t) ?? t;
    const content = pages.get(t);
    if (content === undefined) { missing++; console.error('missing', j.title); continue; }
    fs.mkdirSync(path.dirname(path.join(CACHE, j.file)), { recursive: true });
    fs.writeFileSync(path.join(CACHE, j.file), content);
  }
  await sleep(350);
}
fs.writeFileSync(indexPath, JSON.stringify(index, null, 1) + '\n');
console.log(`done; missing ${missing}`);
