#!/usr/bin/env node
// Builds data/research/sr-items.json from the raw snapshot in data/raw.
//
//   node scripts/recon/build-sr-items.mjs
//
// Sources (all read as inert data):
//   cdragon/items.cdtb.bin.json   game bin: prices, recipes, stat fields, named constants, calculations
//   cdragon/lol.stringtable.json  tooltip templates (@Placeholder@ form)
//   cdragon/map11.bin.json        per-game-mode item lists for Summoner's Rift
//   ddragon/item.json             Riot's official export (cost, sell, tags, rendered description)
//   cdragon/items.json            client export (rendered description, icon path)
//   meraki/items.json             Meraki (wiki-derived, stale)
//   wiki/ItemData.lua             League wiki item module (cross-check, unique flags, cooldowns)
import fs from 'node:fs';
import path from 'node:path';
import { RAW, RESEARCH, readJson, writeJson, binHash, r, stripMarkup, stripWiki, parseLuaTable } from './lib/util.mjs';
import { BIN_STAT_FIELDS, LABEL_KEYS, DDRAGON_STAT_KEYS, MERAKI_STAT_KEYS, WIKI_STAT_KEYS } from './lib/statmaps.mjs';
import { evalCalc, describe, toJson, valueIsConst, LEVELS, STAT_ENUM } from './lib/calc.mjs';

const bin = readJson(path.join(RAW, 'cdragon/items.cdtb.bin.json'));
const stringTable = readJson(path.join(RAW, 'cdragon/lol.stringtable.json'));
const strings = stringTable.entries;
const map11 = readJson(path.join(RAW, 'cdragon/map11.bin.json'));
const ddragon = readJson(path.join(RAW, 'ddragon/item.json'));
const dd = ddragon.data;
const cdItems = new Map(readJson(path.join(RAW, 'cdragon/items.json')).map((x) => [x.id, x]));
const meraki = readJson(path.join(RAW, 'meraki/items.json'));
const wikiByName = parseLuaTable(fs.readFileSync(path.join(RAW, 'wiki/ItemData.lua'), 'utf8'));
const cdMeta = readJson(path.join(RAW, 'cdragon/content-metadata.json'));

const str = (key) => (key ? strings[String(key).toLowerCase()] : undefined);
const idOf = (link) => Number(String(link).split('/')[1]);

// ---------------------------------------------------------------- wiki index
function wikiResolve(entry, pathKeys) {
  // The module uses "=>Other Item" to inherit a value from another item.
  let cur = entry;
  for (const k of pathKeys) cur = cur?.[k];
  for (let guard = 0; guard < 5 && typeof cur === 'string' && cur.startsWith('=>'); guard++) {
    let other = wikiByName[cur.slice(2).trim()];
    for (const k of pathKeys) other = other?.[k];
    cur = other;
  }
  return cur;
}
const wikiById = new Map();
for (const [name, e] of Object.entries(wikiByName)) if (e && typeof e === 'object' && typeof e.id === 'number') wikiById.set(e.id, { name, ...e });

// --------------------------------------------------------- SR mode item list
const modes = {};
for (const v of Object.values(map11)) if (v && v.__type === 'GameModeMapData') modes[v.mModeName] = v;
const classicLists = modes.CLASSIC.itemLists;
const classicIds = [];
for (const l of classicLists) for (const link of map11[l].mItems) if (!classicIds.includes(idOf(link))) classicIds.push(idOf(link));
const otherModeItems = {};
for (const [mode, md] of Object.entries(modes)) {
  if (mode === 'CLASSIC' || !md.itemLists) continue;
  for (const l of md.itemLists) for (const link of map11[l].mItems) if (!classicIds.includes(idOf(link))) (otherModeItems[idOf(link)] ??= new Set()).add(mode);
}

// ------------------------------------------------------------- bin indexing
const binItems = new Map();
for (const v of Object.values(bin)) if (v && v.__type === 'ItemData') binItems.set(v.itemID, v);
const groupMembers = new Map();
for (const [id, v] of binItems) for (const ref of v.mItemGroups || []) (groupMembers.get(ref) ?? groupMembers.set(ref, []).get(ref)).push(id);
const groupInfo = (ref) => {
  const g = bin[ref];
  const named = ref.startsWith('{') ? null : ref.split('/').pop();
  return { ref, name: named ?? (g?.mItemGroupID && !String(g.mItemGroupID).startsWith('{') ? g.mItemGroupID : null), maxOwnable: g?.mMaxGroupOwnable ?? null };
};
// Item active spells (SpellObject.mScriptName == ItemData.spellName).
const spellObjects = new Map();
for (const v of Object.values(bin)) if (v && v.__type === 'SpellObject' && v.mScriptName) spellObjects.set(v.mScriptName.toLowerCase(), v);
function activeSpellInfo(v) {
  const so = v.spellName ? spellObjects.get(v.spellName.toLowerCase()) : null;
  if (!so) return null;
  const sp = so.mSpell || {};
  const first = (a) => (Array.isArray(a) ? a[1] ?? a[0] : a);
  const out = { spellName: v.spellName };
  if (sp.castRange) out.castRange = r(first(sp.castRange));
  if (sp.castRadius) out.castRadius = r(first(sp.castRadius));
  if (sp.mMaxAmmo) out.maxAmmo = first(sp.mMaxAmmo);
  if (sp.mAmmoRechargeTime) out.ammoRechargeTime = r(first(sp.mAmmoRechargeTime));
  if (sp.mCastTime) out.castTime = r(sp.mCastTime);
  if (sp.mChannelDuration) out.channelDuration = r(first(sp.mChannelDuration));
  if (sp.cooldownTime && first(sp.cooldownTime) > 0) out.spellCooldown = r(first(sp.cooldownTime));
  return out;
}
// Item swaps declared through ItemModifier ({06d9d838} = from, {917537a9} = to).
const modifierSwaps = [];
for (const v of Object.values(bin)) if (v && v.__type === 'ItemModifier' && v['{06d9d838}'] && v['{917537a9}']) modifierSwaps.push({ from: idOf(v['{06d9d838}']), to: idOf(v['{917537a9}']), modifier: v.mItemModifierID });

// ------------------------------------------------------- tooltip rendering
function makeCtx(v) {
  const dvs = {};
  for (const dv of v.mDataValues || []) dvs[dv.mName] = dv.mValue ?? 0;
  const byHash = {};
  for (const name of Object.keys(dvs)) if (!name.startsWith('{')) byHash[binHash(name)] = name;
  const fieldLower = {};
  for (const [k, val] of Object.entries(v)) if (typeof val === 'number') fieldLower[k.toLowerCase()] = val;
  const calcs = { ...(v.mItemCalculations || {}) };
  // Placeholder names are matched case-insensitively by the game (hash of lower-case).
  const calcLower = {};
  for (const k of Object.keys(calcs)) calcLower[k.toLowerCase()] = calcs[k];
  const dvLower = {};
  for (const k of Object.keys(dvs)) dvLower[k.toLowerCase()] = k;
  const spell = activeSpellInfo(v);
  const used = new Set();
  const dataValue = (name) => {
    if (name in dvs) return used.add(name), dvs[name];
    if (byHash[name]) return used.add(byHash[name]), dvs[byHash[name]];
    const h = binHash(name);
    if (h in dvs) return used.add(h), dvs[h];
    if (dvLower[name.toLowerCase()]) return used.add(dvLower[name.toLowerCase()]), dvs[dvLower[name.toLowerCase()]];
    if (spell && /^AmmoRechargeTime$/i.test(name) && spell.ammoRechargeTime !== undefined) return spell.ammoRechargeTime;
    const eff = /^Effect(\d+)Amount$/i.exec(name);
    if (eff) return (v.mEffectAmount || [])[Number(eff[1]) - 1] ?? 0;
    const lname = name.toLowerCase();
    if (lname in fieldLower) return fieldLower[lname];
    if ('m' + lname in fieldLower) return fieldLower['m' + lname];
    // Stat placeholders (@FlatHPPoolMod@ ...) default to 0 when the field is absent.
    if (/mod$/i.test(name) || /^PhysicalLethality$/i.test(name)) return 0;
    return undefined;
  };
  const nameOfHash = (h) => byHash[h] ?? h;
  return { dvs, calcs, calcLower, dataValue, used, nameOfHash, stringCalcs: v.StringCalculations || {}, unresolved: [], spell };
}

const fmtNum = (x) => String(r(x, 2));

function expandIncludes(tpl, depth = 0) {
  if (depth > 6) return tpl;
  return tpl.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m, name) => {
    const rm = /^Item_Range_Mod_@ChampRange@(_Dynamic)?(?:_(B|C|D|Perc))?$/i.exec(name);
    if (rm) {
      if (rm[2] && rm[2].toLowerCase() === 'perc') return '@MeleeValue*100@% (melee) / @RangedValue*100@% (ranged)';
      const sfx = rm[2] ? rm[2].toUpperCase() : '';
      return `@MeleeItemCalcValue${sfx}@ (melee) / @RangedItemCalcValue${sfx}@ (ranged)`;
    }
    const s = str(name);
    if (s === undefined) return `{{${name}}}`;
    return expandIncludes(s, depth + 1);
  });
}

// Resolve one @placeholder@. Returns { text, value } where value is the
// structured numeric description that ends up in passives[].values.
function resolvePlaceholder(name, multStr, ctx, depth = 0) {
  const mult = multStr ? Number(multStr.slice(1)) : 1;
  if (ctx.stringCalcs[name] && depth < 4) {
    const sc = ctx.stringCalcs[name];
    const melee = renderTemplate(sc.MeleeResult ?? sc.DefaultResult ?? '', ctx, depth + 1);
    const ranged = renderTemplate(sc.RangedResult ?? sc.DefaultResult ?? '', ctx, depth + 1);
    const text = melee.text === ranged.text ? melee.text : `${melee.text} (melee) / ${ranged.text} (ranged)`;
    return { text, value: { key: name, kind: 'meleeRangedSplit', melee: melee.values, ranged: ranged.values } };
  }
  let calc = ctx.calcs[name] ?? ctx.calcs[binHash(name)] ?? ctx.calcLower[name.toLowerCase()];
  // A calc that only wraps a script-filled value is useless when a data value of the same name exists.
  if (calc) {
    const res = evalCalc(calc, { dataValue: ctx.dataValue, calcs: ctx.calcs });
    const scale = (v) => ({ base: v.base.map((x) => x * mult), ratios: Object.fromEntries(Object.entries(v.ratios).map(([k, c]) => [k, c.map((x) => x * mult)])), opaque: v.opaque });
    const melee = scale(res.melee);
    const ranged = res.ranged ? scale(res.ranged) : null;
    const dm = describe(melee, res.percent);
    const dr = ranged ? describe(ranged, res.percent) : null;
    const text = dr && dr !== dm ? `${dm} (melee) / ${dr} (ranged)` : dm;
    const value = { key: name, kind: 'calculation', ...toJson(melee, res.percent) };
    if (ranged && dr !== dm) value.ranged = toJson(ranged, res.percent);
    if (res.conditional) value.conditional = res.conditional;
    if (calc.DamageType !== undefined) value.damageTypeEnum = calc.DamageType;
    return { text, value };
  }
  const dv = ctx.dataValue(name);
  if (typeof dv === 'number') {
    const x = dv * mult;
    return { text: fmtNum(x), value: { key: name, kind: 'constant', value: r(x), ...(mult !== 1 ? { raw: r(dv, 6), displayMultiplier: mult } : {}) } };
  }
  if (/^(ItemActiveness|Value|f\d+|ExtendedKeybind|SourceName)$/i.test(name)) return { text: '', value: null };
  ctx.unresolved.push(name);
  return { text: `?${name}?`, value: { key: name, kind: 'unresolved' } };
}

function renderTemplate(tpl, ctx, depth = 0) {
  const values = [];
  const text = tpl.replace(/@([A-Za-z0-9_{}.:]+?)(\*-?[\d.]+)?@/g, (m, name, mult) => {
    const res = resolvePlaceholder(name, mult, ctx, depth);
    if (res.value) values.push(res.value);
    return res.text;
  });
  return { text, values };
}

// Split an effects section into individual named passives / actives.
function splitEffects(sectionTpl) {
  const re = /(^|(?:<br>\s*){2,}|<li>)(\s*(?:%i:[A-Za-z]+%\s*)?)<(passive|active)>(.*?)<\/\3>/gi;
  const marks = [];
  let m;
  while ((m = re.exec(sectionTpl))) marks.push({ index: m.index + m[1].length, headerStart: m.index + m[0].length, kind: m[3].toLowerCase(), name: m[4] });
  // An <active> tag that follows a sentence end inline also starts a new effect
  // (e.g. "... to gain gold. <active>Active</active> (3 charges)<br>Places ...").
  const inline = /([.!?]\s+)(?:%i:[A-Za-z]+%\s*)?<active>(.*?)<\/active>/gi;
  while ((m = inline.exec(sectionTpl))) {
    const idx = m.index + m[1].length;
    if (!marks.some((x) => Math.abs(x.index - idx) < 30)) marks.push({ index: idx, headerStart: m.index + m[0].length, kind: 'active', name: m[2] });
  }
  marks.sort((a, b) => a.index - b.index);
  const out = [];
  const lead = sectionTpl.slice(0, marks.length ? marks[0].index : sectionTpl.length);
  if (stripMarkup(lead).trim()) out.push({ kind: 'passive', name: null, header: '', body: lead });
  marks.forEach((mk, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index : sectionTpl.length;
    const rest = sectionTpl.slice(mk.headerStart, end);
    const br = rest.search(/<br>/i);
    let header = br < 0 ? rest : rest.slice(0, br);
    let body = br < 0 ? '' : rest.slice(br);
    // "{{Item_OnActivation}} (cd)<br><active>Real Name</active><br>text": take the real name.
    const real = /^\s*<br>\s*<active>(.*?)<\/active>/i.exec(body);
    if (/^active$/i.test(mk.name.trim()) && real) {
      mk.name = real[1];
      body = body.slice(real[0].length);
    }
    // If the "header" is long prose, it is really the body on the same line.
    if (stripMarkup(header).length > 60 && !/^\s*(%i:[A-Za-z]+%\s*)?\(/.test(header)) out.push({ kind: mk.kind, name: mk.name, header: '', body: rest });
    else out.push({ kind: mk.kind, name: mk.name, header, body });
  });
  return out;
}

function parseCooldown(headerText, bodyText) {
  const out = {};
  let m;
  if ((m = /\(\s*([\d.]+)\s*-\s*([\d.]+)\s*s\b/.exec(headerText))) Object.assign(out, { seconds: { level1: Number(m[1]), level18: Number(m[2]) }, scalesWithLevel: true, source: 'tooltip header' });
  else if ((m = /\(\s*([\d.]+)\s*s\b/.exec(headerText))) Object.assign(out, { seconds: Number(m[1]), source: 'tooltip header' });
  if ((m = /max (\d+) charges?/i.exec(headerText)) || (m = /\((\d+) charges?\)/i.exec(headerText))) out.maxCharges = Number(m[1]);
  if (out.seconds === undefined) {
    if ((m = /\(([\d.]+)\s*s(?:econd)?s? cooldown[^)]*\)/i.exec(bodyText)) || (m = /([\d.]+)[- ]second cooldown/i.exec(bodyText)) || (m = /([\d.]+)s cooldown/i.exec(bodyText)))
      Object.assign(out, { seconds: Number(m[1]), source: 'tooltip body' });
  }
  if ((m = /one charge every ([\d.]+)(?:-([\d.]+))?(?: \(lvl[^)]*\))? seconds, up to (?:a )?max(?:imum)? (\d+) charges/i.exec(bodyText))) {
    out.seconds = m[2] ? { level1: Number(m[1]), level18: Number(m[2]) } : Number(m[1]);
    if (m[2]) out.scalesWithLevel = true;
    out.maxCharges = Number(m[3]);
    out.source = 'tooltip body';
  }
  if (out.maxCharges !== undefined && out.seconds !== undefined) out.perCharge = true;
  return Object.keys(out).length ? out : null;
}

function parseTooltip(v) {
  const ctx = makeCtx(v);
  const key = v.mItemDataClient?.mShopTooltip;
  const raw = str(key);
  const res = { ctx, statRows: [], rules: [], effects: [], template: null, tooltipKey: key ?? null };
  if (!raw) return res;
  const main = /<mainText>([\s\S]*?)<\/mainText>/.exec(raw);
  const tpl = expandIncludes(main ? main[1] : raw);
  res.template = tpl;
  const sections = [...tpl.matchAll(/<section>([\s\S]*?)<\/section>/g)].map((x) => x[1]);
  for (const sec of sections.length ? sections : [tpl]) {
    if (!sec.trim()) continue;
    if (/<flavorText>/.test(sec)) continue;
    const hasEffectTag = /<(passive|active)>/i.test(sec);
    const rows = sec.split(/<br>/i);
    const isStats = !hasEffectTag && rows.some((x) => /^\s*<attention>.*<\/attention>\s*[A-Za-z ]+$/.test(x.trim())) && rows.every((x) => !x.trim() || /^\s*<attention>/.test(x.trim()));
    if (isStats) {
      for (const row of rows) {
        const m = /^\s*<attention>(.*?)<\/attention>\s*(.*)$/.exec(row.trim());
        if (!m) continue;
        const rendered = renderTemplate(m[1], ctx);
        const txt = stripMarkup(rendered.text);
        const label = stripMarkup(m[2]);
        const isPct = /%$/.test(txt);
        const value = Number(txt.replace(/%$/, ''));
        res.statRows.push({ label, isPercent: isPct, value, expr: (m[1].match(/@([^@]+)@/) || [])[1] ?? null });
      }
      continue;
    }
    if (/^\s*<rules>/.test(sec) && !hasEffectTag) {
      res.rules.push(stripMarkup(renderTemplate(sec, ctx).text));
      continue;
    }
    for (const eff of splitEffects(sec)) {
      const h = renderTemplate(eff.header, ctx);
      const b = renderTemplate(eff.body, ctx);
      const headerText = stripMarkup(h.text).replace(/\s*\(\)/g, '');
      const bodyText = stripMarkup(b.text).replace(/\s*\(\)/g, '');
      if (!eff.name && !bodyText) continue;
      if (!eff.name && bodyText.length < 40 && !b.values.length) {
        res.rules.push(bodyText);
        continue;
      }
      const placeholders = [...(eff.header + eff.body).matchAll(/@([A-Za-z0-9_{}.:]+?)(\*-?[\d.]+)?@/g)].map((x) => x[1]);
      res.effects.push({
        name: eff.name ? stripMarkup(eff.name).replace(/:$/, '') : null,
        kind: eff.kind,
        headerText,
        text: bodyText,
        values: [...h.values, ...b.values],
        placeholders,
        cooldown: parseCooldown(headerText, bodyText),
        template: stripMarkup((eff.header + ' ' + eff.body).replace(/<br>/gi, ' ')).slice(0, 2000),
      });
    }
  }
  return res;
}

// ------------------------------------------------------------ classification
const CLASS_RULE = [
  'Membership: an item is "on Summoner\'s Rift" iff its id is in one of the GameModeItemList objects referenced by Maps/Shipping/Map11/Modes/CLASSIC.itemLists in cdragon map11.bin.json (ddragon maps["11"] is NOT sufficient: it is also true for Swiftplay 32xxxx variants, Ultimate Spellbook jungle items and the "Ruby" mode 66xxxx items).',
  'Included: (a) shop items: bin mItemDataAvailability.mInStore = true and ddragon gold.purchasable = true; (b) transform items: not in store but reached by transforming a shop item (bin specialRecipe = source id, or an ItemModifier swap).',
  'Excluded with reason: structure/minion buffs, system items (Recall ...), distributed items (runes / champion kit), champion-kit upgrades bought with a non-gold currency, and removed items still present in the list but not in store.',
  'class = trinket if bin group Trinket; consumable if bin group Consumable; support-quest if bin groups SupportItems or (GoldItems + WardItems); boots if bin group Boots (bootsTier 1 = group BootsOfSpeed, 2 = epicness 4, 3 = epicness 7 "Feats of Strength" upgrades); champion-specific if mRequiredChampion; starter if epicness 1 (jungle pets carry group BaseJungleItems); basic if epicness is absent and the item has no recipe; epic if epicness 4; legendary if epicness 5. Transform results inherit epicness (Muramana, Seraph\'s Embrace, Fimbulwinter, Diadem of Songs = 5; Shattered Armguard has none and inherits "epic" from Seeker\'s Armguard).',
  'There is no "Ornn upgrade" class in this patch: Masterwork upgrades are ItemModifier entries in the bin (name suffix " (Masterwork)", border overlay), not separate item ids, and no SR item has requiredAlly set.',
];

function classify(v, groups, transformsFrom) {
  const g = new Set(groups.map((x) => x.name).filter(Boolean));
  const ep = v.epicness;
  if (g.has('Trinket')) return { class: 'trinket' };
  if (g.has('Consumable')) return { class: 'consumable' };
  if (g.has('SupportItems') || (g.has('GoldItems') && g.has('WardItems'))) return { class: 'support-quest' };
  if (g.has('Boots')) return { class: 'boots', bootsTier: g.has('BootsOfSpeed') ? 1 : ep === 7 ? 3 : 2 };
  if (v.mRequiredChampion) return { class: 'champion-specific' };
  if (ep === 1) return { class: 'starter', ...(g.has('BaseJungleItems') ? { starterKind: 'jungle' } : {}) };
  if (ep === 4) return { class: 'epic' };
  if (ep === 5) return { class: 'legendary' };
  if (ep === undefined && !(v.recipeItemLinks || []).length && transformsFrom == null) return { class: 'basic' };
  if (ep === undefined && transformsFrom != null) {
    const src = binItems.get(transformsFrom);
    return { class: src?.epicness === 5 ? 'legendary' : 'epic', classInheritedFrom: transformsFrom };
  }
  return { class: 'unclassified' };
}

// ------------------------------------------------------------------ build
const totalCache = new Map();
function binTotal(id, depth = 0) {
  if (totalCache.has(id)) return totalCache.get(id);
  const v = binItems.get(id);
  if (!v || depth > 8) return 0;
  let t = v.price ?? 0;
  for (const link of v.recipeItemLinks || []) t += binTotal(idOf(link), depth + 1);
  totalCache.set(id, t);
  return t;
}

const included = [];
const excluded = [];
const transformSource = new Map(); // id -> source id
for (const id of classicIds) {
  const v = binItems.get(id);
  if (v?.specialRecipe) transformSource.set(id, v.specialRecipe);
}
for (const sw of modifierSwaps) if (classicIds.includes(sw.to) && classicIds.includes(sw.from) && !binItems.get(sw.to)?.mItemDataAvailability?.mInStore === false) transformSource.set(sw.to, sw.from);
// Shattered Armguard: declared via ItemModifier on BuildsFromStopwatchGroup.
for (const sw of modifierSwaps) if (sw.from === 2420 && classicIds.includes(sw.to)) transformSource.set(sw.to, sw.from);

function exclusionReason(id, v, d) {
  const av = v.mItemDataAvailability || {};
  const wiki = wikiById.get(id);
  const inStore = !!av.mInStore;
  const purch = !!d?.gold?.purchasable;
  if (transformSource.has(id)) return null;
  if (inStore && purch) return null;
  const wtype = wiki?.type ? [].concat(wiki.type).join(',') : '';
  if (/Turret/.test(wtype) || (v.epicness === 3 && !(v.mCategories || []).length) || /^(15\d\d|771500)$/.test(String(id))) return 'structure buff (turret/inhibitor/nexus item), not purchasable';
  if (/Minion/.test(wtype)) return 'minion buff item, not purchasable';
  if (v.mRequiredChampion || d?.requiredChampion) return `champion kit item (${v.mRequiredChampion || d.requiredChampion}), not bought with gold`;
  if (/Distributed/.test(wtype)) return 'distributed item (granted by rune / champion / game system), not purchasable';
  if (id === 2001 || id === 2007) return 'system item (Recall), not purchasable';
  if (!wiki) return 'not in store in this patch (removed/disabled item still present in the mode list; absent from the wiki current-item module)';
  return 'not in store and not purchasable';
}

for (const id of classicIds) {
  const v = binItems.get(id);
  const d = dd[String(id)];
  if (!v) {
    excluded.push({ id, name: d?.name ?? null, reason: 'in mode list but missing from items bin' });
    continue;
  }
  const name = str(v.mDisplayName) ?? d?.name ?? String(id);
  const reason = exclusionReason(id, v, d);
  if (reason) {
    excluded.push({ id, name: stripMarkup(name), reason });
    continue;
  }
  included.push(id);
}
const includedSet = new Set(included);

const items = [];
const allDiscrepancies = [];
const statKeyUsage = {};
for (const id of included) {
  const v = binItems.get(id);
  const d = dd[String(id)] || {};
  const c = cdItems.get(id) || {};
  const mk = meraki[String(id)];
  const wk = wikiById.get(id);
  const name = stripMarkup(str(v.mDisplayName) ?? d.name ?? String(id));
  const groups = (v.mItemGroups || []).map(groupInfo).filter((g) => g.ref !== 'Items/ItemGroups/Default');
  const transformsFrom = transformSource.get(id) ?? null;
  const cls = classify(v, groups, transformsFrom);
  const disc = [];
  const note = (field, values, chosen, why) => disc.push({ field, values, chosen, note: why });

  // ---- cost
  const from = (v.recipeItemLinks || []).map(idOf);
  const combine = v.price ?? 0;
  const totalBin = transformsFrom != null && !from.length ? binTotal(transformsFrom) : binTotal(id);
  const totalDd = d.gold?.total;
  const total = totalDd ?? totalBin;
  const sellRatio = v.sellBackModifier ?? 0.7;
  // mCanBeSold is absent (= false) on unsellable items; ddragon still prints a sell value for them.
  const canBeSold = v.mCanBeSold === true;
  const sellComputed = canBeSold ? Math.floor(total * sellRatio + 1e-6) : 0;
  const sell = canBeSold ? d.gold?.sell ?? sellComputed : 0;
  const costSources = { bin: totalBin, ddragon: totalDd ?? null, cdragon: c.priceTotal ?? null, meraki: mk?.shop?.prices?.total ?? null, wiki: wk ? wikiResolve(wk, ['buy']) ?? null : null };
  const costVals = Object.entries(costSources).filter(([, x]) => typeof x === 'number');
  if (new Set(costVals.map(([, x]) => x)).size > 1) note('cost.total', costSources, total, 'ddragon/bin (current patch) preferred; Meraki is a stale wiki scrape');
  const sellSources = { ddragon: d.gold?.sell ?? null, binComputed: sellComputed, meraki: mk?.shop?.prices?.sell ?? null, wiki: wk ? wikiResolve(wk, ['sell']) ?? null : null };
  if (typeof sellSources.meraki === 'number' && sellSources.meraki !== sell) note('cost.sell', sellSources, sell, 'ddragon gold.sell preferred (matches bin total x sellBackModifier); Meraki sell values are computed with a flat 40% and are wrong for most items');
  else if (d.gold && sellComputed !== d.gold.sell) note('cost.sell', sellSources, sell, canBeSold ? 'ddragon gold.sell vs bin total x sellBackModifier' : 'item cannot be sold (bin mCanBeSold absent, wiki "No Sell") but ddragon reports a sell value');

  // ---- tooltip
  const tip = parseTooltip(v);

  // ---- stats
  const stats = {};
  const binStats = {};
  for (const [field, [key, mult]] of Object.entries(BIN_STAT_FIELDS)) if (typeof v[field] === 'number' && v[field] !== 0) binStats[key] = r(v[field] * mult, 3);
  const rowStats = {};
  for (const row of tip.statRows) {
    const lk = LABEL_KEYS[row.label];
    const key = lk ? lk[row.isPercent ? 1 : 0] : `unmapped:${row.label}`;
    rowStats[key] = row.value;
  }
  Object.assign(stats, binStats);
  for (const [k, val] of Object.entries(rowStats)) {
    if (!(k in stats)) stats[k] = val;
    else if (Math.abs(stats[k] - val) > 0.011) note(`stats.${k}`, { binField: stats[k], tooltipRow: val }, stats[k], 'bin stat field vs tooltip stat row');
  }
  const statsNotInStatBlock = Object.keys(binStats).filter((k) => !(k in rowStats));
  // ddragon rendered <stats> block
  const ddRows = {};
  const ddStatsBlock = /<stats>([\s\S]*?)<\/stats>/.exec(d.description || '');
  if (ddStatsBlock)
    for (const row of ddStatsBlock[1].split(/<br>/i)) {
      const m = /<attention>\s*([\d.]+)(%?)\s*<\/attention>\s*(.+)$/.exec(row.trim());
      if (!m) continue;
      const lk = LABEL_KEYS[stripMarkup(m[3])];
      ddRows[lk ? lk[m[2] ? 1 : 0] : `unmapped:${stripMarkup(m[3])}`] = Number(m[1]);
    }
  for (const k of new Set([...Object.keys(rowStats), ...Object.keys(ddRows)])) {
    if (rowStats[k] === undefined || ddRows[k] === undefined || Math.abs(rowStats[k] - ddRows[k]) > 0.011)
      if (d.description) note(`stats.${k}`, { resolvedTooltip: rowStats[k] ?? null, ddragonDescription: ddRows[k] ?? null }, rowStats[k] ?? null, 'ddragon rendered description stat row differs from bin-resolved tooltip');
  }
  if (!d.description && (tip.statRows.length || tip.effects.length)) note('description', { ddragon: '(empty string)', cdragon: c.description ? 'present' : '(empty string)' }, 'stringtable+bin', 'ddragon/cdragon ship an empty description for this item; tooltip rebuilt from the string table and bin constants');
  // ddragon stats object
  const ddObj = {};
  for (const [k, val] of Object.entries(d.stats || {})) {
    const mm = DDRAGON_STAT_KEYS[k];
    ddObj[mm ? mm[0] : `unmapped:${k}`] = r(val * (mm ? mm[1] : 1), 3);
  }
  const ddObjMissing = Object.keys(stats).filter((k) => !(k in ddObj));
  const ddObjWrong = Object.keys(ddObj).filter((k) => k in stats && Math.abs(ddObj[k] - stats[k]) > 0.011);
  // meraki / wiki stat comparison
  const mkStats = {};
  if (mk?.stats)
    for (const [k, o] of Object.entries(mk.stats))
      for (const [f, val] of Object.entries(o)) if (val && MERAKI_STAT_KEYS[k]?.[f]) mkStats[MERAKI_STAT_KEYS[k][f]] = val;
      else if (val) mkStats[`unmapped:${k}.${f}`] = val;
  const wkStats = {};
  if (wk?.stats) for (const k of Object.keys(wk.stats)) {
    const val = wikiResolve(wk, ['stats', k]);
    if (typeof val !== 'number') continue;
    const mapped = WIKI_STAT_KEYS[k] ?? `unmapped:${k}`;
    const [mk2, mul2] = mapped.split('*');
    wkStats[mk2] = r(val * (mul2 ? Number(mul2) : 1), 3);
  }
  const cmpStats = (label, other, why) => {
    for (const k of new Set([...Object.keys(rowStats), ...Object.keys(other)])) {
      if (k.startsWith('unmapped')) continue;
      const a = rowStats[k] ?? stats[k];
      const b = other[k];
      if (a === undefined || b === undefined || Math.abs(a - b) > 0.011) note(`stats.${k}`, { current: a ?? null, [label]: b ?? null }, a ?? null, why);
    }
  };
  if (mk) cmpStats('meraki', mkStats, 'Meraki item data is a wiki scrape from ~patch 16.3; current bin/ddragon value kept');
  if (wk) cmpStats('wiki', wkStats, 'wiki module vs bin');
  for (const k of Object.keys(stats)) (statKeyUsage[k] ??= []).push(id);

  // ---- passives
  const wikiEffects = [];
  if (wk?.effects)
    for (const ek of Object.keys(wk.effects)) {
      const e = wikiResolve(wk, ['effects', ek]);
      if (e == null) continue;
      const o = typeof e === 'string' ? { description: e } : e;
      wikiEffects.push({ slot: ek, name: o.name ?? null, unique: o.unique ?? null, cd: o.cd ?? null, description: o.description ?? null, kind: /^act/.test(ek) || ek === 'consume' ? 'active' : 'passive' });
    }
  const merakiEffects = [...(mk?.passives || []).map((p) => ({ ...p, kind: 'passive' })), ...(mk?.active || []).map((p) => ({ ...p, kind: 'active' }))];
  const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const usedWiki = new Set();
  const passives = tip.effects.map((e, idx) => {
    let w = wikiEffects.find((x, i) => !usedWiki.has(i) && x.name && e.name && norm(x.name) === norm(e.name));
    if (!w) {
      const sameKind = wikiEffects.filter((x, i) => !usedWiki.has(i) && x.kind === e.kind);
      const mineSameKind = tip.effects.filter((x) => x.kind === e.kind);
      if (sameKind.length === mineSameKind.length - tip.effects.slice(0, idx).filter((x) => x.kind === e.kind).length + 0 && sameKind.length) w = sameKind[0];
    }
    if (w) usedWiki.add(wikiEffects.indexOf(w));
    const mkE = merakiEffects.find((x) => x.name && e.name && norm(x.name) === norm(e.name));
    let cooldown = e.cooldown;
    const wikiCd = w?.cd != null ? stripWiki(String(w.cd)) : null;
    if (wikiCd && cooldown && typeof cooldown.seconds === 'number' && /^[\d.]+$/.test(wikiCd) && Number(wikiCd) !== cooldown.seconds)
      note(`passives[${e.name}].cooldown`, { tooltipBin: cooldown.seconds, wiki: Number(wikiCd) }, cooldown.seconds, 'bin-resolved tooltip cooldown vs wiki module');
    if (!cooldown && wikiCd) cooldown = { seconds: /^[\d.]+$/.test(wikiCd) ? Number(wikiCd) : wikiCd, source: 'wiki module (not shown in tooltip)' };
    if (mkE && mkE.cooldown != null && cooldown && typeof cooldown.seconds === 'number' && Number(mkE.cooldown) !== cooldown.seconds)
      note(`passives[${e.name}].cooldown`, { current: cooldown.seconds, meraki: mkE.cooldown }, cooldown.seconds, 'Meraki (stale) cooldown differs from current value');
    const text = [e.headerText, e.text].filter(Boolean).join('\n');
    return {
      name: e.name,
      unique: w?.unique === true ? true : w ? false : null,
      uniqueSource: w ? 'wiki module' : null,
      kind: e.kind,
      text: e.text || e.headerText,
      header: e.headerText || null,
      cooldown,
      values: e.values,
      wikiText: w?.description ? stripWiki(w.description) : null,
      wikiCooldown: wikiCd,
      _fullText: text,
    };
  });
  // wiki effects with no tooltip counterpart (hidden passives)
  const missingFromTooltip = wikiEffects.filter((x, i) => !usedWiki.has(i));
  if (missingFromTooltip.length)
    note('passives', { tooltipNames: tip.effects.map((e) => e.name), wikiOnly: missingFromTooltip.map((x) => x.name ?? x.slot) }, 'tooltip', 'wiki lists effects that have no separately named entry in the in-game tooltip (often merged or hidden mechanics)');
  if (mk) {
    const mine = new Set(tip.effects.map((e) => norm(e.name)));
    const theirs = merakiEffects.map((x) => x.name).filter(Boolean);
    const gone = theirs.filter((nm) => !mine.has(norm(nm)));
    if (gone.length) note('passives', { current: tip.effects.map((e) => e.name), merakiOnly: gone }, 'tooltip', 'Meraki (stale) lists passive names not present in the current tooltip');
  } else note('meraki', { meraki: 'missing' }, null, 'item absent from Meraki items.json (added after its last refresh, or never covered)');
  if (!wk) note('wiki', { wiki: 'missing' }, null, 'item id absent from wiki Module:ItemData/data');

  // ddragon rendered text vs resolved text (numbers only)
  const numsOf = (s) => (s.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  const mineText = passives.map((p) => p._fullText).join('\n');
  const ddText = stripMarkup((d.description || '').replace(/<stats>[\s\S]*?<\/stats>/, ''));
  if (d.description) {
    const a = numsOf(mineText);
    const b = numsOf(ddText);
    const missingInDd = a.filter((x) => !b.includes(x));
    const ddOnly = b.filter((x) => !a.includes(x));
    if (missingInDd.length || ddOnly.length || /\(0s\)|  (true|magic|physical) damage/.test(ddText))
      note('passives.text', { resolvedOnly: [...new Set(missingInDd)].slice(0, 12), ddragonOnly: [...new Set(ddOnly)].slice(0, 12) }, 'stringtable+bin', 'ddragon/cdragon rendered descriptions drop calculated values (blank or 0) and print raw internal constants; numbers re-derived from bin');
  }
  if (tip.ctx.unresolved.length) note('passives.unresolved', { placeholders: [...new Set(tip.ctx.unresolved)] }, null, 'tooltip placeholders that could not be resolved from bin data (script-computed at runtime)');

  // ---- hidden constants (named data values never shown in the tooltip)
  const hidden = {};
  for (const [k, val] of Object.entries(tip.ctx.dvs)) if (!tip.ctx.used.has(k)) hidden[k] = r(val, 6);

  // ---- into
  const into = [];
  for (const other of included) if ((binItems.get(other).recipeItemLinks || []).map(idOf).includes(id)) into.push(other);
  const transformsInto = [...transformSource.entries()].filter(([, src]) => src === id).map(([t]) => t).filter((t) => includedSet.has(t));
  const ddInto = (d.into || []).map(Number).filter((x) => includedSet.has(x)).sort((a, b) => a - b);
  const intoSorted = [...new Set(into)].sort((a, b) => a - b);
  const ddIntoCmp = ddInto.filter((x) => !transformsInto.includes(x));
  if (JSON.stringify(ddIntoCmp) !== JSON.stringify(intoSorted)) note('buildsInto', { bin: intoSorted, ddragon: ddIntoCmp }, intoSorted, 'bin recipe inversion (SR shop items only) vs ddragon into');
  const ddFrom = (d.from || []).map(Number).sort((a, b) => a - b);
  if (JSON.stringify(ddFrom) !== JSON.stringify([...from].sort((a, b) => a - b)) && !(transformsFrom != null && ddFrom.length === 0)) note('buildsFrom', { bin: from, ddragon: ddFrom }, from, 'bin recipeItemLinks vs ddragon from');

  const av = v.mItemDataAvailability || {};
  const requires = {};
  if (v.mRequiredChampion) requires.champion = v.mRequiredChampion;
  if (v.mRequiredSpellName) requires.summonerSpell = v.mRequiredSpellName;
  if (v.mRequiredBuffCurrencyName) requires.buff = v.mRequiredBuffCurrencyName;
  if (v.mRequiredLevel) requires.level = v.mRequiredLevel;
  if (v.mRequiredPurchaseIdentities) requires.purchaseIdentities = v.mRequiredPurchaseIdentities;
  const purchasable = !!av.mInStore && !!d.gold?.purchasable && transformsFrom == null;
  const availability = transformsFrom != null ? 'transform' : v.mRequiredChampion ? 'shop-champion-specific' : v.mRequiredBuffCurrencyName ? 'shop-gated' : 'shop';

  items.push({
    id,
    name,
    class: cls.class,
    ...(cls.bootsTier ? { bootsTier: cls.bootsTier } : {}),
    ...(cls.starterKind ? { starterKind: cls.starterKind } : {}),
    ...(cls.classInheritedFrom ? { classInheritedFrom: cls.classInheritedFrom } : {}),
    epicness: v.epicness ?? null,
    purchasable,
    availability,
    ...(Object.keys(requires).length ? { requires } : {}),
    cost: { total, combine, sell, sellRatio: r(sellRatio, 3), canBeSold },
    buildsFrom: from,
    buildsInto: intoSorted,
    ...(transformsFrom != null ? { transformsFrom } : {}),
    ...(transformsInto.length ? { transformsInto } : {}),
    stats,
    ...(statsNotInStatBlock.length ? { statsNotInStatBlock } : {}),
    tags: d.tags ?? v.mCategories ?? [],
    binCategories: v.mCategories ?? [],
    limits: groups
      .filter((g) => g.maxOwnable != null && g.maxOwnable >= 0)
      .map((g) => {
        const members = (groupMembers.get(g.ref) || []).filter((x) => includedSet.has(x));
        return members.length <= 1 ? { group: 'self', maxOwnable: g.maxOwnable } : { group: g.name ?? g.ref, maxOwnable: g.maxOwnable, sharedWith: members.filter((x) => x !== id) };
      }),
    maxStack: v.maxStack ?? d.stacks ?? 1,
    consumed: !!v.consumed || !!d.consumed,
    hasActive: !!v.clickable || passives.some((p) => p.kind === 'active'),
    rules: tip.rules,
    passives: passives.map(({ _fullText, ...p }) => p),
    ...(tip.ctx.spell ? { activeSpell: tip.ctx.spell } : {}),
    ...(Object.keys(hidden).length ? { hiddenDataValues: hidden } : {}),
    ...(v.DataValuesModeOverride ? { modeOverrides: Object.keys(v.DataValuesModeOverride) } : {}),
    icon: { ddragon: d.image?.full ?? null, cdragonAssetPath: c.iconPath ?? null },
    plaintext: d.plaintext || null,
    lastMajorChangePatch: v.LastMajorChangeMajorPatchVersion ? `${v.LastMajorChangeMajorPatchVersion}.${v.LastMajorChangeMinorPatchVersion ?? 0}` : null,
    sources: {
      ddragonStatsObject: { keysPresent: Object.keys(ddObj), missingForCurrentStats: ddObjMissing, wrong: ddObjWrong },
      inMeraki: !!mk,
      inWiki: !!wk,
      wikiType: wk?.type ?? null,
    },
    discrepancies: disc,
  });
  for (const x of disc) allDiscrepancies.push({ id, name, ...x });
}

items.sort((a, b) => a.id - b.id);

// ------------------------------------------------- non-SR items (summary)
const nonSr = { total: 0, byReason: {}, examples: {} };
const bump = (reason, id, name) => {
  nonSr.total++;
  nonSr.byReason[reason] = (nonSr.byReason[reason] || 0) + 1;
  (nonSr.examples[reason] ??= []).length < 6 && nonSr.examples[reason].push({ id, name });
};
for (const [id, v] of binItems) {
  if (classicIds.includes(id)) continue;
  const d = dd[String(id)];
  const name = stripMarkup(str(v.mDisplayName) ?? d?.name ?? String(id));
  const g = (v.mItemGroups || []).join(' ');
  const om = otherModeItems[id];
  let reason;
  if (om) reason = `other Summoner's Rift-map game mode only (${[...om].sort().join('/')})`;
  else if (d?.maps?.['30']) reason = 'Arena (map 30)';
  else if (/Strawberry/.test(g) || (id >= 9000 && id < 10000 && !d?.maps?.['12'])) reason = 'Swarm / PvE (Strawberry) item';
  else if (d?.maps?.['12'] && !d?.maps?.['11']) reason = 'Howling Abyss / ARAM-only (map 12, not in SR CLASSIC list)';
  else if (d?.maps?.['453'] && !d?.maps?.['11']) reason = 'map 453 only';
  else if (d?.maps?.['11']) reason = "ddragon maps[11]=true but absent from SR CLASSIC item lists";
  else reason = 'no SR map flag (other modes, TFT-era, legacy or disabled)';
  bump(reason, id, name);
}

// ------------------------------------------------------------------ output
const countBy = (arr, f) => arr.reduce((acc, x) => ((acc[f(x)] = (acc[f(x)] || 0) + 1), acc), {});
const out = {
  meta: {
    generatedBy: 'scripts/recon/build-sr-items.mjs',
    generatedAt: new Date().toISOString(),
    patch: { ddragon: ddragon.version, cdragon: cdMeta.version, meraki: 'items.json last-modified 2026-02-11, icon paths pin 16.3', wiki: 'Module:ItemData/data fetched live' },
    levelsModelled: LEVELS,
    counts: {
      binItemsTotal: binItems.size,
      ddragonItemsTotal: Object.keys(dd).length,
      srClassicModeListIds: classicIds.length,
      included: items.length,
      includedPurchasable: items.filter((x) => x.purchasable).length,
      includedTransformOnly: items.filter((x) => !x.purchasable).length,
      excludedFromClassicList: excluded.length,
      nonSrItems: nonSr.total,
      byClass: countBy(items, (x) => x.class),
      byAvailability: countBy(items, (x) => x.availability),
      passives: items.reduce((n, x) => n + x.passives.length, 0),
      itemsWithPassives: items.filter((x) => x.passives.length).length,
    },
    classRule: CLASS_RULE,
    statKeys: {
      note: 'Percent-valued keys end in "Percent" and are stored in percentage points (35 = 35%). Regen flats are per second as stored in the bin.',
      keys: Object.fromEntries(Object.entries(statKeyUsage).sort().map(([k, ids]) => [k, ids.length])),
    },
    statEnumUsedInFormulas: STAT_ENUM,
    valueFormat: 'passives[].values[] entries: kind "constant" = number shown in tooltip (value already multiplied for display, raw = bin value); kind "calculation" = flat part + ratios[] ("per" is "<stat>:<total|base|bonus>"), level-scaled parts expand to {level1, level18, byLevel[18]}; "ranged" holds the ranged-champion variant when it differs from melee.',
  },
  items,
  excludedFromClassicList: excluded.sort((a, b) => a.id - b.id),
  nonSrItems: nonSr,
};
writeJson(path.join(RESEARCH, 'sr-items.json'), out);
writeJson(path.join(RESEARCH, 'sr-items-discrepancies.json'), {
  meta: { generatedBy: 'scripts/recon/build-sr-items.mjs', generatedAt: out.meta.generatedAt, count: allDiscrepancies.length, byField: countBy(allDiscrepancies, (x) => x.field.replace(/\[.*?\]/, '[]').replace(/^stats\..*/, 'stats.*')) },
  discrepancies: allDiscrepancies,
});
console.log(JSON.stringify(out.meta.counts, null, 1));
console.log('excluded reasons', countBy(excluded, (x) => x.reason));
console.log('non-SR', nonSr.byReason);
console.log('discrepancies', allDiscrepancies.length);
