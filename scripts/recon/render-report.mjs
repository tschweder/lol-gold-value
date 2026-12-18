#!/usr/bin/env node
// Renders docs/research/data-sources.md from the research JSON files so that
// every count quoted in the report is read from the files it describes.
//
//   node scripts/recon/render-report.mjs
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, RAW, RESEARCH, readJson } from './lib/util.mjs';

const sr = readJson(path.join(RESEARCH, 'sr-items.json'));
const disc = readJson(path.join(RESEARCH, 'sr-items-discrepancies.json'));
const tax = readJson(path.join(RESEARCH, 'passive-taxonomy.json'));
const stat = readJson(path.join(RESEARCH, 'stat-keys.json'));
const champ = readJson(path.join(RESEARCH, 'champion-assessment.json'));
const spot = readJson(path.join(RESEARCH, 'wiki-spotcheck.json'));
const cross = readJson(path.join(RESEARCH, 'passive-number-crosscheck.json'));
const manifest = readJson(path.join(RAW, 'MANIFEST.json'));

const C = sr.meta.counts;
const byId = new Map(sr.items.map((x) => [x.id, x]));
const names = (pred) => sr.items.filter(pred).map((x) => x.name);
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
const fileBytes = (rel) => manifest.files.find((f) => f.path === rel)?.bytes ?? 0;
const exReasons = sr.excludedFromClassicList.reduce((a, x) => ((a[x.reason] = (a[x.reason] || []).concat(x.name)), a), {});
const classOrder = ['legendary', 'epic', 'basic', 'boots', 'starter', 'support-quest', 'consumable', 'trinket', 'champion-specific'];
const bin = champ.abilityParsing.bin;
const mk = champ.abilityParsing.meraki;
const ddA = champ.abilityParsing.ddragon;
const cdA = champ.abilityParsing.cdragonClientJson;
const K = champ.workedExample.Karthus_R;
const A = champ.workedExample.Anivia_R;
const rt = champ.resourceTypes;
const fmtList = (arr, max = 999) => (arr.length > max ? arr.slice(0, max).join(', ') + `, ... (+${arr.length - max})` : arr.join(', '));
const pctOf = (s) => s; // strings already look like "646/692 (93.4%)"

// ---------------------------------------------------------------- fragments
const classTable = classOrder
  .filter((c) => C.byClass[c])
  .map((c) => {
    const items = sr.items.filter((x) => x.class === c);
    const purch = items.filter((x) => x.purchasable).length;
    const example = c === 'legendary' || c === 'epic' ? fmtList(items.slice(0, 6).map((x) => x.name)) + ', ...' : fmtList(items.map((x) => x.name + (x.bootsTier ? ` (T${x.bootsTier})` : '')));
    return `| ${c} | ${items.length} | ${purch} | ${items.length - purch} | ${example} |`;
  })
  .join('\n');

const taxTable = tax.categories
  .map((c) => `| \`${c.id}\` | ${c.label} | ${c.count} | ${c.primaryCount} | ${c.itemCount} | ${c.q} | ${fmtList(c.items)} |`)
  .join('\n');
const groupTotals = tax.categories.reduce((a, c) => ((a[c.group] = (a[c.group] || 0) + c.count), a), {});
const hard = tax.hardToQuantify;
const hardByReason = hard.reduce((a, h) => ((a[h.reason ?? 'n/a'] = (a[h.reason ?? 'n/a'] || []).concat(`${h.item}${h.name ? ' - ' + h.name : ''}`)), a), {});
const hardList = Object.entries(hardByReason)
  .sort((a, b) => b[1].length - a[1].length)
  .map(([reason, list]) => `- **${reason}** (${list.length}): ${fmtList([...new Set(list)])}`)
  .join('\n');
const trigTable = Object.entries(tax.triggers)
  .sort((a, b) => b[1].count - a[1].count)
  .map(([k, v]) => `\`${k}\` ${v.count}`)
  .join(', ');

const statTable = stat.statBlockKeys
  .map((k) => `| \`${k.key}\` | ${k.itemCount} | ${(k.binField || []).join(', ')} | ${k.reliability.ddragonStatsObject} | ${k.reliability.ddragonDescription} | ${k.sources.meraki}/${k.itemCount} | ${k.sources.wiki}/${k.itemCount} |`)
  .join('\n');
const pseudoTable = stat.pseudoStats.map((p) => `| \`${p.key}\` | ${p.label} | ${p.passiveCount} | ${fmtList([...new Set(p.occurrences.map((o) => o.item))], 9)} |`).join('\n');

const spotTable = spot.results
  .map((r) => {
    const cost = r.checks.find((c) => c.field === 'cost.total');
    const sell = r.checks.find((c) => c.field === 'cost.sell');
    const stats = r.checks.filter((c) => c.field.startsWith('stats.'));
    const bad = r.checks.filter((c) => !c.match);
    return `| ${r.id} | ${r.name} | ${r.class} | ${cost.ours} / ${cost.wiki} | ${sell.ours} / ${sell.wiki} | ${stats.filter((s) => s.match).length}/${stats.length} | ${bad.length ? 'DIFF: ' + bad.map((b) => `${b.field} ours ${b.ours} vs wiki ${b.wiki}`).join('; ') : 'match'} |`;
  })
  .join('\n');

const costDisc = disc.discrepancies.filter((d) => d.field === 'cost.total').map((d) => `${d.name} (game ${d.values.bin}, Meraki ${d.values.meraki ?? '-'}, wiki ${d.values.wiki ?? '-'})`);
const merakiStatDisc = disc.discrepancies.filter((d) => d.field.startsWith('stats.') && 'meraki' in d.values);
const unsellable = names((x) => !x.cost.canBeSold && x.cost.total > 0);
const limits = {};
for (const it of sr.items) for (const l of it.limits) if (l.group !== 'self') (limits[l.group] ??= new Set()).add(it.name);
const limitRows = Object.entries(limits)
  .filter(([g]) => !['Boots', 'BootsWithoutActives', 'DoransItems', 'GoldItems', 'TheBlackSpear'].includes(g))
  .map(([g, set]) => `   - \`${g}\`: ${[...set].join(', ')}`)
  .join('\n');
const haste = tax.passives.filter((p) => p.categories.some((c) => c.startsWith('haste_')));
const hasteRows = haste.map((p) => `| ${p.item} | ${p.name} | ${p.categories.filter((c) => c.startsWith('haste_')).join(', ')} | ${p.text.replace(/\n/g, ' ').replace(/\|/g, '/')} |`).join('\n');
const failing = bin.failingAbilities.map((f) => f.ability);
const enumRows = Object.entries(champ.statEnumCalibration.table)
  .map(([id, e]) => `| ${id} | \`${e.key}\` | ${e.confidence} | ${e.evidence} |`)
  .join('\n');
const statCmp = champ.baseStatAgreementVsBin;
const mism = (src) => Object.entries(statCmp[src]).filter(([, v]) => v.mismatch).map(([k, v]) => `${k} ${v.mismatch}`).join(', ') || 'none';
const j = (x) => JSON.stringify(x);
const ddFull = readJson(path.join(RAW, 'ddragon/championFull.json')).data;
const ddAdZero = Object.values(ddFull).filter((c) => c.stats.attackdamageperlevel === 0).length;
const costDiscAll = disc.discrepancies.filter((d) => d.field === 'cost.total');
const costAgree = C.included - costDiscAll.filter((d) => !(d.values.bin === d.values.ddragon && d.values.ddragon === d.values.cdragon)).length;
const blockKeys = stat.statBlockKeys.filter((k) => k.inStatBlock > 0);
const wikiPairs = blockKeys.reduce((n, k) => n + k.sources.wiki, 0);
const allPairs = blockKeys.reduce((n, k) => n + k.itemCount, 0);
const failureSummary = Object.entries(
  Object.entries(bin.unmodelledReasonsPerCalculation).reduce((acc, [k, v]) => {
    const key = /product of two scalings/.test(k) ? 'product of two scaling terms (mostly crit-scaling abilities)' : /clamp/.test(k) ? 'clamp over a scaling value' : k;
    acc[key] = (acc[key] || 0) + v;
    return acc;
  }, {}),
)
  .map(([k, v]) => `${k}: ${v} formulas`)
  .join('; ');
const calcLines = (o) => Object.entries(o).map(([k, v]) => `${k}: ${v.join(' / ')}`).join('; ');

const md = `# Data sources for the gold-efficiency tool

Recon of Data Dragon, CommunityDragon, Meraki Analytics (and, as a cross-check, the League wiki data modules) for **patch ${manifest.livePatch}** - fetched ${manifest.fetchDate}.
Everything below is derived from files downloaded in this session (\`data/raw/\`, ${manifest.totals.files} files, ${mb(manifest.totals.bytes)}, listed in \`data/raw/MANIFEST.json\`).
This file is generated by \`scripts/recon/render-report.mjs\`; the numbers are read from the JSON files they describe.

## 1. Recommendation in one table

| Need | Use | Why |
|---|---|---|
| Which items exist on Summoner's Rift | **CommunityDragon** \`game/data/maps/shipping/map11/map11.bin.json\` -> \`Maps/Shipping/Map11/Modes/CLASSIC.itemLists\` | Only source with per-game-mode item lists. \`ddragon maps["11"]\` is also true for Swiftplay variants (32xxxx ids), Ultimate Spellbook and "Ruby"-mode items. |
| Item name, cost, recipe, sell value, shop flags, tags | **CommunityDragon** \`game/items.cdtb.bin.json\` as primary, **Data Dragon** \`item.json\` as the official cross-check | They agree on total cost for ${costAgree} of ${C.included} SR items. The bin additionally has \`mCanBeSold\`, \`sellBackModifier\`, \`epicness\`, ownership-limit groups, purchase requirements. |
| Item stats | **bin stat fields** (\`mFlatHPPoolMod\`, \`mAbilityHasteMod\`, \`PhysicalLethality\`, ...) | ddragon's \`stats\` object only knows ${stat.meta.ddragonStatsObjectKeysSeenOnSrItems.length} legacy keys (no ability haste, lethality, omnivamp, % pens, heal/shield power, tenacity, base regen %). The rendered description rows are complete but are text. |
| Passive / active text and every number in it | **CommunityDragon string table** (\`lol.stringtable.json\`, tooltip templates with \`@Placeholder@\`) + **bin** \`mDataValues\` / \`mItemCalculations\` | ddragon and cdragon \`items.json\` descriptions are pre-rendered and silently drop calculated values (see 3.4). The bin holds the exact constants, level curves, melee/ranged splits and stat ratios. |
| "Unique" flags, human-readable mechanics notes | **League wiki** \`Module:ItemData/data\` (optional, review-time only) | Tooltips no longer say "Unique"; uniqueness is expressed in the bin through item groups. The wiki module is current (patch V26.23) but hand-maintained and CC BY-SA. |
| Champion base stats and growth | **bin** \`data/characters/<champ>/<champ>.bin.json\` (CharacterRecord) merged with **Data Dragon**, asserting they agree | ddragon ${manifest.livePatch} reports \`attackdamageperlevel = 0\` for ${ddAdZero} of ${champ.counts.ddragonChampions} champions (the bin has a non-zero growth for ${statCmp.ddragon.attackDamagePerLevel.mismatch} of them), so AD growth must come from the bin. The bin in turn omits fields that equal engine defaults (HP regen 1/s on ${statCmp.ddragon['hpRegen(per5)'].mismatch} champions, resource pool 100 on ${statCmp.ddragon.resourceBase.mismatch} non-mana champions), where ddragon has the value. |
| Ability cooldowns / costs per rank | **Data Dragon** \`championFull.json\` (simple, official) or bin \`Cooldown.values\` / \`manaValues.values\` | Identical for ${bin.cooldownAgreesWithDdragon} abilities once the bin is read correctly (see 6.3). |
| Ability damage, ratios, toggles, ammo, tags | **bin** \`mSpell.DataValues\` + \`mSpellCalculations\` + \`mSpellTags\` | Only current, machine-readable source. ${pctOf(bin.abilitiesAllCalculationsEvaluateCleanly)} of abilities evaluate without manual help. |
| Icons | **Data Dragon** CDN (versioned, stable file names) | See section 7. CommunityDragon as fallback for anything ddragon lacks. |
| Meraki Analytics | **Do not use in the pipeline** | Stale: items last modified 2026-02-11 (icon paths pin patch 16.3), champions 2025-08-01 (newest \`patchLastChanged\` ${mk.newestPatchLastChanged}); lacks ${champ.counts.merakiMissing.join(' and ')}. Useful only as a format reference and for a one-off cross-check. |

Pin CommunityDragon to the patch directory (\`https://raw.communitydragon.org/16.23/...\`, verified to exist) instead of \`latest\` so a build is reproducible; \`pbe\` already serves 16.24.

## 2. Sources and freshness

| Source | What was fetched | Version / freshness | Size |
|---|---|---|---|
| Data Dragon | \`item.json\`, \`champion.json\`, \`championFull.json\`, \`map.json\`, \`summoner.json\`, \`runesReforged.json\`, 2 per-champion files, \`versions.json\` | ${manifest.versions.ddragon} (first entry of \`api/versions.json\`) | ${mb(manifest.totals.bySource.ddragon.bytes)} |
| CommunityDragon | \`items.cdtb.bin.json\` (${mb(fileBytes('cdragon/items.cdtb.bin.json'))}), \`lol.stringtable.json\` (${mb(fileBytes('cdragon/lol.stringtable.json'))}), \`map11.bin.json\` (${mb(fileBytes('cdragon/map11.bin.json'))}), client \`items.json\`, \`champion-summary.json\`, ${champ.counts.cdragonChampionSummaryEntries} client champion files, ${champ.counts.binFilesLoaded} champion bins | ${manifest.versions.cdragon} (\`content-metadata.json\`); item bin last modified 2026-12-01 | ${mb(manifest.totals.bySource.cdragon.bytes)} |
| Meraki Analytics | \`items.json\`, \`champions.json\` | no version field. Items: HTTP Last-Modified 2026-02-11, icon URLs pin \`16.3\`. Champions: Last-Modified 2025-08-01, newest \`patchLastChanged\` ${mk.newestPatchLastChanged}. Per-file endpoints are older still (2025-04-30). Repo last pushed 2025-11-12. | ${mb(manifest.totals.bySource.meraki.bytes)} |
| League wiki (cross-check) | \`Module:ItemData/data\`, \`Module:ChampionData/data\`, 6 ability templates, ${spot.meta.itemsChecked} rendered item pages | live; patch article V26.23 (released 2026-11-18) is the newest, next is PBE | ${mb(manifest.totals.bySource.wiki.bytes)} |

Nothing exceeded the 80 MB limit. Not fetched on purpose: champion skin bins, the 3.1 GB \`dragontail\` tarball, images.
Other research tasks also store files under \`data/raw/wiki/\` (${manifest.filesNotCoveredByThisManifest.count} files); they are not described by this manifest.

How the three relate: Data Dragon is Riot's own export of the client data. CommunityDragon is an unpack of the same game files (bins + string tables), i.e. the superset ddragon is generated from. Meraki is a scrape of the wiki modules merged with CommunityDragon; the wiki modules are written by hand each patch.

## 3. Item dataset (\`data/research/sr-items.json\`)

### 3.1 How Summoner's Rift items were detected

- The game ships ${C.binItemsTotal} item records (same ${C.ddragonItemsTotal} ids in ddragon). \`map11.bin.json\` has a \`GameModeMapData\` entry per mode played on the SR map (CLASSIC, SWIFTPLAY, URF, ULTBOOK, Ruby, ...), each with \`itemLists\`. The CLASSIC lists contain **${C.srClassicModeListIds}** ids.
- Of those, **${C.included}** are kept: ${C.includedPurchasable} purchasable shop items plus ${C.includedTransformOnly} items that are only reached by transforming a shop item (${fmtList(names((x) => x.availability === 'transform'))}). The transform link is the bin field \`specialRecipe\` (or an \`ItemModifier\` swap for Shattered Armguard).
- ${C.excludedFromClassicList} ids in the CLASSIC lists are excluded, each with a reason in \`excludedFromClassicList\`:
${Object.entries(exReasons)
  .map(([reason, list]) => `  - ${list.length} x ${reason}: ${fmtList(list.map((n) => n.replace(/\n.*/s, '')), 14)}`)
  .join('\n')}
- The other ${C.nonSrItems} items are non-SR. Detection: not in the CLASSIC lists; labelled by which other mode list or ddragon map flag they carry: ${Object.entries(sr.nonSrItems.byReason)
  .map(([k, v]) => `${k}: ${v}`)
  .join('; ')}.
- Independent check: every wiki module entry flagged \`classic sr 5v5 = true\` with type Legendary/Epic/Basic/Boots/Starter/Consumable/Potion/Trinket is in the kept set, and the only kept ids the wiki does not flag are Muramana and Fimbulwinter (wiki entries inherit their modes) and the Sylas copy of Kalista's Black Spear.

### 3.2 Class rule (derived from data, not from names)

${sr.meta.classRule.map((r) => `- ${r}`).join('\n')}

| Class | Records | Purchasable | Transform-only | Members |
|---|---|---|---|---|
${classTable}

Availability: ${Object.entries(C.byAvailability)
  .map(([k, v]) => `${k} ${v}`)
  .join(', ')}. "shop-gated" = in the shop but locked behind a buff: the five support-quest upgrades (\`S11Support_Quest_Completion_Buff\`), World Atlas (\`SupportItemPurchaseBuff\`), and the seven tier-3 boots (\`Feats_NoxianBootPurchaseBuff\`, tooltip rule "(Only Mid Lane) Locked until Quest is Completed", combine cost 0).

### 3.3 Record layout

\`id, name, class, epicness, purchasable, availability, requires, cost{total, combine, sell, sellRatio, canBeSold}, buildsFrom, buildsInto, transformsFrom/Into, stats, statsNotInStatBlock, tags, limits, passives[], hiddenDataValues, activeSpell, icon, sources, discrepancies[]\`.

- \`stats\`: normalised keys (section 4). Percent keys end in \`Percent\` and hold percentage points.
- \`passives[]\`: \`name, unique (from the wiki module, null if unmatched), kind (passive|active), text (markup stripped, numbers resolved from the bin), header, cooldown{seconds|{level1, level18}, maxCharges, source}, values[], wikiText\`.
- \`values[]\`: one entry per tooltip placeholder. \`constant\` = a named bin constant; \`calculation\` = \`flat\` + \`ratios[{per: "<stat>:<total|base|bonus>", coefficient}]\`, with \`{level1, level18, byLevel[18]}\` where a part scales with champion level and a \`ranged\` twin where ranged champions get a different value.
- \`hiddenDataValues\`: named constants on the item that no tooltip placeholder shows (${sr.items.filter((x) => x.hiddenDataValues).length} items, ${sr.items.reduce((n, x) => n + Object.keys(x.hiddenDataValues || {}).length, 0)} values: radii, internal durations, per-target cooldowns, monster caps).
- Totals: ${C.passives} passives/actives on ${C.itemsWithPassives} items.

### 3.4 Reconciliation between sources

\`data/research/sr-items-discrepancies.json\` lists ${disc.meta.count} recorded differences (${Object.entries(disc.meta.byField)
  .map(([k, v]) => `${k}: ${v}`)
  .join(', ')}). Rule applied: bin + string table (the game's own data) wins, ddragon is the tie-breaker for cost, Meraki and wiki are recorded but never chosen.

- **Total cost**: bin, ddragon and cdragon agree for ${costAgree} of ${C.included} items. ${costDisc.length} items differ in Meraki and/or the wiki: ${costDisc.join('; ')}. Redemption is the only case where the *wiki* is off: its own recipe (Fiendish Codex 850 + Forbidden Idol 600 + 850) sums to the game's 2300, but \`buy\` says 2250.
- **Sell value**: Meraki's sell price is wrong for ${disc.discrepancies.filter((d) => d.field === 'cost.sell' && typeof d.values.meraki === 'number').length} items (it applies 40% everywhere). The game uses 70% by default and 40% for starters, consumables and support items (\`sellBackModifier\`). ${unsellable.length} items cannot be sold at all (\`mCanBeSold\` absent, wiki "No Sell"): ${unsellable.join(', ')} - ddragon still prints a sell value for them.
- **Stats**: for the stats shown in the stat block, the bin equals the wiki module on ${wikiPairs} of ${allPairs} item-stat pairs. Meraki differs on ${merakiStatDisc.length} item-stat pairs (stale balance values) and is missing ${names((x) => !x.sources.inMeraki).length} current items (${names((x) => !x.sources.inMeraki).join(', ')}).
- **Passive text**: for ${disc.discrepancies.filter((d) => d.field === 'passives.text').length} items the ddragon/cdragon rendered description does not contain the numbers the tooltip template resolves to (blank damage values, "(0s)" cooldowns, missing melee/ranged values). World Atlas has an empty description in both.
- **Passive names**: ${disc.discrepancies.filter((d) => d.field === 'passives').length} items where Meraki or the wiki name effects that the in-game tooltip does not list separately (renamed, merged or hidden mechanics).

## 4. Stat keys (\`data/research/stat-keys.json\`)

${stat.meta.distinctStatBlockKeys} distinct keys are granted unconditionally by SR items. Reliability columns = items where the source reports the same value as the bin / items that have the stat.

| Key | Items | bin field | ddragon \`stats\` object | ddragon description row | Meraki | wiki module |
|---|---|---|---|---|---|---|
${statTable}

Notes:
- \`slowResistPercent\` and \`healthRegenFlatPerSecond\` are real bin stat fields that are *not* shown in the stat block (they appear in passive text: Boots of Swiftness / Swiftmarch 25%, Dead Man's Plate 15%, Doran's Shield 0.8 HP/s = 4 per 5 s).
- \`goldPer10\` is not a stat field: it is \`mEffectAmount[0]\` (and data value \`GP10\`) surfaced by the tooltip row "Gold Per 10 Seconds".
- Vocabulary of each source: ddragon stats object ${stat.meta.ddragonStatsObjectKeysSeenOnSrItems.join(', ')}; wiki ${stat.meta.wikiStatKeysSeenAnywhere.join(', ')}; Meraki ${stat.meta.merakiStatKeysSeenAnywhere.join(', ')}.

Stat-like quantities that exist **only inside passive/active text** (${stat.meta.distinctPseudoStats} kinds). No source exposes them as structured stats; the numbers are bin \`mDataValues\` referenced from the tooltip template. The table is a keyword scan over the resolved passive text, so it is indicative (e.g. "Attack Speed" also catches Frozen Heart's enemy attack-speed reduction); \`passive-taxonomy.json\` is the curated classification:

| Pseudo stat | Meaning | Passives | Items |
|---|---|---|---|
${pseudoTable}

There is **no ultimate-haste, summoner-spell-haste or basic-ability-haste field** in any source's stat schema - ddragon, cdragon, Meraki and the wiki all carry them as text. Item haste and "gold per 10" as a purchasable stat (outside support items) do not appear on any SR item this patch.

## 5. Passive taxonomy (\`data/research/passive-taxonomy.json\`)

${tax.meta.totals.passives} passives/actives (${tax.meta.totals.byKind.passive} passive, ${tax.meta.totals.byKind.active} active) on ${tax.meta.totals.items} items, classified into ${tax.meta.totals.categoriesUsed} effect types. Multi-label: "Count" is membership (an effect with a slow *and* damage is in both), "Primary" counts each effect once. ${tax.meta.totals.classifiedBy.rules} entries were classified by regex rules alone, ${tax.meta.totals.classifiedBy['manual-review']} were set by hand after reading the text (flag \`classifiedBy\`). The categories were chosen from the data; there is no "item haste" category because no SR item grants it.

| Category | Meaning | Count | Primary | Items | Default quantifiability | Items in category |
|---|---|---|---|---|---|---|
${taxTable}

Membership by family: ${Object.entries(groupTotals)
  .map(([k, v]) => `${k} ${v}`)
  .join(', ')}.
Trigger tags (second axis, same file): ${trigTable}.

Cross-cutting properties a valuation engine must handle: ${tax.meta.totals.withMeleeRangedSplit} effects have different melee and ranged values, ${tax.meta.totals.withLevelScaling} scale with champion level, ${tax.meta.totals.scalingWithChampionStats} scale with a champion stat (AD, AP, bonus health, mana, lethality, armor, MR, crit chance, move speed).

### 5.1 Haste variants (the champion-specific ones)

| Item | Effect | Type | Text |
|---|---|---|---|
${hasteRows}

### 5.2 Genuinely hard to quantify (${hard.length} of ${tax.meta.totals.passives})

Quantifiability per effect: ${Object.entries(tax.meta.totals.byQuantifiability)
  .map(([k, v]) => `${k} ${v}`)
  .join(', ')}. No effect ends up "direct" (the only category with that default, \`stat_flat\`, is always paired with a champion-specific haste type): every passive needs at least an uptime, a target or a champion stat. "hard" means no defensible closed form - the practical approach is to treat *item cost minus stat value* as the market price of the effect and let designers override it.

${hardList}

## 6. Champion data (\`data/research/champion-assessment.json\`)

### 6.1 Counts

- Champions: **${champ.counts.ddragonChampions}** in ddragon ${manifest.livePatch} and in the bins; wiki module ${champ.counts.wikiModuleEntries} entries (extra: ${champ.counts.wikiExtra.join(', ')}); Meraki ${champ.counts.merakiChampions} (missing ${champ.counts.merakiMissing.join(', ')}); cdragon \`champion-summary.json\` has ${champ.counts.cdragonChampionSummaryEntries} entries because it includes non-playable units - filter by the ddragon list.
- Resource types (ddragon \`partype\`): ${Object.entries(rt.ddragonPartype)
  .sort((a, b) => b[1] - a[1])
  .map(([k, v]) => `${k} ${v}`)
  .join(', ')}. So ${rt.usesManaForCosts} champions use mana and ${champ.counts.ddragonChampions - rt.usesManaForCosts} do not (mana items are worth nothing on them). ddragon has an empty \`partype\` for ${rt.ddragonEmptyPartype.join(', ')}; the wiki labels differ slightly (${Object.entries(rt.wikiResource)
  .filter(([k]) => !(k in rt.ddragonPartype))
  .map(([k, v]) => `${k} ${v}`)
  .join(', ')}). The bin stores an integer \`primaryAbilityResource.arType\` (0 = Mana for all ${rt.binArType['0']}, 1 = Energy, absent = none).
- Melee/ranged: cdragon client JSON \`tacticalInfo.attackType\` gives ${j(champ.meleeRanged.cdragonAttackType)}, identical to the wiki; the bin \`purchaseIdentities\` field has ${j(champ.meleeRanged.binPurchaseIdentities)} (form-swappers carry both). Attack range is in every source.

### 6.2 How each source represents abilities

| Aspect | Data Dragon \`championFull.json\` | CommunityDragon client JSON (\`v1/champions/<id>.json\`) | CommunityDragon bin (\`characters/<c>/<c>.bin.json\`) | Meraki \`champions.json\` |
|---|---|---|---|---|
| Cooldown per rank | \`cooldown[]\`, present ${ddA.cooldownArrayPresent} | \`cooldownCoefficients[]\`, equal to ddragon ${cdA.cooldownAgreesWithDdragon} | \`mSpell.Cooldown.values[1..n]\`, equal to ddragon ${bin.cooldownAgreesWithDdragon} | \`cooldown.modifiers[0].values\`, present ${mk.abilitiesWithCooldownArray}, equal to current ddragon only ${mk.cooldownEqualsCurrentDdragon} |
| Cost per rank / resource | \`cost[]\` + free-text \`costType\` (${Object.keys(ddA.costTypes).length} distinct strings) | \`costCoefficients[]\` | \`mSpell.manaValues.values[0..n-1]\`, equal to ddragon ${bin.costAgreesWithDdragon_index0}; resource type on the CharacterRecord | \`cost.modifiers\` + \`resource\` enum |
| Base damage per rank | not available: \`effect\` arrays non-zero for only ${ddA.effectArraysNonZero}, \`vars\` non-empty for ${ddA.varsNonEmpty}; ${ddA.tooltipsWithNamedPlaceholdersUnresolvableFromDdragon} tooltips contain named placeholders ddragon cannot resolve | \`effectAmounts\` non-zero ${cdA.effectAmountsNonZero}; \`coefficients\` non-zero ${cdA.coefficientsNonZero}, unlabeled | \`DataValues[name].values[rank]\`, exact | \`effects[].leveling[].modifiers[].values\`, labelled by attribute text |
| Scaling ratios | not available | two anonymous coefficients | \`mSpellCalculations\`: typed formula parts with stat id + total/base/bonus selector | \`units\` strings: ${mk.unitsRecognised} match a small pattern set; the rest is free text |
| Toggles | text marker \`<toggle>\` in ${bin.toggleDetection.ddragonTooltipToggleMarker.length} tooltips | - | \`Trait_Toggle\` tag on ${bin.toggleDetection.binTraitToggleTag.length} abilities; \`bIsToggleSpell\` set on ${bin.toggleDetection.binIsToggleSpellFlagCount} (unreliable: also recast/stance spells) | description text ("Toggle:") |
| Charges / ammo | \`maxammo\` string | \`ammo\` arrays | \`mMaxAmmo\`, \`mAmmoRechargeTime\`, \`mAmmoNotAffectedByCDR\` (${bin.ammo.length} abilities) | \`rechargeRate\` |
| Haste immunity | - | - | \`mCooldownNotAffectedByCDR\` (${bin.cooldownNotAffectedByCDR.length}: ${bin.cooldownNotAffectedByCDR.join(', ')}) | \`cooldown.affectedByCdr\` |
| Ability tags | - | - | \`mSpellTags\` (Trait_Ultimate on ${bin.ultimateTagged} of R slots, Trait_ImmobilizingCCSpell, Trait_DoT, Trait_ChannelSpell, ...) | targeting / damageType fields |
| Base stats and growth | all present, but \`attackdamageperlevel\` is 0 for ${ddAdZero}/${champ.counts.ddragonChampions}; fields differing from the bin (champions): ${mism('ddragon')} - the last two are bin omissions of default values, not ddragon errors | not present | CharacterRecord (\`baseHPModifiable\`, \`hpPerLevelModifiable\`, \`baseDamageModifiable\`, \`damagePerLevelModifiable\`, \`attackSpeedRatioModifiable\`, ...) | stale: mismatches vs bin per stat: ${mism('meraki')} |
| Freshness | current | current | current | ${mk.championsWithAtLeastOneCooldownMismatch} champions have at least one cooldown that differs from the live value |

The wiki \`Module:ChampionData/data\` matches the bin on base stats (mismatches: ${mism('wiki')}); ability numbers live in per-ability templates (\`Template:Data_<Champion>/<Ability>\`) as wikitext.

### 6.3 Machine-parseability of the bin (the recommended source)

- Root spell found through \`CharacterRecord.spellNames\` for ${bin.spellObjectResolvedViaSpellNames} Q/W/E/R slots.
- ${bin.abilitiesWithCalculations} abilities have \`mSpellCalculations\` (${bin.calculationsTotal} formulas in total); ${bin.abilitiesWithoutCalculationsButWithDataValues} have only raw \`DataValues\` (numbers are there, but unlabeled as damage/heal/etc.); ${bin.abilitiesWithNoNumericDataOnRootSpell.length} have nothing on the root spell (${bin.abilitiesWithNoNumericDataOnRootSpell.join(', ')}).
- **${bin.abilitiesAllCalculationsEvaluateCleanly}** abilities evaluate to "flat per rank + sum of coefficient x known stat" with the evaluator in \`scripts/recon/lib/calc.mjs\`; all four abilities are clean for ${bin.championsWithAllFourAbilitiesClean} champions.
- Failure modes (${bin.failingAbilities.length} abilities): ${failureSummary}. Affected: ${fmtList(failing, 46)}.
- Structural traps found and handled:
  - The legacy \`cooldownTime\` array is still present but **stale** for some abilities (it matches ddragon for only ${bin.legacyCooldownTimeFieldAgreesWithDdragon}; e.g. Kayle R says 160/120/80 there, the live value 140/110/80 is in \`Cooldown.values\`, confirmed on the wiki). Same pattern for \`mana\` vs \`manaValues\`.
  - Rank arrays have a dummy slot: cooldown and DataValues are indexed \`[rank]\` (index 0 unused), mana is indexed \`[rank-1]\`.
  - Missing fields mean engine defaults: no cooldown field = 10 s at every rank (${bin.cooldownDefaultedTo10.length} abilities: ${bin.cooldownDefaultedTo10.join(', ')}; Lux Q, Annie E and Morgana Q verified as 10 s on the wiki), no mana field = 0.
  - Stat ids in formulas are an undocumented enum (table below); names are sometimes FNV-1a hashes (\`{d62bdfef}\`), which resolve by hashing the lower-cased data-value names of the same spell.
  - Passives, transformed forms (Elise, Jayce, Nidalee, Gnar) and multi-part spells live in sibling SpellObjects that \`spellNames\` does not point to.
- Cross-check of semantics: ${bin.ratioCoefficientsConfirmedByMerakiSameSlot} of the AP/AD/health/armor/MR coefficients extracted from the bin also appear in Meraki's (older, wiki-derived) data for the same ability slot. The remainder is a mix of balance changes since Meraki's snapshot and representation differences (per tick vs per second, per-100-AP forms), not a measured error rate.

Stat id enum used by \`Stat*CalculationPart.mStat\` (derived empirically in this session; \`mStatFormula\` 0 = total, 1 = base, 2 = bonus):

| id | meaning | confidence | evidence |
|---|---|---|---|
${enumRows}

### 6.4 Worked example: Karthus R vs Anivia R

Why it matters: ultimate haste shortens a ${K.bin_cdragon_game_data.cooldownPerRank.join('/')} s cooldown on Karthus and a ${A.bin_cdragon_game_data.cooldownPerRank.join('/')} s toggle cooldown on Anivia.

| | Karthus R - ${K.ability} | Anivia R - ${A.ability} |
|---|---|---|
| bin spell | \`${K.bin_cdragon_game_data.spell}\` | \`${A.bin_cdragon_game_data.spell}\` |
| Cooldown per rank (bin = ddragon = cdragon) | ${K.bin_cdragon_game_data.cooldownPerRank.join(' / ')} s | ${A.bin_cdragon_game_data.cooldownPerRank.join(' / ')} s (starts when the storm ends; data value \`mincooldown\` ${A.bin_cdragon_game_data.dataValues.mincooldown[0]} s) |
| Cost per rank | ${K.bin_cdragon_game_data.costPerRank.join(' / ')} mana | ${A.bin_cdragon_game_data.costPerRank.join(' / ')} mana + ${A.bin_cdragon_game_data.dataValues.manacostpersecond.join(' / ')} mana per second (\`manacostpersecond\`) |
| Resource | ${K.resourceType} | ${A.resourceType} |
| Toggle / channel | toggle: ${K.bin_cdragon_game_data.toggle}; tags ${K.bin_cdragon_game_data.tags.join(', ')} | toggle: ${A.bin_cdragon_game_data.toggle}; tags ${[...new Set(A.bin_cdragon_game_data.tags)].join(', ')} |
| bin data values | ${Object.entries(K.bin_cdragon_game_data.dataValues)
  .map(([k, v]) => `${k} ${v.join('/')}`)
  .join('; ')} | ${['damagepersecond', 'tickrate', 'slowamount', 'additionalslowpercentatmax', 'growthtime']
  .map((k) => `${k} ${A.bin_cdragon_game_data.dataValues[k].join('/')}`)
  .join('; ')} |
| bin formulas (rank 1 / 2 / 3) | ${calcLines(K.bin_cdragon_game_data.calculations)} | ${calcLines(A.bin_cdragon_game_data.calculations)} |
| ddragon | cooldown ${j(K.ddragon.cooldown)}, cost ${j(K.ddragon.cost)}; damage only as \`{{ totaldamage }}\` placeholder, effect arrays all zero | cooldown ${j(A.ddragon.cooldown)}, cost ${j(A.ddragon.cost)}, costType "${A.ddragon.costType}"; \`{{ totaldamagepersecond }}\` unresolved |
| cdragon client JSON | coefficients ${j(K.cdragon_client_json.coefficients)}, no base damage | coefficients ${j(A.cdragon_client_json.coefficients)} (ratio lost) |
| Meraki (stale snapshot) | cooldown ${j(K.meraki.cooldown)}; ${K.meraki.modifiers.map((m) => `${m.attribute} ${m.values.join('/')}${m.unit}`).join(', ')} | cooldown ${j(A.meraki.cooldown)}; ${A.meraki.modifiers
  .slice(0, 3)
  .map((m) => `${m.attribute} ${m.values.join('/')}${m.unit}`)
  .join(', ')} (per 0.5 s tick) |
| Wiki template (live) | cooldown 200 to 160, 200 to 500 (+ 70% AP), cost 100 mana | cooldown 4 to 2 (static 1), 15 to 30 (+ 6.25% AP) per 0.5 s tick, 60 mana + 35 to 55 per second |

Every source agrees on these two cooldowns (neither ability has changed since Meraki's snapshot); only the bin gives the damage formula in a typed form. On paper 30 ultimate haste shortens both cooldowns by the same 23% (x100/130). The model needs the toggle flag, the 1 s static floor and the per-second mana cost to see that Anivia's ultimate is effectively never waiting on its cooldown, while every second removed from Karthus's 200-160 s is a real gain.

## 7. Icon URL patterns (all verified with HTTP 200 today)

- Item: \`https://ddragon.leagueoflegends.com/cdn/${manifest.livePatch}/img/item/<itemId>.png\` (\`image.full\` in item.json; also sprites \`/img/sprite/item0.png\` with x/y/w/h).
- Champion square: \`.../cdn/${manifest.livePatch}/img/champion/<Key>.png\`; ability: \`.../img/spell/<spellId>.png\` (\`spells[i].image.full\`); passive: \`.../img/passive/<file>\`.
- CommunityDragon item icon: take \`iconPath\` from client \`items.json\` (\`/lol-game-data/assets/ASSETS/Items/Icons2D/3089_Mage_T3_Deathcap.png\`), drop the \`/lol-game-data/assets/\` prefix, **lower-case the rest**, and append to \`https://raw.communitydragon.org/<patch or latest>/plugins/rcp-be-lol-game-data/global/default/\`. Same rule for \`abilityIconPath\`. Champion square: \`.../v1/champion-icons/<id>.png\`.
- Convenience aliases: \`https://cdn.communitydragon.org/latest/champion/<Key>/ability-icon/r\`, \`.../champion/<id>/square\` (the CommunityDragon docs say this CDN service will be deprecated).

## 8. Licensing and attribution (as stated by the sources today)

- **Riot "Legal Jibber Jabber"** (riotgames.com/en/legal, last updated August 2018): grants a personal, non-exclusive, non-sublicensable, non-transferable licence to use Riot IP for free community projects. No commercial projects except the three listed exceptions (passive ad revenue is one), no paywalls, no Riot logos or trademarks, no domain names using Riot marks, no games/apps using the IP without a licence or valid API key; Riot may shut a project down at any time. Required notice when shared: *"[Project] was created under Riot Games' 'Legal Jibber Jabber' policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project."* Riot's developer docs describe Data Dragon as "our way of centralizing League of Legends game data and assets ... which can be used by third-party developers" and warn that updating it "is a manual process, so it is not always updated immediately"; the files were fetched here without an API key.
- **CommunityDragon**: open-source organisation that scrapes Riot's CDN; its site carries the same Legal Jibber Jabber notice. No separate data licence is stated - the data is Riot's, so the Riot policy governs. Its docs warn that \`cdn.communitydragon.org\` will be deprecated; use \`raw.communitydragon.org\`.
- **Meraki \`lolstaticdata\`**: code is MIT (GitHub licence field). README: "If you use this data, please give a shoutout to the League of Legends Wiki and to us (Meraki)." Its champion ability data comes from the wiki.
- **League wiki** (wiki.leagueoflegends.com): page footer states CC BY-SA 3.0. Anything copied from it (descriptions, "unique" flags, notes) carries attribution and share-alike obligations - a reason to use it for review only and keep the shipped data derived from game files.

## 9. Things a valuation-model designer should know about this patch

1. **No Ornn item ids.** Masterwork upgrades are \`ItemModifier\` records (name suffix " (Masterwork)", border overlay), not items, and no SR item has \`requiredAlly\`. The wiki's own module computes the upgrade as 1000 gold of stats split across the item's upgradeable stats (seen in the wiki \`Module:OrnnGoldEfficiency\` copy another task downloaded).
2. **Tier-3 boots are quest rewards.** Seven boots (${fmtList(names((x) => x.bootsTier === 3))}) cost the same as their tier-2 parent, combine cost 0, and are locked behind the mid-lane role quest. Role quests exist as non-SR-list "items" (Quest: Top/Mid/Bot/Support/Jungle and rewards) in the bin.
3. **Level cap is not always 18.** The wiki states the default maximum level is 18 and that completing the Top Lane role quest raises it to 20; wiki item formulas already use "levels 1;9 to 20". Bin level tables hold 30+ entries. The research files model levels 1-18.
4. **Support and jungle items are packages.** World Atlas (400 g) transforms twice by earning gold and then upgrades for free into one of five items; jungle pets (450 g, cannot be sold) carry the smite/quest system. Efficiency numbers for them are not comparable with normal items.
5. **Stat block is not the whole stat line.** Ultimate haste (${stat.pseudoStats.find((p) => p.key === 'ultimateHaste').itemCount} items), basic-ability haste (Spear of Shojin), summoner-spell haste (2 boots), slow resist, adaptive force (Swiftmarch), conditional lethality/pen and stat conversions (${tax.categories.find((c) => c.id === 'stat_conversion').count} effects) live in passives.
6. **Melee/ranged splits are everywhere** (${tax.meta.totals.withMeleeRangedSplit} effects on ${new Set(tax.passives.filter((p) => p.hasMeleeRangedSplit).map((p) => p.itemId)).size} items). They are encoded three different ways in the bin: a \`mRangedMultiplier\` on the formula, a conditional formula on \`IsRangedCastRequirement\`, or paired \`Melee.../Ranged...\` constants selected by a \`StringCalculations\` entry. Per-champion valuation needs the melee flag.
7. **Ownership limits replace "unique passive" stacking rules.** Shared item groups with \`maxOwnable = 1\` (one item per group):
${limitRows}
   - plus \`Boots\` (one pair of boots) and \`DoransItems\` (one starter: Doran's items, jungle pets and the support-item line share it).

   Hash-named groups are unnamed in the CommunityDragon hash list; their membership makes the meaning obvious (\`{8b55a7b3}\` = Spellblade, \`{3fcdbdac}\` = spell shield, \`{87f1e822}\` = Thorns). Every legendary also has a self-group (one copy). Two items in the same group must not be valued as if their passives stack.
8. **Mode overrides.** ${sr.items.filter((x) => x.modeOverrides).length} SR items carry \`DataValuesModeOverride\` blocks, keyed ${[...new Set(sr.items.flatMap((x) => x.modeOverrides || []))].map((k) => (k === '{a110bc47}' ? '{a110bc47} (= hash of "BRAWL")' : k)).join(', ')}. None is keyed CLASSIC, so the base values are the SR values - but a parser that merges overrides blindly would corrupt them (e.g. Heartsteel's health-gain ratio is 0.10 on SR and 0.05 in the BRAWL override).
9. **Removed items linger.** ${exReasons[Object.keys(exReasons).find((k) => k.startsWith('not in store'))].length} items are still in the SR mode list and in ddragon with full data but \`inStore = false\` (${fmtList(exReasons[Object.keys(exReasons).find((k) => k.startsWith('not in store'))], 20)}). Filter on the store flag.
10. **Raw constants can look absurd.** Bastionbreaker's Sabotage buff lasts "25000 seconds" in both the tooltip and the data (i.e. until used). Treat durations above a few minutes as "permanent".
11. **Runaan's Hurricane is ranged-only** (\`mRequiredPurchaseIdentities = ["Ranged"]\`); elixirs and Farsight need level 9; consumables and trinkets should sit outside the efficiency ranking.

## 10. Verification

Verified (checked against a second source in this session):
- All research JSON files parse; this report is generated from them.
- **Wiki spot-check** of ${spot.meta.itemsChecked} rendered item pages across ${Object.keys(spot.meta.byClass).length} classes: ${spot.meta.checksMatching}/${spot.meta.checks} checks match, ${spot.meta.itemsAllMatch}/${spot.meta.itemsChecked} items fully (\`data/research/wiki-spotcheck.json\`). Columns are ours / wiki.

| Id | Item | Class | Cost | Sell | Stats matching | Result |
|---|---|---|---|---|---|---|
${spotTable}

- Whole-set checks: total cost equal across bin, ddragon and cdragon for ${costAgree}/${C.included} items; stat-block stats equal the wiki module on ${wikiPairs}/${allPairs} item-stat pairs (section 4 table, wiki column); SR membership consistent with the wiki mode flags (3.1).
- Passive numbers: ${cross.meta.numbersFoundInWikiText}/${cross.meta.numbersCompared} numbers extracted from the bin were found in the wiki's description of the same passive (${cross.meta.passivesFullyConfirmed}/${cross.meta.passivesCompared} passives fully). The unconfirmed remainder (\`data/research/passive-number-crosscheck.json\`) was read by hand: it is dominated by representation differences (per-tick vs per-second, formulas such as "25*0.5", wards charges, the 40% Grievous Wounds figure the wiki omits).
- Level-breakpoint semantics verified against wiki level lists (Immortal Shieldbow 400-700 from level 9, Solstice Sleigh 50-230 from level 7, Kraken Slayer 150-200).
- Champion spot values verified on the wiki templates: Karthus R, Anivia R, Kayle R cooldown, Lux Q / Annie E / Morgana Q 10 s default.

Inferred (reasoned from the data, not independently confirmed):
- The stat-id enum rows marked "likely" or "guess", and the meaning of four hash-named formula part types (level interpolation / breakpoints by named values).
- That a missing \`mCanBeSold\` means unsellable (matches the wiki for all 7 cases) and that 70% is the default sell ratio (matches ddragon for every sellable item).
- That CLASSIC-mode lists equal the ranked/normal SR shop (there is no separate ranked list in the map bin).
- Taxonomy assignments and the quantifiability grades are judgement calls.

## 11. Open questions

1. **Chainlaced Crushers / Armored Advance shield**: the bin formula gives 90 at levels 1-8 rising to 190 at level 18; the wiki says 100-200 (patch V26.03 note). Same breakpoint semantics reproduce the wiki for other items, so one of the two is wrong - needs an in-game look.
2. **Redemption cost**: game data 2300, wiki 2250 (wiki internally inconsistent). Treated as 2300.
3. **Levels 19-20** (top-lane quest): breakpoint formulas extend naturally; whether "interpolation" formulas (e.g. Hexdrinker 110-280) clamp at 18 is unknown.
4. **Ability passives and form-swap spells** are not covered by \`spellNames\`; a small hand-written map (champion -> extra spell objects) will be needed for champions whose power sits in the passive.
5. **Meraki**: if it is refreshed it could serve as a second opinion, but nothing in the pipeline should depend on it.
6. Whether the tool should show the seven transform-only items (Muramana, Seraph's Embrace, ...) as separate rows or as the "completed" state of their parent.

## 12. Files and regeneration

| Path | Content |
|---|---|
| \`data/raw/{ddragon,cdragon,meraki,wiki}/\`, \`data/raw/MANIFEST.json\` | raw snapshot + provenance (URL, version, fetch time, bytes, sha256) |
| \`data/research/sr-items.json\` | ${C.included} SR item records + exclusions |
| \`data/research/sr-items-discrepancies.json\` | ${disc.meta.count} source disagreements |
| \`data/research/passive-taxonomy.json\` | ${tax.meta.totals.categories} categories, ${tax.meta.totals.passives} classified effects |
| \`data/research/stat-keys.json\` | ${stat.meta.distinctStatBlockKeys} stat keys + ${stat.meta.distinctPseudoStats} pseudo stats, per-source reliability |
| \`data/research/champion-assessment.json\` | per-source ability/stat assessment, parsed formulas for all ${champ.counts.ddragonChampions} champions |
| \`data/research/wiki-spotcheck.json\`, \`passive-number-crosscheck.json\` | verification outputs |
| \`scripts/recon/\` | \`fetch-raw.sh\` (download), \`run-all.sh\` (rebuild everything offline), \`lib/calc.mjs\` (formula evaluator), \`lib/util.mjs\` (hash, markup, Lua-table parser) |

\`bash scripts/recon/fetch-raw.sh && bash scripts/recon/run-all.sh\` reproduces everything. The scripts only read the downloads as data; nothing fetched is executed.
`;

fs.mkdirSync(path.join(ROOT, 'docs/research'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'docs/research/data-sources.md'), md);
console.log('wrote docs/research/data-sources.md', md.length, 'chars');
