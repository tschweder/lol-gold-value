// After `vite build`: static shells with per-route <title>, description, canonical
// and Open Graph tags (for link previews and crawlers that do not run scripts),
// plus sitemap.xml and 404.html. The shells are the same app as index.html;
// nginx serves them with `try_files $uri $uri.html /index.html`. The root (/) is the workbench: index.html itself.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const dist = path.join(root, 'dist');
const ORIGIN = (process.env.SITE_ORIGIN ?? 'https://lol.stragas.com').replace(/\/$/, '');
const SITE = 'Gold Value';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const index = await readFile(path.join(dist, 'index.html'), 'utf8');
const items = JSON.parse(await readFile(path.join(dist, 'data/items.json'), 'utf8')).items;
const kits = JSON.parse(await readFile(path.join(dist, 'data/champion-kits.json'), 'utf8')).kits;

function shell({ route, title, description, noindex }) {
  const full = esc(`${title} — ${SITE}`);
  const desc = esc(description);
  const url = esc(`${ORIGIN}${route}`);
  return index
    .replace(/<title>[^<]*<\/title>/, `<title>${full}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${desc}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${full}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${desc}$2`)
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`)
    .replace(/(<meta name="robots" content=")[^"]*(")/, `$1${noindex ? 'noindex' : 'index, follow'}$2`);
}

const routes = [
  { route: '/match', title: 'Match analysis — what each item did in your game', description: 'Look up a Riot ID, pick a recent Summoner’s Rift game and see what each item contributed: Riot’s measured damage, mitigation and healing, split per item by our estimate.' },
  { route: '/items', title: 'Items — gold efficiency of every item, passives included', description: 'Gold efficiency of every League of Legends item: raw stats at wiki prices, passives valued in gold, and everything re-weighted for the champion you play.' },
  { route: '/smite', title: 'Smite trainer — secure Baron and the drakes', description: 'Practise smiting Baron Nashor, the elemental drakes and the Elder Dragon: real 16.23 health by game time, Smite tiers, team bursts and an enemy jungler who contests.' },
  { route: '/guide', title: 'Guide — how Gold Value works', description: 'How to read Gold Value: the workbench, efficiency against the class median, champion fit and playstyle, damage over a fight, estimates and Expert mode, match analysis, and the known limitations — with the full model in an appendix.' },
  ...items.map((i) => ({ route: `/items/${i.id}`, title: `${i.name} — gold value and efficiency`, description: `What ${i.name} (${i.cost.total.toLocaleString('en-US')} g) is worth in gold: every stat, each passive with its derivation, and the value for the champion you play.` })),
  ...kits.map((k) => ({ route: `/champions/${k.id}`, title: `${k.name} — which stats and items are worth the most`, description: `How much each stat is worth to ${k.name}: fit per stat with the reason, damage by source, ultimate cooldown and availability, and the caveats of the model.` })),
];

for (const r of routes) {
  const file = path.join(dist, `${r.route.slice(1)}.html`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, shell(r));
}
await writeFile(path.join(dist, '404.html'), shell({ route: '/404', title: 'Page not found', description: 'There is nothing at this address.', noindex: true }));

const urls = ['/', ...routes.map((r) => r.route)];
await writeFile(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(ORIGIN + u)}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`[postbuild] ${routes.length} route shells, 404.html and sitemap.xml (${urls.length} URLs) for ${ORIGIN}`);
