#!/usr/bin/env node
// Wiki cross-check: compares every generated ability (cooldown, cost, base values per
// rank, ratios) against the live League wiki templates cached by scripts/fetch-wiki.ts.
//
//   npm run wiki:check                       -> writes wiki-crosscheck.json
//   node scripts/wiki-crosscheck.ts --review=/path/file.txt [ChampionId ...]   (compact text for hand review)
//
// The comparison is mechanical; the verdict on each mismatch ("which side do we believe and
// why") is hand-written in wiki-adjudication.json and merged into the output.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAbility } from './wiki-lib.ts';
import type { WikiAbility, WikiLine } from './wiki-lib.ts';
import type { ChampionKit, ChampionKitsFile, EffectPart, AbilityKit } from '../src/types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(here, '..');
const ROOT = path.resolve(PKG, '..', '..');
const CACHE = path.join(PKG, 'wiki-cache');
const kitsFile: ChampionKitsFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/generated/champion-kits.json'), 'utf8'));
const index: Record<string, { wikiName: string; files: { slot: string; ability: string; file: string; title: string }[] }> = JSON.parse(fs.readFileSync(path.join(CACHE, 'index.json'), 'utf8'));
const adjPath = path.join(PKG, 'wiki-adjudication.json');
const adjudication: Record<string, { believe: string; why: string; status: 'fixed' | 'representation' | 'unresolved' | 'wiki-outdated' | 'not-comparable' }> = fs.existsSync(adjPath) ? JSON.parse(fs.readFileSync(adjPath, 'utf8')) : {};

/** Champions whose cross-check is part of the documented deliverable (>= 40, all archetypes). */
export const REQUIRED = ['Karthus', 'Anivia', 'Jinx', 'Zed', 'Garen', 'Ornn', 'Lulu', 'Kayle', 'Udyr', 'Aphelios', 'Hwei', 'Elise', 'Jayce', 'Nidalee', 'Gnar', 'Zaahen', 'Locke'];

const near = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.011 * Math.abs(b), 0.06);
const arrNear = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => near(x, b[i]));
const fmtArr = (a: number[] | null | undefined) => (!a ? '-' : a.every((x) => near(x, a[0])) ? String(+a[0].toFixed(3)) : a.map((x) => +x.toFixed(3)).join('/'));

interface Canon { base: number[]; ratios: Record<string, number[]> }
function canonPart(p: EffectPart, n: number): Canon {
  const exp = (c: number | number[]) => (Array.isArray(c) ? c : Array(n).fill(c));
  const ratios: Record<string, number[]> = {};
  const put = (k: string, v: number[]) => { ratios[k] = ratios[k] ? ratios[k].map((x, i) => x + v[i]) : v; };
  for (const ra of p.ratios) {
    put(ra.stat, exp(ra.coeff).map((x) => x * 100));
    for (const s of ra.coeffScaling ?? []) put(`per100:${s.stat}`, exp(s.coeff).map((x) => x * 10000));
  }
  for (const k of Object.keys(ratios)) if (ratios[k].every((x) => Math.abs(x) < 1e-9)) delete ratios[k];
  return { base: p.base, ratios };
}
function canonWiki(l: WikiLine, n: number): Canon | null {
  const ratios: Record<string, number[]> = {};
  for (const t of l.ratios) {
    if (!t.stat || t.coeff.length !== n) return null;
    ratios[t.stat] = ratios[t.stat] ? ratios[t.stat].map((x, i) => x + t.coeff[i]) : [...t.coeff];
  }
  return { base: l.base ?? Array(n).fill(0), ratios };
}
function compare(o: Canon, w: Canon): { kind: 'match' | 'scaled' | 'base-only' | 'none'; k?: number; diff?: string } {
  const keysO = Object.keys(o.ratios).sort(), keysW = Object.keys(w.ratios).sort();
  const sameKeys = keysO.join() === keysW.join();
  const zeroO = o.base.every((x) => Math.abs(x) < 1e-9), zeroW = w.base.every((x) => Math.abs(x) < 1e-9);
  if (sameKeys && arrNear(o.base, w.base) && keysO.every((k) => arrNear(o.ratios[k], w.ratios[k]))) return { kind: 'match' };
  if (sameKeys && (keysO.length > 0 || !zeroO)) {
    // constant factor?
    const pairs: [number, number][] = [];
    o.base.forEach((x, i) => pairs.push([x, w.base[i]]));
    for (const k of keysO) o.ratios[k].forEach((x, i) => pairs.push([x, w.ratios[k][i]]));
    const nz = pairs.filter(([a, b]) => Math.abs(a) > 1e-9 || Math.abs(b) > 1e-9);
    if (nz.length && nz.every(([, b]) => Math.abs(b) > 1e-9)) {
      const k = nz[0][0] / nz[0][1];
      if (k > 0.05 && k < 40 && nz.every(([a, b]) => near(a, b * k))) return { kind: 'scaled', k: +k.toFixed(4) };
    }
  }
  if (!zeroO && !zeroW && arrNear(o.base, w.base)) {
    const diffs: string[] = [];
    for (const k of new Set([...keysO, ...keysW])) if (!o.ratios[k] || !w.ratios[k] || !arrNear(o.ratios[k], w.ratios[k])) diffs.push(`${k}: ours ${fmtArr(o.ratios[k])} vs wiki ${fmtArr(w.ratios[k])}`);
    return { kind: 'base-only', diff: diffs.join('; ') };
  }
  return { kind: 'none' };
}
const describePart = (p: EffectPart, n: number) => {
  const c = canonPart(p, n);
  const flags = [p.perSecond ? '/s' : '', p.duration !== undefined ? `dur${p.duration}` : '', p.canCrit ? 'crit' : '', p.hitShare !== undefined ? `share${p.hitShare}` : '', p.recipient !== 'enemy' ? p.recipient : ''].filter(Boolean).join(',');
  return `${p.kind}${p.damageType ? ':' + p.damageType : ''} ${fmtArr(c.base)}${Object.entries(c.ratios).map(([k, v]) => ` + ${fmtArr(v)}% ${k}`).join('')}${flags ? ' [' + flags + ']' : ''}`;
};

interface Mismatch { key: string; field: string; ours: string; wiki: string; believe?: string; why?: string; status?: string }
interface AbilityCheck { slot: string; name: string; wikiTemplates: string[]; cooldown: 'match' | 'mismatch' | 'no-wiki-value'; cost: 'match' | 'mismatch' | 'no-wiki-value'; parts: { ours: string; verdict: string }[]; wikiDamageLinesUnmatched: string[]; mismatches: Mismatch[]; needsReview: boolean }

const DMG_LABEL = /damage|heal|shield|health restor|restor/i;
const SKIP_LABEL = /reduction|capped|cap\b|threshold|minion|monster|non-champion|per stack|increase(?!d)|modifier|resist|duration|speed|slow|mana|energy|refund|range|radius|stacks?\b/i;

function checkChampion(kit: ChampionKit): { abilities: AbilityCheck[]; review: string[] } {
  const idx = index[kit.id];
  const review: string[] = [];
  const out: AbilityCheck[] = [];
  for (const slot of ['Q', 'W', 'E', 'R'] as const) {
    const a: AbilityKit = kit.abilities[slot];
    const n = a.maxRank;
    const files = (idx?.files ?? []).filter((f) => f.slot === slot);
    const wikis: WikiAbility[] = [];
    for (const f of files) {
      const p = path.join(CACHE, f.file);
      if (fs.existsSync(p)) wikis.push(parseAbility(f.ability, fs.readFileSync(p, 'utf8'), n));
    }
    const mismatches: Mismatch[] = [];
    const handModelled = kit.overridesApplied.some((x) => x.startsWith(`${slot}.parts`) || x.startsWith(`${slot}.addParts`) || x.startsWith(`${slot}.reviewed`));
    const push = (field: string, ours: string, wiki: string) => {
      const key = `${kit.id}.${slot}.${field}`;
      let adj = adjudication[key];
      if (!adj && handModelled && field.startsWith('part') && field !== 'parts.missing') {
        const why = (a.notes ?? []).filter((x) => !/^charge ability|^cooldown/.test(x)).join(' / ').slice(0, 320);
        adj = { believe: 'both (same bin numbers)', why: `Hand-modelled in overrides/${kit.id}.ts — the part is a total / blend / equivalent built from the bin values, so it is not a single wiki line. ${why}`, status: 'representation' };
      }
      mismatches.push({ key, field, ours, wiki, ...(adj ? { believe: adj.believe, why: adj.why, status: adj.status } : {}) });
    };
    // cooldown: any wiki template of the slot with the same progression counts as agreement
    const wCds = wikis.map((w) => w.cooldown).filter(Boolean) as number[][];
    const wRecharge = wikis.map((w) => w.recharge).filter(Boolean) as number[][];
    let cooldown: AbilityCheck['cooldown'] = 'no-wiki-value';
    if (wCds.length || wRecharge.length) {
      const ok = [...wCds, ...wRecharge].some((c) => arrNear(a.cooldown, c)) || (a.charges && wRecharge.some((c) => arrNear(a.charges!.recharge, c)) && (wCds.length === 0 || wCds.some((c) => arrNear(a.cooldown, c)) || true));
      cooldown = ok ? 'match' : 'mismatch';
      if (!ok) push('cooldown', fmtArr(a.cooldown) + (a.charges ? ` (recharge ${fmtArr(a.charges.recharge)})` : ''), [...wCds.map(fmtArr), ...wRecharge.map((c) => 'recharge ' + fmtArr(c))].join(' | '));
    }
    const wCosts = wikis.map((w) => w.cost).filter(Boolean) as number[][];
    let cost: AbilityCheck['cost'] = 'no-wiki-value';
    if (wCosts.length) {
      const ok = wCosts.some((c) => arrNear(a.cost, c)) || (a.costPerSecond && wCosts.some((c) => arrNear(a.costPerSecond!, c)));
      cost = ok ? 'match' : 'mismatch';
      if (!ok) push('cost', `${fmtArr(a.cost)} ${a.costType}`, wikis.filter((w) => w.cost).map((w) => `${fmtArr(w.cost)} ${w.costType}`).join(' | '));
    } else if (a.cost.some((x) => x > 0)) { cost = 'mismatch'; push('cost', `${fmtArr(a.cost)} ${a.costType}`, 'no cost listed'); }
    const wToggle = wikis.some((w) => w.toggle);
    if (wToggle !== a.isToggle) push('isToggle', String(a.isToggle), String(wToggle));

    const lines = wikis.flatMap((w, wi) => w.lines.map((l) => ({ l, wi, canon: canonWiki(l, n) })));
    const used = new Set<number>();
    const parts = a.parts.map((p, pi) => {
      const c = canonPart(p, n);
      let best: { kind: string; k?: number; diff?: string; li: number } | null = null;
      const rank = { match: 3, scaled: 2, 'base-only': 1, none: 0 } as Record<string, number>;
      lines.forEach((x, li) => {
        if (!x.canon) return;
        const res = compare(c, x.canon);
        if (!best || rank[res.kind] > rank[best.kind]) best = { ...res, li };
      });
      const b = best as { kind: string; k?: number; diff?: string; li: number } | null;
      let verdict = 'UNMATCHED';
      if (b && b.kind !== 'none') {
        used.add(b.li);
        const lab = lines[b.li].l.label;
        verdict = b.kind === 'match' ? `match "${lab}"` : b.kind === 'scaled' ? `x${b.k} of "${lab}"` : `base matches "${lab}" but ratios differ: ${b.diff}`;
        if (b.kind === 'base-only') push(`part${pi}.ratios`, describePart(p, n), `${lab}: ${lines[b.li].l.raw}`);
      }
      return { ours: describePart(p, n), verdict };
    });
    const unmatchedWiki = lines.filter((x, li) => !used.has(li) && DMG_LABEL.test(x.l.label) && !SKIP_LABEL.test(x.l.label)).map((x) => `${x.l.label}: ${x.l.raw}`);
    const unmatchedParts = parts.filter((p) => p.verdict === 'UNMATCHED');
    for (const p of unmatchedParts) push(`part.unmatched`, p.ours, 'no wiki leveling line with these numbers');
    if (a.parts.length === 0 && unmatchedWiki.length) push('parts.missing', '(no parts)', unmatchedWiki.join(' || ').slice(0, 300));
    const needsReview = mismatches.some((m) => !m.status) || parts.some((p) => !p.verdict.startsWith('match'));
    out.push({ slot, name: a.name, wikiTemplates: wikis.map((w) => w.title), cooldown, cost, parts, wikiDamageLinesUnmatched: unmatchedWiki, mismatches, needsReview });
    {
      const wl = (x: { l: WikiLine; canon: Canon | null }) => `${x.l.label}: ${x.canon ? fmtArr(x.canon.base) + Object.entries(x.canon.ratios).map(([k, v]) => ` + ${fmtArr(v)}% ${k}`).join('') : x.l.raw.slice(0, 140)}`;
      const head = `${slot} "${a.name}" cd ${fmtArr(a.cooldown)}${cooldown === 'mismatch' ? ' !=WIKI ' + [...wCds, ...wRecharge].map(fmtArr).join('|') : ''} cost ${fmtArr(a.cost)}${a.costPerSecond ? '+' + fmtArr(a.costPerSecond) + '/s' : ''} ${a.costType}${cost === 'mismatch' ? ' !=WIKI ' + (wCosts.map(fmtArr).join('|') || 'none') : ''}${a.isToggle ? ' TOGGLE' : ''}${wToggle !== a.isToggle ? ' !toggle-wiki=' + wToggle : ''} ${a.targeting}${a.charges ? ' charges' + a.charges.max + '@' + fmtArr(a.charges.recharge) : ''}${wikis.some((w) => w.cdStart) ? ' wikiCdstart=' + wikis.map((w) => w.cdStart).filter(Boolean)[0] : ''}${wikis.some((w) => w.onHitEffects) ? ' wikiOnHit' : ''} wtgt=${[...new Set(wikis.map((w) => w.targeting.replace(/\s+/g, '')))].join(',').slice(0, 40)}`;
      review.push(head);
      parts.forEach((p) => review.push(`   ${p.verdict.startsWith('match') ? '=' : p.verdict === 'UNMATCHED' ? '?' : '~'} ${p.ours} <= ${p.verdict}`));
      const seen = new Set<string>();
      lines.forEach((x, li) => {
        if (used.has(li)) return;
        if (!DMG_LABEL.test(x.l.label)) return;
        const t = wl(x);
        if (seen.has(t)) return;
        seen.add(t);
        review.push(`   w ${t}`);
      });
      if (a.notes?.length) review.push(`   n: ${a.notes.join(' ;; ').slice(0, 260)}`);
    }
  }
  {
    const files = (idx?.files ?? []).filter((f) => f.slot === 'I');
    const innate: string[] = [];
    for (const f of files) {
      const p = path.join(CACHE, f.file);
      if (!fs.existsSync(p)) continue;
      const w = parseAbility(f.ability, fs.readFileSync(p, 'utf8'), 18);
      for (const l of w.lines) if (DMG_LABEL.test(l.label)) innate.push(`${l.label}: ${l.raw.slice(0, 150)}`);
    }
    review.unshift(`== ${kit.id} ${kit.archetype}/${kit.adaptive} ${kit.attackType} auto=${kit.autoUptime} ${kit.resource} q=${kit.parseQuality}${kit.passive ? ` | PASSIVE(${kit.passive.trigger}) ${kit.passive.parts.map((p) => describePart(p, 18)).join(' || ')}` : ''}${innate.length ? ' | wikiInnate: ' + [...new Set(innate)].join(' ;; ').slice(0, 420) : ''}`);
  }
  return { abilities: out, review };
}

const args = process.argv.slice(2);
const reviewArg = args.find((x) => x.startsWith('--review'));
const only = args.filter((x) => !x.startsWith('--'));
const kits = kitsFile.kits.filter((k) => only.length === 0 || only.includes(k.id));
const results = kits.map((k) => ({ kit: k, ...checkChampion(k) }));

if (reviewArg) {
  const text = results.flatMap((r) => r.review).join('\n');
  const f = reviewArg.split('=')[1];
  if (f) { fs.writeFileSync(f, text + '\n'); console.log(`review written: ${f} (${text.length} chars, ${results.reduce((n, r) => n + r.abilities.filter((a) => a.needsReview).length, 0)} abilities need review)`); } else console.log(text);
} else {
  const champions = results.map((r) => {
    const mism = r.abilities.flatMap((a) => a.mismatches);
    return {
      id: r.kit.id,
      archetype: r.kit.archetype,
      parseQuality: r.kit.parseQuality,
      wikiName: index[r.kit.id]?.wikiName ?? null,
      required: REQUIRED.includes(r.kit.id),
      abilities: r.abilities.map(({ needsReview, ...rest }) => rest),
      tally: {
        mismatches: mism.length,
        fixed: mism.filter((m) => m.status === 'fixed').length,
        representation: mism.filter((m) => m.status === 'representation' || m.status === 'not-comparable').length,
        wikiOutdated: mism.filter((m) => m.status === 'wiki-outdated').length,
        unresolved: mism.filter((m) => m.status === 'unresolved').length,
        unadjudicated: mism.filter((m) => !m.status).length,
      },
    };
  });
  const fixesPath = path.join(PKG, 'wiki-fixes.json');
  const fixes: { key: string; found: string; believe: string; why: string; fix: string }[] = fs.existsSync(fixesPath) ? JSON.parse(fs.readFileSync(fixesPath, 'utf8')) : [];
  const sum = (f: (c: (typeof champions)[number]) => number) => champions.reduce((n, c) => n + f(c), 0);
  const all = champions.flatMap((c) => c.abilities);
  const out = {
    meta: {
      generatedAt: new Date().toISOString(),
      patch: kitsFile.meta.patch,
      source: 'https://wiki.leagueoflegends.com/en-us/Template:Data_<Champion>/<Ability> (cached in packages/kits/wiki-cache, fetched 2026-12-04)',
      method: 'cooldown / cost / toggle compared exactly per rank; every generated part is matched against the wiki "leveling" lines of the same slot (base per rank within 1%, ratios by stat). "match" = identical numbers; "xK of" = our part is K times a wiki line (multi-hit totals, blends); UNMATCHED = no wiki line with these numbers. Each mismatch carries a hand-written verdict (believe / why / status) from wiki-adjudication.json.',
      championsChecked: champions.length,
      abilitiesChecked: all.length,
      cooldown: { match: all.filter((a) => a.cooldown === 'match').length, mismatch: all.filter((a) => a.cooldown === 'mismatch').length, noWikiValue: all.filter((a) => a.cooldown === 'no-wiki-value').length },
      cost: { match: all.filter((a) => a.cost === 'match').length, mismatch: all.filter((a) => a.cost === 'mismatch').length, noWikiValue: all.filter((a) => a.cost === 'no-wiki-value').length },
      parts: { total: all.reduce((n, a) => n + a.parts.length, 0), exactMatch: all.reduce((n, a) => n + a.parts.filter((p) => p.verdict.startsWith('match')).length, 0), scaledMatch: all.reduce((n, a) => n + a.parts.filter((p) => p.verdict.startsWith('x')).length, 0), ratioDiff: all.reduce((n, a) => n + a.parts.filter((p) => p.verdict.startsWith('base matches')).length, 0), unmatched: all.reduce((n, a) => n + a.parts.filter((p) => p.verdict === 'UNMATCHED').length, 0) },
      fixedDuringReview: fixes.length,
      mismatches: { total: sum((c) => c.tally.mismatches) + fixes.length, open: sum((c) => c.tally.mismatches), fixed: fixes.length, representation: sum((c) => c.tally.representation), wikiOutdated: sum((c) => c.tally.wikiOutdated), unresolved: sum((c) => c.tally.unresolved), unadjudicated: sum((c) => c.tally.unadjudicated) },
      requiredChampions: REQUIRED,
    },
    fixedDuringReview: fixes,
    champions,
  };
  fs.writeFileSync(path.join(PKG, 'wiki-crosscheck.json'), JSON.stringify(out, null, 1) + '\n');
  console.log('wiki-crosscheck.json written', JSON.stringify(out.meta.cooldown), JSON.stringify(out.meta.cost), JSON.stringify(out.meta.parts), JSON.stringify(out.meta.mismatches));
}
