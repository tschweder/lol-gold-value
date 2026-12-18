#!/usr/bin/env node
// Inventory of every distinct stat key that appears on Summoner's Rift items,
// and how reliably each data source exposes it.
//
//   node scripts/recon/build-stat-keys.mjs   (run after build-sr-items.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { RAW, RESEARCH, readJson, writeJson, r, stripMarkup, parseLuaTable } from './lib/util.mjs';
import { BIN_STAT_FIELDS, LABEL_KEYS, DDRAGON_STAT_KEYS, MERAKI_STAT_KEYS, WIKI_STAT_KEYS } from './lib/statmaps.mjs';

const sr = readJson(path.join(RESEARCH, 'sr-items.json'));
const dd = readJson(path.join(RAW, 'ddragon/item.json')).data;
const cd = new Map(readJson(path.join(RAW, 'cdragon/items.json')).map((x) => [x.id, x]));
const meraki = readJson(path.join(RAW, 'meraki/items.json'));
const wikiByName = parseLuaTable(fs.readFileSync(path.join(RAW, 'wiki/ItemData.lua'), 'utf8'));
const wikiById = new Map();
for (const [name, e] of Object.entries(wikiByName)) if (e && typeof e.id === 'number') wikiById.set(e.id, e);
const wikiVal = (e, k) => {
  let v = e?.stats?.[k];
  for (let i = 0; i < 5 && typeof v === 'string' && v.startsWith('=>'); i++) v = wikiByName[v.slice(2).trim()]?.stats?.[k];
  return v;
};

const invert = (map) => {
  const out = {};
  for (const [k, v] of Object.entries(map)) (out[Array.isArray(v) ? v[0] : v] ??= []).push(k);
  return out;
};
const binFieldOf = invert(BIN_STAT_FIELDS);
const ddKeyOf = invert(DDRAGON_STAT_KEYS);
const labelOf = {};
for (const [label, [flat, pct]] of Object.entries(LABEL_KEYS)) {
  (labelOf[flat] ??= new Set()).add(label);
  (labelOf[pct] ??= new Set()).add(label + (flat !== pct ? ' (%)' : ''));
}

function descRows(description) {
  const out = {};
  const block = /<stats>([\s\S]*?)<\/stats>/.exec(description || '');
  if (!block) return out;
  for (const row of block[1].split(/<br>/i)) {
    const m = /<attention>\s*([\d.]+)(%?)\s*<\/attention>\s*(.+)$/.exec(row.trim());
    if (!m) continue;
    const lk = LABEL_KEYS[stripMarkup(m[3])];
    if (lk) out[lk[m[2] ? 1 : 0]] = Number(m[1]);
  }
  return out;
}
const close = (a, b) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 0.011;

const keys = {};
const allWikiStatKeys = new Set();
const allMerakiStatKeys = new Set();
for (const e of wikiById.values()) for (const k of Object.keys(e.stats || {})) allWikiStatKeys.add(k);
for (const m of Object.values(meraki)) for (const k of Object.keys(m.stats || {})) allMerakiStatKeys.add(k);

for (const item of sr.items) {
  const d = dd[String(item.id)] || {};
  const ddObj = {};
  for (const [k, v] of Object.entries(d.stats || {})) if (DDRAGON_STAT_KEYS[k]) ddObj[DDRAGON_STAT_KEYS[k][0]] = r(v * DDRAGON_STAT_KEYS[k][1], 3);
  const ddDesc = descRows(d.description);
  const cdDesc = descRows(cd.get(item.id)?.description);
  const mk = meraki[String(item.id)];
  const mkStats = {};
  if (mk?.stats) for (const [k, o] of Object.entries(mk.stats)) for (const [f, v] of Object.entries(o)) if (v && MERAKI_STAT_KEYS[k]?.[f]) mkStats[MERAKI_STAT_KEYS[k][f]] = v;
  const wk = wikiById.get(item.id);
  const wkStats = {};
  if (wk?.stats)
    for (const k of Object.keys(wk.stats)) {
      const v = wikiVal(wk, k);
      const mapped = WIKI_STAT_KEYS[k];
      if (typeof v !== 'number' || !mapped) continue;
      const [key, mul] = mapped.split('*');
      wkStats[key] = r(v * (mul ? Number(mul) : 1), 3);
    }
  for (const [key, value] of Object.entries(item.stats)) {
    const k = (keys[key] ??= { key, itemCount: 0, exampleItems: [], inStatBlock: 0, onlyInPassiveText: 0, sources: { bin: 0, ddragonStatsObject: 0, ddragonDescription: 0, cdragonDescription: 0, meraki: 0, merakiItemsCovered: 0, wiki: 0, wikiItemsCovered: 0 } });
    k.itemCount++;
    if (k.exampleItems.length < 4) k.exampleItems.push(`${item.name} (${value})`);
    if ((item.statsNotInStatBlock || []).includes(key)) k.onlyInPassiveText++;
    else k.inStatBlock++;
    k.sources.bin++;
    if (close(ddObj[key], value)) k.sources.ddragonStatsObject++;
    if (close(ddDesc[key], value)) k.sources.ddragonDescription++;
    if (close(cdDesc[key], value)) k.sources.cdragonDescription++;
    if (mk) k.sources.merakiItemsCovered++;
    if (close(mkStats[key], value)) k.sources.meraki++;
    if (wk) k.sources.wikiItemsCovered++;
    if (close(wkStats[key], value)) k.sources.wiki++;
  }
}
const statBlockKeys = Object.values(keys)
  .sort((a, b) => b.itemCount - a.itemCount)
  .map((k) => ({
    ...k,
    binField: binFieldOf[k.key] ?? (k.key === 'goldPer10' ? ['mEffectAmount[0] / mDataValues.GP10 (shown via tooltip row "Gold Per 10 Seconds")'] : null),
    tooltipLabel: labelOf[k.key] ? [...labelOf[k.key]] : null,
    ddragonStatsObjectKey: ddKeyOf[k.key] ?? null,
    merakiKey: Object.entries(MERAKI_STAT_KEYS).flatMap(([mk, o]) => Object.entries(o).filter(([, v]) => v === k.key).map(([f]) => `${mk}.${f}`)),
    wikiKey: Object.entries(WIKI_STAT_KEYS).filter(([, v]) => v.split('*')[0] === k.key).map(([w]) => w),
    reliability: {
      bin: 'authoritative',
      ddragonStatsObject: `${k.sources.ddragonStatsObject}/${k.itemCount}`,
      ddragonDescription: `${k.sources.ddragonDescription}/${k.itemCount}`,
      cdragonDescription: `${k.sources.cdragonDescription}/${k.itemCount}`,
      meraki: `${k.sources.meraki}/${k.itemCount} (item present in Meraki for ${k.sources.merakiItemsCovered})`,
      wiki: `${k.sources.wiki}/${k.itemCount} (item present in wiki for ${k.sources.wikiItemsCovered})`,
    },
  }));

// Stats that only exist inside passive / active text ("pseudo stats").
const PSEUDO = [
  ['ultimateHaste', /ultimate ability haste/i, 'Ultimate Ability Haste'],
  ['ultimateCooldownRefundPercent', /ultimate ability's total cooldown/i, 'Ultimate cooldown refund'],
  ['summonerSpellHaste', /summoner spell haste/i, 'Summoner Spell Haste'],
  ['basicAbilityHaste', /basic ability haste/i, 'Basic Ability Haste'],
  ['basicAbilityCooldownModifier', /basic ability cooldowns/i, 'Basic ability cooldown refund / faster progress'],
  ['abilityHaste (conditional/derived)', /(?<!ultimate |basic |spell )ability haste/i, 'Ability Haste granted by a passive'],
  ['slowResistPercent', /effectiveness of slows/i, 'Slow resist'],
  ['tenacityPercent', /tenacity/i, 'Tenacity'],
  ['omnivampPercent', /omnivamp/i, 'Omnivamp'],
  ['physicalVampPercent', /physical vamp/i, 'Physical Vamp'],
  ['adaptiveForce', /adaptive force/i, 'Adaptive Force'],
  ['attackRange', /attack range/i, 'Attack range'],
  ['critChancePercent', /critical strike chance/i, 'Critical Strike Chance'],
  ['critDamageModifier', /critical strike damage|critically strike/i, 'Critical strike damage modifiers'],
  ['armorPenPercent', /armor penetration/i, '% Armor Penetration'],
  ['magicPenPercent', /magic penetration/i, '% Magic Penetration'],
  ['armorShredPercent', /reduces the target's armor/i, 'Armor reduction on target'],
  ['magicResistShred', /reduc(es|ing) their magic resist/i, 'Magic resist reduction on target'],
  ['lethality', /\blethality\b(?! *:)/i, 'Lethality (granted or used as a ratio source)'],
  ['healShieldPowerPercent', /heal and shield power/i, 'Heal and Shield Power'],
  ['healShieldReceivedPercent', /heals and shields on you|increased healing, shielding/i, 'Healing/shielding received'],
  ['moveSpeed', /move(ment)? speed/i, 'Move Speed (flat or %)'],
  ['attackSpeedPercent', /attack speed/i, 'Attack Speed'],
  ['abilityPower', /ability power/i, 'Ability Power'],
  ['attackDamage', /attack damage/i, 'Attack Damage'],
  ['health', /max(imum)? health for|bonus health equal|as max health|grants? \d+ health/i, 'Health'],
  ['mana', /max mana/i, 'Max Mana'],
  ['manaRegen', /mana regen/i, 'Mana Regen'],
  ['armor', /\barmor\b(?! penetration)/i, 'Armor'],
  ['magicResist', /magic resist/i, 'Magic Resist'],
  ['damageAmpPercent', /% (bonus|increased) damage|increased damage|% more magic damage|vulnerable/i, 'Damage amplification'],
  ['damageReduction', /reduces? incoming|less damage/i, 'Damage reduction'],
  ['grievousWoundsPercent', /wounds/i, 'Grievous Wounds'],
  ['goldGeneration', /\bgold\b/i, 'Gold'],
  ['sizePercent', /size/i, 'Size'],
];
const pseudo = PSEUDO.map(([key, re, label]) => {
  const hits = [];
  for (const item of sr.items)
    for (const p of item.passives) {
      const text = `${p.header ?? ''} ${p.text ?? ''}`;
      if (re.test(text)) hits.push({ itemId: item.id, item: item.name, passive: p.name, constants: (p.values || []).filter((v) => v.kind !== 'unresolved').map((v) => v.key) });
    }
  return { key, label, passiveCount: hits.length, itemCount: new Set(hits.map((h) => h.itemId)).size, occurrences: hits };
}).filter((x) => x.passiveCount);

// Does any structured source expose the unusual keys?
const unusual = {
  ultimateHaste: { bin: 'named data value (e.g. "UltimateHaste") referenced by the tooltip template', ddragon: 'description text only', cdragon: 'description text only', meraki: 'passive text only (no stats key)', wiki: 'effect description text only' },
  summonerSpellHaste: { bin: 'named data value', ddragon: 'description text only', cdragon: 'description text only', meraki: 'text only', wiki: 'text only' },
  basicAbilityHaste: { bin: 'named data value', ddragon: 'description text only', cdragon: 'description text only', meraki: 'text only', wiki: 'text only' },
  slowResistPercent: { bin: 'stat field mPercentSlowResistMod (+ tooltip data value)', ddragon: 'description text only', cdragon: 'description text only', meraki: 'text only', wiki: 'text only' },
};

const out = {
  meta: {
    generatedBy: 'scripts/recon/build-stat-keys.mjs',
    generatedAt: new Date().toISOString(),
    note: 'statBlockKeys: stats an item grants unconditionally (bin stat fields + tooltip stat rows). reliability = number of SR items for which the source reports the same value as the bin / number of SR items that have the stat. pseudoStats: stat-like quantities that only exist inside passive/active text; their numbers come from bin named data values.',
    srItems: sr.items.length,
    distinctStatBlockKeys: statBlockKeys.length,
    distinctPseudoStats: pseudo.length,
    wikiStatKeysSeenAnywhere: [...allWikiStatKeys].sort(),
    merakiStatKeysSeenAnywhere: [...allMerakiStatKeys].sort(),
    ddragonStatsObjectKeysSeenOnSrItems: [...new Set(sr.items.flatMap((i) => Object.keys(dd[String(i.id)]?.stats || {})))].sort(),
  },
  statBlockKeys,
  pseudoStats: pseudo,
  unusualKeysBySource: unusual,
};
writeJson(path.join(RESEARCH, 'stat-keys.json'), out);
console.log('stat block keys:', statBlockKeys.length, ' pseudo stats:', pseudo.length);
for (const k of statBlockKeys) console.log(k.key.padEnd(34), String(k.itemCount).padStart(3), 'block', String(k.inStatBlock).padStart(3), '| ddObj', k.reliability.ddragonStatsObject.padEnd(8), 'ddDesc', k.reliability.ddragonDescription.padEnd(8), 'cdDesc', k.reliability.cdragonDescription.padEnd(8), 'meraki', String(k.sources.meraki + '/' + k.itemCount).padEnd(8), 'wiki', k.sources.wiki + '/' + k.itemCount);
for (const p of pseudo) console.log('pseudo', p.key.padEnd(36), p.passiveCount, p.itemCount);
console.log(out.meta.wikiStatKeysSeenAnywhere.join(','));
console.log(out.meta.ddragonStatsObjectKeysSeenOnSrItems.join(','));
