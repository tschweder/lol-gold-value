#!/usr/bin/env node
// Assesses how each source represents champion abilities and base stats, and
// how machine-parseable that is. Writes data/research/champion-assessment.json
//
//   node scripts/recon/build-champion-assessment.mjs
import fs from 'node:fs';
import path from 'node:path';
import { RAW, RESEARCH, readJson, writeJson, r, parseLuaTable, binHash } from './lib/util.mjs';
import { evalCalc, describe, toJson, STAT_ENUM, STAT_FORMULA, LEVELS } from './lib/calc.mjs';

const ddFull = readJson(path.join(RAW, 'ddragon/championFull.json'));
const dd = ddFull.data;
const meraki = readJson(path.join(RAW, 'meraki/champions.json'));
const cdSummary = readJson(path.join(RAW, 'cdragon/champion-summary.json'));
const wiki = parseLuaTable(fs.readFileSync(path.join(RAW, 'wiki/ChampionData.lua'), 'utf8'));
const wikiByApi = {};
for (const [name, e] of Object.entries(wiki)) if (e && e.apiname) wikiByApi[e.apiname] = { name, ...e };

const SLOTS = ['Q', 'W', 'E', 'R'];
const countBy = (arr, f) => arr.reduce((acc, x) => ((acc[f(x)] = (acc[f(x)] || 0) + 1), acc), {});
const eq = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 0.011);
const mv = (o) => (o && typeof o === 'object' ? o.baseValue ?? 0 : o ?? 0);

// ---------------------------------------------------------------- bin side
function loadBin(alias) {
  const p = path.join(RAW, 'cdragon/characters', alias.toLowerCase() + '.bin.json');
  if (!fs.existsSync(p)) return null;
  return readJson(p);
}
function findRoot(bin) {
  for (const [k, v] of Object.entries(bin)) if (v && v.__type === 'CharacterRecord' && /CharacterRecords\/Root$/i.test(k)) return v;
  return null;
}
function findSpell(bin, champ, spellName) {
  const want = `Characters/${champ}/Spells/${spellName}`.toLowerCase();
  for (const [k, v] of Object.entries(bin)) if (k.toLowerCase() === want && v.__type === 'SpellObject') return v;
  const last = spellName.split('/').pop().toLowerCase();
  for (const v of Object.values(bin)) if (v && v.__type === 'SpellObject' && (v.mScriptName || '').toLowerCase() === last) return v;
  return null;
}

const unknownStats = {};
const partTypeIssues = {};
function evalSpell(spellObj, maxRank) {
  const sp = spellObj.mSpell || {};
  const dvs = {};
  for (const dv of sp.DataValues || []) dvs[(dv.name ?? dv.mName ?? '').toLowerCase()] = dv.values || dv.mValues || [];
  const byHash = {};
  for (const name of Object.keys(dvs)) byHash[binHash(name)] = name;
  const calcs = sp.mSpellCalculations || {};
  const out = {};
  let clean = true;
  const issues = new Set();
  for (const [cname, calc] of Object.entries(calcs)) {
    const perRank = [];
    for (let rank = 1; rank <= maxRank; rank++) {
      const ctx = {
        calcs,
        dataValue: (name) => {
          const key = String(name).toLowerCase();
          const arr = dvs[key] ?? dvs[byHash[key]] ?? undefined;
          if (arr === undefined) return undefined;
          return arr[rank] ?? arr[arr.length - 1] ?? 0;
        },
        effect: (idx) => {
          const ea = (sp.mEffectAmount || [])[idx - 1];
          return ea?.value ? ea.value[rank] ?? 0 : 0;
        },
      };
      perRank.push(evalCalc(calc, ctx));
    }
    const first = perRank[0];
    const opaque = perRank.flatMap((x) => [...x.melee.opaque, ...(x.ranged?.opaque ?? [])]);
    const statKeys = perRank.flatMap((x) => Object.keys(x.melee.ratios));
    const unknown = statKeys.filter((k) => /^stat#/.test(k));
    for (const u of unknown) unknownStats[u] = (unknownStats[u] || 0) + 1;
    for (const o of new Set(opaque.map((x) => x.replace(/:.*$/, '').replace(/ [A-Za-z0-9_]+\.[A-Za-z0-9_]+$/, '').slice(0, 70)))) partTypeIssues[o] = (partTypeIssues[o] || 0) + 1;
    if (opaque.length) issues.add('unmodelled part: ' + [...new Set(opaque.map((o) => o.slice(0, 50)))].slice(0, 2).join(' | '));
    if (unknown.length) issues.add('unknown stat id: ' + [...new Set(unknown)].join(','));
    if (opaque.length || unknown.length) clean = false;
    out[cname] = {
      perRank: perRank.map((x) => describe(x.melee, x.percent)),
      structured: perRank.map((x) => toJson(x.melee, x.percent)),
      ...(first.ranged ? { rangedPerRank: perRank.map((x) => (x.ranged ? describe(x.ranged, x.percent) : null)) } : {}),
      tooltipOnly: !!calc.tooltipOnly,
    };
  }
  return { calcs: out, clean, issues: [...issues], dataValues: Object.fromEntries(Object.entries(dvs).map(([k, v]) => [k, v.slice(1, maxRank + 1).map((x) => r(x, 4))])) };
}

// --------------------------------------------------------------- per champ
const champs = [];
const enumVotes = {}; // "stat:formula" -> { unit: count }
const merakiUnits = {};
const UNIT_PATTERNS = [
  ['flat', /^$/],
  ['AP', /^% AP$/i],
  ['AD', /^% AD$/i],
  ['bonus AD', /^% bonus AD$/i],
  ['base AD', /^% base AD$/i],
  ['max health', /% (of )?(the )?(target'?s? )?(maximum|max) health/i],
  ['bonus health', /% (of )?(his |her |their |your )?bonus health/i],
  ['missing health', /missing health/i],
  ['current health', /current health/i],
  ['armor', /% (bonus |total )?armor/i],
  ['magic resist', /% (bonus |total )?(magic resistance|MR)/i],
  ['mana', /% (of )?(bonus |maximum |max |missing )?mana/i],
  ['attack speed', /attack speed/i],
  ['lethality', /lethality/i],
  ['per 100 AP/AD', /per 100/i],
  ['plain %', /^%$/],
  ['crit', /crit/i],
  ['movement speed', /movement speed|MS\b/i],
];
const classifyUnit = (u) => (UNIT_PATTERNS.find(([, re]) => re.test(u.trim())) || ['other free text'])[0];

for (const [key, c] of Object.entries(dd).sort()) {
  const rec = { key, id: Number(c.key), name: c.name, ddragon: {}, cdragon: {}, bin: {}, meraki: {}, wiki: {} };
  // ---- ddragon
  rec.ddragon.partype = c.partype;
  rec.ddragon.stats = c.stats;
  rec.ddragon.spells = c.spells.map((s, i) => {
    const ph = [...s.tooltip.matchAll(/\{\{\s*([^}]+?)\s*\}\}/g)].map((x) => x[1]);
    const resolvable = ph.filter((p) => /^[eaf]\d+$/.test(p) || /^(cost|abilityresourcename|spellmodifierdescriptionappend)$/.test(p));
    return {
      slot: SLOTS[i],
      id: s.id,
      name: s.name,
      maxrank: s.maxrank,
      cooldown: s.cooldown,
      cost: s.cost,
      costType: s.costType.trim(),
      range: s.range,
      maxammo: s.maxammo,
      hasNonZeroEffect: (s.effect || []).some((e) => e && e.some((x) => x !== 0)),
      varsCount: (s.vars || []).length,
      toggleMarker: /<toggle>|\bToggle:/i.test(s.tooltip) || /^toggle/i.test(s.description),
      tooltipPlaceholders: ph.length,
      tooltipPlaceholdersNamed: ph.length - resolvable.length,
    };
  });
  // ---- cdragon client json
  const cdPath = path.join(RAW, 'cdragon/champions', `${rec.id}.json`);
  if (fs.existsSync(cdPath)) {
    const cj = readJson(cdPath);
    rec.cdragon.attackType = cj.tacticalInfo?.attackType ?? null;
    rec.cdragon.spells = SLOTS.map((slot, i) => {
      const s = (cj.spells || []).find((x) => x.spellKey === slot.toLowerCase());
      if (!s) return null;
      const mr = c.spells[i].maxrank;
      return {
        slot,
        cooldown: (s.cooldownCoefficients || []).slice(0, mr),
        cost: (s.costCoefficients || []).slice(0, mr),
        coefficients: s.coefficients,
        effectNonZero: Object.values(s.effectAmounts || {}).some((a) => a.some((x) => x !== 0)),
        ammo: s.ammo,
        placeholders: (s.dynamicDescription.match(/@[^@]+@/g) || []).length,
      };
    });
  }
  // ---- bin
  const bin = loadBin(key);
  const root = bin ? findRoot(bin) : null;
  if (root) {
    const par = root.primaryAbilityResource || {};
    rec.bin.resource = { arType: par.arType ?? null, base: r(mv(par['{726ee5cd}'])), perLevel: r(mv(par['{6216bf7b}'])), regenPerSecond: r(mv(par['{c4ab3550}'])), regenPerSecondPerLevel: r(mv(par['{3a509002}'])) };
    rec.bin.stats = {
      hp: r(mv(root.baseHPModifiable)),
      hpPerLevel: r(mv(root.hpPerLevelModifiable)),
      hpRegenPerSecond: r(mv(root.baseStaticHPRegenModifiable)),
      hpRegenPerSecondPerLevel: r(mv(root.hpRegenPerLevelModifiable)),
      attackDamage: r(mv(root.baseDamageModifiable)),
      attackDamagePerLevel: r(mv(root.damagePerLevelModifiable)),
      armor: r(mv(root.baseArmorModifiable)),
      armorPerLevel: r(mv(root.armorPerLevelModifiable)),
      magicResist: r(mv(root.baseMR)),
      magicResistPerLevel: r(mv(root.mrPerLevel)),
      moveSpeed: r(mv(root.baseMoveSpeedModifiable)),
      attackRange: r(mv(root.attackRangeModifiable)),
      attackSpeed: r(mv(root.attackSpeedModifiable)),
      attackSpeedRatio: r(mv(root.attackSpeedRatioModifiable)),
      attackSpeedPerLevelPercent: r(mv(root.attackSpeedPerLevelModifiable)),
      critDamageMultiplier: root.critDamageMultiplier ?? null,
    };
    rec.bin.purchaseIdentities = root.purchaseIdentities ?? null;
    rec.bin.spells = SLOTS.map((slot, i) => {
      const sn = (root.spellNames || [])[i];
      const so = sn ? findSpell(bin, key, sn) : null;
      if (!so) return { slot, found: false, spellName: sn ?? null };
      const sp = so.mSpell || {};
      const mr = c.spells[i].maxrank;
      const ev = evalSpell(so, mr);
      // Newer bins carry { Cooldown: { values } } / { manaValues: { values } }; the legacy
      // cooldownTime / mana arrays are still present but can be STALE (e.g. Kayle R).
      const cdLegacy = (sp.cooldownTime || []).slice(1, mr + 1).map((x) => r(x, 3));
      // When a spell has neither field the engine default applies: 10s at every rank
      // (verified: Lux Q, Annie E, Morgana Q are 10s on the live wiki and in ddragon).
      const cdRaw = sp.Cooldown?.values || sp.cooldownTime;
      const cooldownDefaulted = !cdRaw;
      const cd = cdRaw ? cdRaw.slice(1, mr + 1).map((x) => r(x, 3)) : Array(mr).fill(10);
      // A missing mana field means cost 0 (engine default).
      const manaSrc = sp.manaValues?.values || sp.mana || Array(mr + 1).fill(0);
      const manaA = manaSrc.slice(0, mr).map((x) => r(x, 3));
      const manaB = manaSrc.slice(1, mr + 1).map((x) => r(x, 3));
      return {
        slot,
        found: true,
        spellName: sn,
        cooldown: cd,
        cooldownLegacyField: cdLegacy,
        cooldownDefaulted,
        costIndex0: manaA,
        costIndex1: manaB,
        tags: sp.mSpellTags || [],
        toggle: !!sp.bIsToggleSpell,
        maxAmmo: sp.mMaxAmmo ? sp.mMaxAmmo[1] ?? sp.mMaxAmmo[0] : null,
        ammoRechargeTime: sp.mAmmoRechargeTime ? sp.mAmmoRechargeTime.slice(1, mr + 1).map((x) => r(x, 3)) : null,
        ammoNotAffectedByCDR: !!sp.mAmmoNotAffectedByCDR,
        cooldownNotAffectedByCDR: !!sp.mCooldownNotAffectedByCDR,
        channelDuration: sp.mChannelDuration ? sp.mChannelDuration.slice(1, mr + 1) : null,
        castTime: sp.mCastTime ?? null,
        castRange: sp.castRange ? sp.castRange.slice(1, mr + 1) : null,
        dataValueCount: (sp.DataValues || []).length,
        calcCount: Object.keys(ev.calcs).length,
        calcs: ev.calcs,
        dataValues: ev.dataValues,
        clean: ev.clean,
        issues: ev.issues,
      };
    });
  }
  // ---- meraki
  const mk = meraki[key];
  if (mk) {
    rec.meraki.resource = mk.resource;
    rec.meraki.attackType = mk.attackType;
    rec.meraki.stats = Object.fromEntries(Object.entries(mk.stats).map(([k, v]) => [k, { flat: v.flat, perLevel: v.perLevel }]));
    rec.meraki.patchLastChanged = mk.patchLastChanged;
    rec.meraki.spells = SLOTS.map((slot) => {
      const forms = mk.abilities?.[slot] || [];
      const a = forms[0];
      if (!a) return null;
      const mods = [];
      for (const f of forms) for (const e of f.effects || []) for (const l of e.leveling || []) for (const m of l.modifiers || []) mods.push({ attribute: l.attribute, values: m.values, unit: m.units?.[0] ?? '' });
      for (const m of mods) {
        const cls = classifyUnit(m.unit);
        (merakiUnits[cls] ??= { count: 0, examples: new Set() }).count++;
        if (merakiUnits[cls].examples.size < 8) merakiUnits[cls].examples.add(m.unit);
      }
      return {
        slot,
        name: a.name,
        forms: forms.length,
        cooldown: a.cooldown?.modifiers?.[0]?.values ?? null,
        cooldownAffectedByCdr: a.cooldown?.affectedByCdr ?? null,
        cost: a.cost?.modifiers?.[0]?.values ?? null,
        costUnit: a.cost?.modifiers?.[0]?.units?.[0] ?? null,
        resource: a.resource,
        rechargeRate: a.rechargeRate ?? null,
        damageType: a.damageType,
        targeting: a.targeting,
        modifiers: mods,
        unrecognisedUnits: mods.filter((m) => classifyUnit(m.unit) === 'other free text').map((m) => m.unit),
      };
    });
  }
  // ---- wiki module
  const wk = wikiByApi[key];
  if (wk) rec.wiki = { resource: wk.resource, rangetype: wk.rangetype, stats: wk.stats, changes: wk.changes };

  // ---- enum calibration: match bin ratio coefficients to Meraki units
  if (rec.bin.spells && rec.meraki.spells)
    rec.bin.spells.forEach((bs, i) => {
      const ms = rec.meraki.spells[i];
      if (!bs?.found || !ms) return;
      for (const cal of Object.values(bs.calcs))
        for (const st of cal.structured)
          for (const ra of st.ratios || []) {
            const coef = typeof ra.coefficient === 'number' ? ra.coefficient : null;
            if (coef === null || coef === 0) continue;
            for (const m of ms.modifiers) {
              if (!/[a-z]/i.test(m.unit)) continue;
              if (m.values.some((v) => Math.abs(v - coef * 100) < 0.011)) {
                const cls = m.unit.trim();
                ((enumVotes[ra.per] ??= {})[cls] ??= 0), enumVotes[ra.per][cls]++;
              }
            }
          }
    });
  champs.push(rec);
}

// ------------------------------------------------------------- aggregates
const allSpells = (src) => champs.flatMap((c) => (c[src].spells || []).filter(Boolean).map((s) => ({ c, s })));
const ddSpells = allSpells('ddragon');
const binSpells = allSpells('bin');
const mkSpells = allSpells('meraki');
const cdSpells = allSpells('cdragon');
const pct = (n, d) => `${n}/${d} (${d ? ((100 * n) / d).toFixed(1) : '0'}%)`;

// bin vs ddragon agreement
let cdAgree = 0,
  cdLegacyAgree = 0,
  cdTotal = 0,
  costA = 0,
  costB = 0,
  costTotal = 0;
const cdMismatch = [];
const costMismatch = [];
for (const c of champs)
  (c.bin.spells || []).forEach((bs, i) => {
    if (!bs?.found) return;
    const ds = c.ddragon.spells[i];
    cdTotal++;
    if (eq(bs.cooldownLegacyField, ds.cooldown)) cdLegacyAgree++;
    if (eq(bs.cooldown, ds.cooldown)) cdAgree++;
    else if (cdMismatch.length < 15) cdMismatch.push({ champion: c.key, slot: bs.slot, bin: bs.cooldown, ddragon: ds.cooldown });
    costTotal++;
    if (!eq(bs.costIndex0, ds.cost) && costMismatch.length < 400) costMismatch.push({ champion: c.key, slot: bs.slot, partype: c.ddragon.partype, bin: bs.costIndex0, ddragon: ds.cost, costType: ds.costType });
    if (eq(bs.costIndex0, ds.cost)) costA++;
    if (eq(bs.costIndex1, ds.cost)) costB++;
  });
// meraki vs ddragon (staleness)
let mkCdAgree = 0,
  mkCdTotal = 0,
  mkCdNull = 0;
const mkStale = [];
for (const c of champs)
  (c.meraki.spells || []).forEach((ms, i) => {
    if (!ms) return;
    mkCdTotal++;
    if (!ms.cooldown) return void mkCdNull++;
    if (eq(ms.cooldown, c.ddragon.spells[i].cooldown)) mkCdAgree++;
    else if (mkStale.length < 400) mkStale.push({ champion: c.key, slot: ms.slot, meraki: ms.cooldown, ddragon: c.ddragon.spells[i].cooldown });
  });
let cdjAgree = 0,
  cdjTotal = 0;
for (const c of champs)
  (c.cdragon.spells || []).forEach((cs, i) => {
    if (!cs) return;
    cdjTotal++;
    if (eq(cs.cooldown, c.ddragon.spells[i].cooldown)) cdjAgree++;
  });

// base stat agreement (bin as reference)
const statCmp = { ddragon: {}, meraki: {}, wiki: {} };
const bump = (src, stat, ok) => {
  const o = (statCmp[src][stat] ??= { match: 0, mismatch: 0 });
  ok ? o.match++ : o.mismatch++;
};
const near = (a, b, tol = 0.011) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= tol;
for (const c of champs) {
  const b = c.bin.stats;
  if (!b) continue;
  const d = c.ddragon.stats;
  bump('ddragon', 'hp', near(b.hp, d.hp));
  bump('ddragon', 'hpPerLevel', near(b.hpPerLevel, d.hpperlevel));
  bump('ddragon', 'attackDamage', near(b.attackDamage, d.attackdamage));
  bump('ddragon', 'attackDamagePerLevel', near(b.attackDamagePerLevel, d.attackdamageperlevel));
  bump('ddragon', 'armor', near(b.armor, d.armor));
  bump('ddragon', 'armorPerLevel', near(b.armorPerLevel, d.armorperlevel));
  bump('ddragon', 'magicResist', near(b.magicResist, d.spellblock));
  bump('ddragon', 'magicResistPerLevel', near(b.magicResistPerLevel, d.spellblockperlevel));
  bump('ddragon', 'moveSpeed', near(b.moveSpeed, d.movespeed));
  bump('ddragon', 'attackRange', near(b.attackRange, d.attackrange));
  bump('ddragon', 'attackSpeed', near(b.attackSpeed, d.attackspeed, 0.0011));
  bump('ddragon', 'attackSpeedPerLevel', near(b.attackSpeedPerLevelPercent, d.attackspeedperlevel));
  bump('ddragon', 'hpRegen(per5)', near(b.hpRegenPerSecond * 5, d.hpregen, 0.02));
  bump('ddragon', 'resourceBase', near(c.bin.resource.base, d.mp));
  bump('ddragon', 'resourcePerLevel', near(c.bin.resource.perLevel, d.mpperlevel));
  const w = c.wiki.stats;
  if (w) {
    bump('wiki', 'hp', near(b.hp, w.hp_base));
    bump('wiki', 'hpPerLevel', near(b.hpPerLevel, w.hp_lvl));
    bump('wiki', 'attackDamage', near(b.attackDamage, w.dam_base));
    bump('wiki', 'attackDamagePerLevel', near(b.attackDamagePerLevel, w.dam_lvl));
    bump('wiki', 'armor', near(b.armor, w.arm_base));
    bump('wiki', 'armorPerLevel', near(b.armorPerLevel, w.arm_lvl));
    bump('wiki', 'magicResist', near(b.magicResist, w.mr_base));
    bump('wiki', 'moveSpeed', near(b.moveSpeed, w.ms));
    bump('wiki', 'attackRange', near(b.attackRange, w.range));
    bump('wiki', 'attackSpeed', near(b.attackSpeed, w.as_base, 0.0011));
    bump('wiki', 'attackSpeedPerLevel', near(b.attackSpeedPerLevelPercent, w.as_lvl));
    bump('wiki', 'resourceBase', near(c.bin.resource.base, w.mp_base));
  }
  const m = c.meraki.stats;
  if (m) {
    bump('meraki', 'hp', near(b.hp, m.health.flat));
    bump('meraki', 'hpPerLevel', near(b.hpPerLevel, m.health.perLevel));
    bump('meraki', 'attackDamage', near(b.attackDamage, m.attackDamage.flat));
    bump('meraki', 'attackDamagePerLevel', near(b.attackDamagePerLevel, m.attackDamage.perLevel));
    bump('meraki', 'armor', near(b.armor, m.armor.flat));
    bump('meraki', 'armorPerLevel', near(b.armorPerLevel, m.armor.perLevel));
    bump('meraki', 'magicResist', near(b.magicResist, m.magicResistance.flat));
    bump('meraki', 'moveSpeed', near(b.moveSpeed, m.movespeed.flat));
    bump('meraki', 'attackRange', near(b.attackRange, m.attackRange.flat));
    bump('meraki', 'attackSpeed', near(b.attackSpeed, m.attackSpeed.flat, 0.0011));
    bump('meraki', 'resourceBase', near(c.bin.resource.base, m.mana.flat));
  }
}

// resource types
const arTypeToPartype = {};
for (const c of champs) if (c.bin.resource) ((arTypeToPartype[String(c.bin.resource.arType)] ??= {})[c.ddragon.partype || '(empty)'] ??= 0), arTypeToPartype[String(c.bin.resource.arType)][c.ddragon.partype || '(empty)']++;
const resource = {
  ddragonPartype: countBy(champs, (c) => c.ddragon.partype || '(empty string)'),
  ddragonEmptyPartype: champs.filter((c) => !c.ddragon.partype).map((c) => c.key),
  wikiResource: countBy(champs.filter((c) => c.wiki.resource !== undefined), (c) => c.wiki.resource),
  merakiResource: countBy(champs.filter((c) => c.meraki.resource), (c) => c.meraki.resource),
  binArType: countBy(champs.filter((c) => c.bin.resource), (c) => String(c.bin.resource.arType)),
  binArTypeToDdragonPartype: arTypeToPartype,
  usesManaForCosts: champs.filter((c) => c.ddragon.partype === 'Mana').length,
  noManaChampions: champs.filter((c) => c.ddragon.partype !== 'Mana').map((c) => `${c.key} (${c.ddragon.partype || 'empty'})`),
};

// melee / ranged flag
const melee = {
  cdragonAttackType: countBy(champs, (c) => c.cdragon.attackType ?? 'missing'),
  merakiAttackType: countBy(champs.filter((c) => c.meraki.attackType), (c) => c.meraki.attackType),
  wikiRangetype: countBy(champs.filter((c) => c.wiki.rangetype), (c) => c.wiki.rangetype),
  binPurchaseIdentities: countBy(champs.filter((c) => c.bin.stats), (c) => JSON.stringify(c.bin.purchaseIdentities)),
  rangeAtMost: { le200: champs.filter((c) => c.bin.stats?.attackRange <= 200).length, le325: champs.filter((c) => c.bin.stats?.attackRange <= 325).length },
  disagreements: champs
    .filter((c) => c.cdragon.attackType && c.wiki.rangetype && c.cdragon.attackType.toLowerCase() !== c.wiki.rangetype.toLowerCase())
    .map((c) => ({ champion: c.key, cdragon: c.cdragon.attackType, wiki: c.wiki.rangetype, meraki: c.meraki.attackType ?? null, attackRange: c.bin.stats?.attackRange })),
};

// cross-validation: do bin ratio coefficients show up in Meraki's (older) data for the same slot?
let ratioTotal = 0,
  ratioConfirmed = 0;
for (const c of champs)
  (c.bin.spells || []).forEach((bs, i) => {
    const ms = c.meraki.spells?.[i];
    if (!bs?.found || !ms) return;
    const seen = new Set();
    for (const cal of Object.values(bs.calcs)) {
      if (cal.tooltipOnly) continue;
      const st = cal.structured[0];
      for (const ra of st.ratios || []) {
        if (!/^(abilityPower|attackDamage|maxHealth|armor|magicResist)/.test(ra.per)) continue;
        const coef = typeof ra.coefficient === 'number' ? ra.coefficient : ra.coefficient.level1;
        const k = ra.per + coef;
        if (!coef || seen.has(k)) continue;
        seen.add(k);
        ratioTotal++;
        if (ms.modifiers.some((m) => /[a-z]/i.test(m.unit) && m.values.some((v) => Math.abs(v - coef * 100) < 0.011))) ratioConfirmed++;
      }
    }
  });

// bin parse quality
const binFound = binSpells.filter((x) => x.s.found);
const binClean = binFound.filter((x) => x.s.clean);
const binWithCalcs = binFound.filter((x) => x.s.calcCount > 0);
const champsAllClean = champs.filter((c) => c.bin.spells && c.bin.spells.every((s) => s.found && s.clean));
const issueCounts = {};
for (const { s } of binFound) for (const i of s.issues) issueCounts[i.replace(/:.*/, '')] = (issueCounts[i.replace(/:.*/, '')] || 0) + 1;

const mkAllMods = mkSpells.flatMap((x) => x.s.modifiers);
const mkRecognised = mkAllMods.filter((m) => classifyUnit(m.unit) !== 'other free text');

function side(key) {
  const c = champs.find((x) => x.key === key);
  const i = 3;
  const b = c.bin.spells[i];
  return {
    champion: key,
    resourceType: c.ddragon.partype,
    attackRange: c.bin.stats.attackRange,
    ability: c.ddragon.spells[i].name,
    bin_cdragon_game_data: {
      spell: b.spellName,
      cooldownPerRank: b.cooldown,
      costPerRank: b.costIndex0,
      toggle: b.toggle,
      tags: b.tags,
      channel: b.tags.includes('Trait_ChannelSpell'),
      castTime: b.castTime,
      castRange: b.castRange,
      dataValues: b.dataValues,
      calculations: Object.fromEntries(Object.entries(b.calcs).map(([k, v]) => [k, v.perRank])),
      parsesCleanly: b.clean,
    },
    ddragon: { cooldown: c.ddragon.spells[i].cooldown, cost: c.ddragon.spells[i].cost, costType: c.ddragon.spells[i].costType, range: c.ddragon.spells[i].range, effectArraysAllZero: !c.ddragon.spells[i].hasNonZeroEffect, vars: c.ddragon.spells[i].varsCount, tooltip: dd[key].spells[i].tooltip },
    cdragon_client_json: c.cdragon.spells?.[i] ?? null,
    meraki: c.meraki.spells?.[i] ? { cooldown: c.meraki.spells[i].cooldown, cooldownAffectedByCdr: c.meraki.spells[i].cooldownAffectedByCdr, cost: c.meraki.spells[i].cost, costUnit: c.meraki.spells[i].costUnit, modifiers: c.meraki.spells[i].modifiers, patchLastChanged: c.meraki.patchLastChanged } : null,
  };
}

const out = {
  meta: {
    generatedBy: 'scripts/recon/build-champion-assessment.mjs',
    generatedAt: new Date().toISOString(),
    patch: { ddragon: ddFull.version, cdragon: readJson(path.join(RAW, 'cdragon/content-metadata.json')).version },
    levelsModelled: LEVELS,
  },
  counts: {
    ddragonChampions: Object.keys(dd).length,
    merakiChampions: Object.keys(meraki).length,
    merakiMissing: Object.keys(dd).filter((k) => !meraki[k]),
    wikiModuleEntries: Object.keys(wiki).length,
    wikiMissing: Object.keys(dd).filter((k) => !wikiByApi[k]),
    wikiExtra: Object.values(wikiByApi).filter((e) => !dd[e.apiname]).map((e) => e.name),
    cdragonChampionSummaryEntries: cdSummary.filter((x) => x.id > 0).length,
    cdragonPlayableById: cdSummary.filter((x) => x.id > 0 && Object.values(dd).some((c) => Number(c.key) === x.id)).length,
    binFilesLoaded: champs.filter((c) => c.bin.stats).length,
  },
  resourceTypes: resource,
  meleeRanged: melee,
  baseStatAgreementVsBin: statCmp,
  abilityParsing: {
    abilitiesTotal: ddSpells.length,
    ddragon: {
      cooldownArrayPresent: pct(ddSpells.filter((x) => x.s.cooldown.length === x.s.maxrank).length, ddSpells.length),
      costArrayPresent: pct(ddSpells.filter((x) => x.s.cost.length === x.s.maxrank).length, ddSpells.length),
      effectArraysNonZero: pct(ddSpells.filter((x) => x.s.hasNonZeroEffect).length, ddSpells.length),
      varsNonEmpty: pct(ddSpells.filter((x) => x.s.varsCount > 0).length, ddSpells.length),
      tooltipsWithNamedPlaceholdersUnresolvableFromDdragon: pct(ddSpells.filter((x) => x.s.tooltipPlaceholdersNamed > 0).length, ddSpells.length),
      costTypes: countBy(ddSpells, (x) => x.s.costType.replace(/\{\{[^}]+\}\}/g, '{{..}}').trim() || '(none)'),
      maxrank: countBy(ddSpells, (x) => String(x.s.maxrank)),
    },
    cdragonClientJson: {
      spellsPresent: pct(cdSpells.length, ddSpells.length),
      cooldownAgreesWithDdragon: pct(cdjAgree, cdjTotal),
      coefficientsNonZero: pct(cdSpells.filter((x) => x.s.coefficients && (x.s.coefficients.coefficient1 || x.s.coefficients.coefficient2)).length, cdSpells.length),
      effectAmountsNonZero: pct(cdSpells.filter((x) => x.s.effectNonZero).length, cdSpells.length),
    },
    bin: {
      spellObjectResolvedViaSpellNames: pct(binFound.length, binSpells.length),
      unresolved: binSpells.filter((x) => !x.s.found).map((x) => `${x.c.key} ${x.s.slot} (${x.s.spellName})`),
      cooldownAgreesWithDdragon: pct(cdAgree, cdTotal),
      legacyCooldownTimeFieldAgreesWithDdragon: pct(cdLegacyAgree, cdTotal),
      cooldownMismatchExamples: cdMismatch,
      cooldownDefaultedTo10: binFound.filter((x) => x.s.cooldownDefaulted).map((x) => `${x.c.key} ${x.s.slot}`),
      costAgreesWithDdragon_index0: pct(costA, costTotal),
      costMismatchByResource: countBy(costMismatch, (x) => x.partype || '(empty)'),
      costMismatchManaChampionsExamples: costMismatch.filter((x) => x.partype === 'Mana').slice(0, 12),
      costAgreesWithDdragon_index1: pct(costB, costTotal),
      abilitiesWithCalculations: pct(binWithCalcs.length, binFound.length),
      abilitiesAllCalculationsEvaluateCleanly: pct(binClean.length, binFound.length),
      championsWithAllFourAbilitiesClean: pct(champsAllClean.length, champs.length),
      abilitiesWithoutCalculationsButWithDataValues: pct(binFound.filter((x) => x.s.calcCount === 0 && x.s.dataValueCount > 0).length, binFound.length),
      abilitiesWithNoNumericDataOnRootSpell: binFound.filter((x) => x.s.calcCount === 0 && x.s.dataValueCount === 0).map((x) => `${x.c.key} ${x.s.slot}`),
      ratioCoefficientsConfirmedByMerakiSameSlot: pct(ratioConfirmed, ratioTotal),
      calculationsTotal: binFound.reduce((n, x) => n + x.s.calcCount, 0),
      issueCounts,
      unmodelledReasonsPerCalculation: partTypeIssues,
      unknownStatIds: unknownStats,
      toggleDetection: (() => {
        const ddT = new Set(ddSpells.filter((x) => x.s.toggleMarker).map((x) => `${x.c.key} ${x.s.slot}`));
        const flag = new Set(binFound.filter((x) => x.s.toggle).map((x) => `${x.c.key} ${x.s.slot}`));
        const tag = new Set(binFound.filter((x) => x.s.tags.includes('Trait_Toggle')).map((x) => `${x.c.key} ${x.s.slot}`));
        return {
          note: 'bIsToggleSpell is NOT a reliable "toggle ability" flag (it is also set on recast / stance / empowered-state spells); the ddragon tooltip "<toggle>Toggle:</toggle>" marker is the most direct signal; the Trait_Toggle tag is sparse.',
          ddragonTooltipToggleMarker: [...ddT].sort(),
          binTraitToggleTag: [...tag].sort(),
          binIsToggleSpellFlagCount: flag.size,
          flagButNoTooltipMarker: [...flag].filter((x) => !ddT.has(x)).length,
          tooltipMarkerButNoFlag: [...ddT].filter((x) => !flag.has(x)),
        };
      })(),
      toggles: binFound.filter((x) => x.s.toggle).map((x) => `${x.c.key} ${x.s.slot}`),
      ammo: binFound.filter((x) => x.s.maxAmmo).map((x) => `${x.c.key} ${x.s.slot} (max ${x.s.maxAmmo}, recharge ${JSON.stringify(x.s.ammoRechargeTime)}${x.s.ammoNotAffectedByCDR ? ', not affected by haste' : ''})`),
      cooldownNotAffectedByCDR: binFound.filter((x) => x.s.cooldownNotAffectedByCDR).map((x) => `${x.c.key} ${x.s.slot}`),
      ultimateTagged: pct(binFound.filter((x) => x.s.slot === 'R' && x.s.tags.includes('Trait_Ultimate')).length, binFound.filter((x) => x.s.slot === 'R').length),
      failingAbilities: binFound.filter((x) => !x.s.clean).map((x) => ({ ability: `${x.c.key} ${x.s.slot}`, issues: x.s.issues })),
    },
    meraki: {
      championsCovered: pct(champs.filter((c) => c.meraki.spells).length, champs.length),
      abilitiesWithCooldownArray: pct(mkCdTotal - mkCdNull, mkCdTotal),
      cooldownEqualsCurrentDdragon: pct(mkCdAgree, mkCdTotal - mkCdNull),
      staleOrDifferentCooldownCount: mkCdTotal - mkCdNull - mkCdAgree,
      staleOrDifferentCooldownExamples: mkStale.slice(0, 25),
      championsWithAtLeastOneCooldownMismatch: new Set(mkStale.map((x) => x.champion)).size,
      levelingModifiers: mkAllMods.length,
      unitsRecognised: pct(mkRecognised.length, mkAllMods.length),
      unitClasses: Object.fromEntries(Object.entries(merakiUnits).sort((a, b) => b[1].count - a[1].count).map(([k, v]) => [k, { count: v.count, examples: [...v.examples] }])),
      abilitiesWithMultipleForms: mkSpells.filter((x) => x.s.forms > 1).length,
      patchLastChanged: countBy(champs.filter((c) => c.meraki.patchLastChanged), (c) => c.meraki.patchLastChanged.split('.')[0]),
      newestPatchLastChanged: champs.map((c) => c.meraki.patchLastChanged).filter(Boolean).sort((a, b) => a.split('.').map(Number)[0] - b.split('.').map(Number)[0] || a.split('.').map(Number)[1] - b.split('.').map(Number)[1]).pop(),
    },
  },
  statEnumCalibration: {
    note: 'For every bin ratio part, Meraki modifiers in the same ability slot with the same numeric value (coef x 100) vote for the unit string. Top votes per "<stat>:<formula>" key. Unknown ids appear as stat#N.',
    table: STAT_ENUM,
    formula: STAT_FORMULA,
    votes: Object.fromEntries(Object.entries(enumVotes).map(([k, v]) => [k, Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 4)])),
  },
  workedExample: { Karthus_R: side('Karthus'), Anivia_R: side('Anivia') },
  champions: champs.map((c) => ({
    key: c.key,
    id: c.id,
    name: c.name,
    resource: { ddragon: c.ddragon.partype, binArType: c.bin.resource?.arType ?? null, base: c.bin.resource?.base ?? null, perLevel: c.bin.resource?.perLevel ?? null },
    attackType: c.cdragon.attackType,
    stats: c.bin.stats ?? null,
    abilities: (c.bin.spells || []).map((s, i) => ({ slot: s.slot, name: c.ddragon.spells[i].name, found: s.found, cooldown: s.cooldown ?? null, cost: s.costIndex0 ?? null, toggle: s.toggle ?? null, maxAmmo: s.maxAmmo ?? null, clean: s.clean ?? false, issues: s.issues ?? [], calcs: s.calcs ? Object.fromEntries(Object.entries(s.calcs).map(([k, v]) => [k, v.perRank])) : null })),
  })),
};
writeJson(path.join(RESEARCH, 'champion-assessment.json'), out);
const { champions, workedExample, ...summary } = out;
const trim = JSON.parse(JSON.stringify(summary));
trim.abilityParsing.bin.failingAbilities = trim.abilityParsing.bin.failingAbilities.length;
trim.abilityParsing.bin.ammo = trim.abilityParsing.bin.ammo.length;
trim.abilityParsing.meraki.staleOrDifferentCooldownExamples = trim.abilityParsing.meraki.staleOrDifferentCooldownExamples.slice(0, 5);
console.log(JSON.stringify(trim, null, 1));
