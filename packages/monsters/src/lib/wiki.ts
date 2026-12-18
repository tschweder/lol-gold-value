// String-only readers for the cached wiki pages (data, never evaluated).
import fs from 'node:fs';
import path from 'node:path';
import type { Fact } from '../facts.ts';

export function page(cache: string, name: string): string {
  const f = path.join(cache, `${name}.wikitext`);
  if (!fs.existsSync(f)) throw new Error(`wiki-cache/${name}.wikitext missing (npm run wiki:fetch)`);
  return fs.readFileSync(f, 'utf8');
}

/** The fact's value after checking its quote is still on the cached page. */
export function fact(cache: string, f: Fact, key: string): Fact['value'] {
  const text = page(cache, f.page);
  if (!text.includes(f.quote)) throw new Error(`fact ${key}: quote no longer on wiki-cache/${f.page}.wikitext — re-read the page and update src/facts.ts`);
  if (!f.quote.includes(String(f.value))) throw new Error(`fact ${key}: value ${f.value} not in its quote`);
  return f.value;
}

/** Fields of the `{{Infobox unit` whose name is `name` (first one when omitted). */
export function infobox(text: string, name?: string): Record<string, string> {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].startsWith('{{Infobox unit')) continue;
    const fields: Record<string, string> = {};
    let depth = 1; // inside "{{Infobox unit"; nested {{GalleryHelper … }} blocks span lines
    for (let j = i + 1; j < lines.length && depth > 0; j++) {
      const m = depth === 1 ? /^\|\s*([a-z]+)\s*=\s*(.*)$/.exec(lines[j]) : null;
      if (m) fields[m[1]] = m[2].trim();
      depth += (lines[j].match(/\{\{/g) ?? []).length - (lines[j].match(/\}\}/g) ?? []).length;
    }
    if (!name || fields.name === name) return fields;
  }
  throw new Error(`no Infobox unit${name ? ` named ${name}` : ''}`);
}

/** a or a*b (the wiki's {{#expr:3625*1.15}}), nothing else */
function num(s: string): number {
  const e = /^\{\{#expr:\s*([\d.]+)\s*\*\s*([\d.]+)\s*\}\}$/.exec(s.trim());
  if (e) return Number(e[1]) * Number(e[2]);
  const n = Number(s.trim());
  if (!Number.isFinite(n)) throw new Error(`not a number: ${s}`);
  return n;
}

/** {{gs|base|perLevel|from|to}} → numbers; a plain number → { base, perLevel: 0 } */
export function growth(s: string | undefined): { base: number; perLevel: number; from?: number; to?: number } | null {
  if (s === undefined) return null;
  const t = s.replace(/^\{\{tt\|([^|]+)\|[^}]*\}\}$/, '$1').trim();
  const m = /^\{\{gs\|((?:\{\{[^}]*\}\}|[^|])+)\|((?:\{\{[^}]*\}\}|[^|])+)\|(\d+)\|(\d+)\}\}$/.exec(t);
  if (m) return { base: num(m[1]), perLevel: num(m[2]), from: Number(m[3]), to: Number(m[4]) };
  if (/^[\d.]+$/.test(t)) return { base: Number(t), perLevel: 0 };
  return null; // a {{pp|…}} table or prose: not comparable
}

/** "20:00" → 1200 */
export function clock(s: string | undefined): number | null {
  const m = /^(\d+):(\d\d)$/.exec((s ?? '').trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
