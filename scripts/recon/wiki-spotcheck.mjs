#!/usr/bin/env node
// Spot-checks data/research/sr-items.json against rendered League wiki item
// pages saved under data/raw/wiki/pages/<itemId>.html (cost, sell, stats).
//
//   node scripts/recon/wiki-spotcheck.mjs
import fs from 'node:fs';
import path from 'node:path';
import { RAW, RESEARCH, readJson, writeJson } from './lib/util.mjs';

const sr = readJson(path.join(RESEARCH, 'sr-items.json'));
const byId = new Map(sr.items.map((x) => [x.id, x]));
const dir = path.join(RAW, 'wiki/pages');

const LABELS = {
  'ability power': ['abilityPower'],
  'attack damage': ['attackDamage'],
  health: ['health'],
  mana: ['mana'],
  armor: ['armor'],
  'magic resistance': ['magicResist'],
  'attack speed': ['attackSpeedPercent'],
  'ability haste': ['abilityHaste'],
  'movement speed': ['moveSpeedFlat', 'moveSpeedPercent'],
  'critical strike chance': ['critChancePercent'],
  'critical strike damage': ['critDamagePercent'],
  lethality: ['lethality'],
  'life steal': ['lifeStealPercent'],
  omnivamp: ['omnivampPercent'],
  'heal and shield power': ['healShieldPowerPercent'],
  'magic penetration': ['magicPenFlat', 'magicPenPercent'],
  'armor penetration': ['armorPenFlat', 'armorPenPercent'],
  tenacity: ['tenacityPercent'],
  'base health regeneration': ['baseHealthRegenPercent'],
  'base mana regeneration': ['baseManaRegenPercent'],
  'gold per 10 seconds': ['goldPer10'],
  'slow resist': ['slowResistPercent'],
};

function flatten(html) {
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, '')
    .replace(/<[^>]+>/g, '|')
    .replace(/&#160;|&nbsp;/g, ' ')
    .replace(/&#8211;/g, '-')
    .replace(/&amp;/g, '&')
    .replace(/(\|\s*)+/g, '|')
    .replace(/\s+/g, ' ');
}

const results = [];
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort((a, b) => parseInt(a) - parseInt(b))) {
  const id = Number(file.replace('.html', ''));
  const item = byId.get(id);
  if (!item) continue;
  const text = flatten(fs.readFileSync(path.join(dir, file), 'utf8'));
  // infobox: "...|Edit|Stats|...|Cost|3500|Sell|2450|ID|3089|Availability|SR 5v5|..."
  const idPos = text.search(new RegExp(`\\|ID\\|${id}\\|`));
  const res = { id, name: item.name, class: item.class, wikiPageHasMatchingId: idPos >= 0, checks: [] };
  if (idPos < 0) {
    res.error = 'infobox with matching ID not found';
    results.push(res);
    continue;
  }
  const start = text.lastIndexOf('|Edit|', idPos);
  // Decimals render as "2.|5|%": re-join them (sell is handled separately below).
  const rawBox = text.slice(start, idPos + 400);
  const box = rawBox.replace(/(\+\d+)\.\|(\d+)\|/g, '$1.$2');
  const cost = /\|Cost\|([\d,]+)\|/.exec(box);
  const sell = /\|Sell\|([^|]+)\|/.exec(box);
  const avail = /\|Availability\|([^<]*?)\|(?:Menu|Keywords|Nicknames|<|$)/.exec(box);
  const wikiCost = cost ? Number(cost[1].replace(/,/g, '')) : null;
  // Fractional sell values render as "2333.|1" (the wiki does not floor); the game floors.
  const sellFrac = /\|Sell\|([\d,]+)\.\|(\d+)\|/.exec(box);
  const wikiSell = sellFrac ? Math.floor(Number(sellFrac[1].replace(/,/g, ''))) : sell ? (/^[\d,]+$/.test(sell[1].trim()) ? Number(sell[1].replace(/,/g, '')) : sell[1].trim()) : null;
  const push = (field, ours, theirs, ok) => res.checks.push({ field, ours, wiki: theirs, match: ok });
  push('cost.total', item.cost.total, wikiCost, wikiCost === item.cost.total || (wikiCost === null && item.cost.total === 0));
  const sellOk = typeof wikiSell === 'number' ? wikiSell === item.cost.sell : wikiSell === null ? item.cost.sell === 0 : /no|not|cannot/i.test(String(wikiSell)) && (item.cost.sell === 0 || !item.cost.canBeSold);
  push('cost.sell', item.cost.sell, wikiSell, sellOk);
  // stats section: between "|Stats|" and the next section header
  const sPos = box.indexOf('|Stats|');
  const wikiStats = {};
  if (sPos >= 0) {
    const tail = box.slice(sPos + 7);
    const end = tail.search(/\|(Passive|Active|Consume|Aura|Limitations|Requirements|Recipe|Builds into|Cost|Sell)\|/);
    const seg = (end >= 0 ? tail.slice(0, end) : tail) + '|';
    const gp = /\+\|?\s*([\d.]+)\s*\|per 10 seconds/i.exec(seg);
    if (gp) wikiStats.goldPer10 = Number(gp[1]);
    const re = /\+\s*([\d.]+)(%?)\s*\|(?:\(\+[\d.]+%?\)\|\s*\|?)?([a-z][a-z0-9 ]+?)\s*\|/gi;
    let m;
    while ((m = re.exec(seg))) {
      const label = m[3].trim().toLowerCase();
      const keys = LABELS[label];
      if (!keys) {
        wikiStats[`unmapped:${label}`] ??= Number(m[1]);
        continue;
      }
      const key = keys.length === 2 ? keys[m[2] ? 1 : 0] : keys[0];
      if (!(key in wikiStats)) wikiStats[key] = Number(m[1]);
    }
  }
  res.wikiStats = wikiStats;
  const ourStats = Object.fromEntries(Object.entries(item.stats).filter(([k]) => !(item.statsNotInStatBlock || []).includes(k)));
  for (const k of new Set([...Object.keys(ourStats), ...Object.keys(wikiStats)])) {
    const a = ourStats[k];
    const b = wikiStats[k];
    push(`stats.${k}`, a ?? null, b ?? null, typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 0.011);
  }
  res.availabilityOnWiki = avail ? avail[1].split('|').map((x) => x.trim()).filter(Boolean) : null;
  res.allMatch = res.checks.every((c) => c.match);
  results.push(res);
}

const out = {
  meta: {
    generatedBy: 'scripts/recon/wiki-spotcheck.mjs',
    generatedAt: new Date().toISOString(),
    source: 'https://wiki.leagueoflegends.com/en-us/<Item_Name> rendered pages saved in data/raw/wiki/pages',
    itemsChecked: results.length,
    itemsAllMatch: results.filter((r) => r.allMatch).length,
    checks: results.reduce((n, r) => n + r.checks.length, 0),
    checksMatching: results.reduce((n, r) => n + r.checks.filter((c) => c.match).length, 0),
    byClass: results.reduce((acc, r) => ((acc[r.class] = (acc[r.class] || 0) + 1), acc), {}),
  },
  results,
};
writeJson(path.join(RESEARCH, 'wiki-spotcheck.json'), out);
console.log(JSON.stringify(out.meta, null, 1));
for (const r of results) {
  const bad = r.checks.filter((c) => !c.match);
  console.log(`${r.allMatch ? 'OK  ' : 'DIFF'} ${r.id} ${r.name} [${r.class}] cost ${r.checks[0]?.ours}/${r.checks[0]?.wiki} sell ${r.checks[1]?.ours}/${r.checks[1]?.wiki} stats ${JSON.stringify(r.wikiStats)}${bad.length ? ' MISMATCH ' + JSON.stringify(bad) : ''}`);
}
