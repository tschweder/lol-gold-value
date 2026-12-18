// Item pipeline, step 2: self-hosted icons (the site makes no third-party requests).
//   node packages/pipeline/src/fetch-icons.ts [--force]
// Item icons     -> apps/web/public/img/item/<itemId>.png
// Champion icons -> apps/web/public/img/champion/<ChampionId>.png
// Ability icons  -> apps/web/public/img/spell/<file>.png and img/passive/<file>.png (docs/SPEC-damage.md §3): the
//                   file names the kits carry (AbilityKit.icon, passive.icon); a kit without them falls back to the
//                   names in the raw Data Dragon snapshot (data/raw/ddragon/championFull.json).
// Source: Data Dragon CDN, pinned to the pipeline patch. Downloads are validated as PNG and written as inert bytes.

import fs from 'node:fs';
import path from 'node:path';
import { P, PATCH } from './paths.ts';
import type { ItemsFile } from '../../engine/src/types.ts';

const CDN = `https://ddragon.leagueoflegends.com/cdn/${PATCH}/img`;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_BYTES = 512 * 1024;

interface Job { url: string; dest: string; label: string }

async function fetchOne(job: Job, attempt = 1): Promise<string | null> {
  try {
    const res = await fetch(job.url, { headers: { 'user-agent': 'Mozilla/5.0 (lolgv pipeline)' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) throw new Error(`unexpectedly large (${buf.length} bytes)`);
    if (buf.length < 100 || !buf.subarray(0, 8).equals(PNG_MAGIC)) throw new Error('not a PNG');
    fs.writeFileSync(job.dest + '.part', buf);
    fs.renameSync(job.dest + '.part', job.dest);
    return null;
  } catch (e) {
    if (attempt < 3) { await new Promise((r) => setTimeout(r, 400 * attempt)); return fetchOne(job, attempt + 1); }
    return `${job.label}: ${(e as Error).message} (${job.url})`;
  }
}

export function championIds(): string[] {
  // Preferred: Data Dragon champion.json from the raw snapshot; fallback: generated kits file.
  if (fs.existsSync(P.ddragonChampions)) {
    const dd = JSON.parse(fs.readFileSync(P.ddragonChampions, 'utf8')) as { data: Record<string, { id: string }> };
    return Object.values(dd.data).map((c) => c.id).sort();
  }
  if (fs.existsSync(P.kitsFile)) {
    const kits = JSON.parse(fs.readFileSync(P.kitsFile, 'utf8')) as { kits: { id: string }[] };
    return kits.kits.map((k) => k.id).sort();
  }
  throw new Error('No champion list available: need data/raw/ddragon/champion.json or data/generated/champion-kits.json');
}

export const SAFE_FILE = /^[A-Za-z0-9][A-Za-z0-9_.\-]{0,80}\.png$/;

export interface AbilityIcon { championId: string; slot: 'P' | 'Q' | 'W' | 'E' | 'R'; kind: 'spell' | 'passive'; file: string; source: 'kit' | 'ddragon' }

/**
 * The ability and passive icon files of every champion: from the kits when they name them, else from the raw Data
 * Dragon snapshot (spells in Q, W, E, R order, then the passive). File names are untrusted data: anything that is not
 * a plain "Name.png" is refused (reported as a problem, not fetched).
 */
export function abilityIcons(): { icons: AbilityIcon[]; problems: string[] } {
  const problems: string[] = [];
  const icons: AbilityIcon[] = [];
  type KitLike = { id: string; abilities: Record<'Q' | 'W' | 'E' | 'R', { icon?: string }>; passive?: { icon?: string } };
  const kits: KitLike[] = fs.existsSync(P.kitsFile) ? (JSON.parse(fs.readFileSync(P.kitsFile, 'utf8')) as { kits: KitLike[] }).kits : [];
  type DD = { data: Record<string, { id: string; spells: { image: { full: string } }[]; passive: { image: { full: string } } }> };
  const dd: DD | undefined = fs.existsSync(P.ddragonChampionFull) ? JSON.parse(fs.readFileSync(P.ddragonChampionFull, 'utf8')) as DD : undefined;
  const ids = kits.length ? kits.map((k) => k.id) : dd ? Object.keys(dd.data) : [];
  const slots = ['Q', 'W', 'E', 'R'] as const;
  for (const id of ids.sort()) {
    const kit = kits.find((k) => k.id === id);
    const raw = dd?.data[id];
    const add = (slot: AbilityIcon['slot'], kind: AbilityIcon['kind'], fromKit: string | undefined, fromDd: string | undefined) => {
      const file = fromKit ?? fromDd;
      if (!file) { problems.push(`${id} ${slot}: no icon name in the kit or in Data Dragon`); return; }
      if (!SAFE_FILE.test(file)) { problems.push(`${id} ${slot}: refusing icon name "${file}"`); return; }
      icons.push({ championId: id, slot, kind, file, source: fromKit ? 'kit' : 'ddragon' });
    };
    slots.forEach((slot, i) => add(slot, 'spell', kit?.abilities[slot]?.icon, raw?.spells?.[i]?.image?.full));
    add('P', 'passive', kit?.passive?.icon, raw?.passive?.image?.full);
  }
  return { icons, problems };
}

export async function fetchIcons(force = false): Promise<{ fetched: number; skipped: number; failures: string[] }> {
  const items = (JSON.parse(fs.readFileSync(P.itemsOut, 'utf8')) as ItemsFile).items;
  fs.mkdirSync(P.iconItems, { recursive: true });
  fs.mkdirSync(P.iconChampions, { recursive: true });
  const jobs: Job[] = [];
  for (const it of items) jobs.push({ url: `${CDN}/item/${it.id}.png`, dest: path.join(P.iconItems, it.icon), label: `item ${it.id} ${it.name}` });
  for (const id of championIds()) {
    if (!/^[A-Za-z0-9]+$/.test(id)) throw new Error(`Refusing suspicious champion id "${id}"`);
    jobs.push({ url: `${CDN}/champion/${id}.png`, dest: path.join(P.iconChampions, `${id}.png`), label: `champion ${id}` });
  }
  fs.mkdirSync(P.iconSpells, { recursive: true });
  fs.mkdirSync(P.iconPassives, { recursive: true });
  const ab = abilityIcons();
  const seen = new Set<string>();
  for (const icon of ab.icons) {
    const dest = path.join(icon.kind === 'spell' ? P.iconSpells : P.iconPassives, icon.file);
    if (seen.has(dest)) continue;
    seen.add(dest);
    jobs.push({ url: `${CDN}/${icon.kind}/${encodeURIComponent(icon.file)}`, dest, label: `${icon.kind} ${icon.championId} ${icon.slot} ${icon.file}` });
  }
  const todo = jobs.filter((j) => force || !fs.existsSync(j.dest) || fs.statSync(j.dest).size < 100);
  const failures: string[] = [...ab.problems];
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const job = todo[next++];
      const err = await fetchOne(job);
      if (err) failures.push(err);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return { fetched: todo.length - (failures.length - ab.problems.length), skipped: jobs.length - todo.length, failures };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = await fetchIcons(process.argv.includes('--force'));
  console.log(`icons: ${res.fetched} fetched, ${res.skipped} already present, ${res.failures.length} failed`);
  if (res.failures.length) {
    for (const f of res.failures) console.error('  - ' + f);
    process.exit(1);
  }
}
