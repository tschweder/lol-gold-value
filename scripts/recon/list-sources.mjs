#!/usr/bin/env node
// Prints "relative/path<TAB>url" for every file of the raw snapshot.
// Used by fetch-raw.sh (download list) and make-manifest.mjs (provenance).
// The per-champion entries are derived from two index files, so run it again
// after those have been downloaded (fetch-raw.sh does this in two passes).
import fs from 'node:fs';
import path from 'node:path';
import { RAW } from './lib/util.mjs';

export const DDRAGON_VERSION = process.env.DDRAGON_VERSION || '16.23.1';
const DD = `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VERSION}/data/en_US`;
const CD = 'https://raw.communitydragon.org/latest';
const CDV1 = `${CD}/plugins/rcp-be-lol-game-data/global/default/v1`;
const MK = 'https://cdn.merakianalytics.com/riot/lol/resources/latest/en-US';
const WIKI = 'https://wiki.leagueoflegends.com/en-us';

// Wiki pages fetched for spot checks: [item id, page name]
export const WIKI_ITEM_PAGES = [
  [1036, 'Long_Sword'], [1038, 'B._F._Sword'], [3057, 'Sheen'], [3134, 'Serrated_Dirk'], [3089, "Rabadon's_Deathcap"], [3031, 'Infinity_Edge'],
  [2520, 'Bastionbreaker'], [3157, "Zhonya's_Hourglass"], [3078, 'Trinity_Force'], [3107, 'Redemption'], [2512, 'Fiendhunter_Bolts'], [3084, 'Heartsteel'],
  [1001, 'Boots'], [3111, "Mercury's_Treads"], [3168, 'Immortal_Path'], [3170, 'Swiftmarch'], [1055, "Doran's_Blade"], [3070, 'Tear_of_the_Goddess'],
  [1101, 'Scorchclaw_Pup'], [2003, 'Health_Potion'], [2140, 'Elixir_of_Wrath'], [3340, 'Stealth_Ward'], [3865, 'World_Atlas'], [3877, 'Bloodsong'],
  [3042, 'Muramana'], [3009, 'Boots_of_Swiftness'], [6657, 'Rod_of_Ages'], [3046, 'Phantom_Dancer'],
];
const WIKI_ABILITIES = ['Karthus/Requiem', 'Anivia/Glacial_Storm', 'Lux/Light_Binding', 'Annie/Molten_Shield', 'Kayle/Divine_Judgment', 'Morgana/Dark_Binding'];

export function listSources() {
  const out = [
    ['ddragon/versions.json', 'https://ddragon.leagueoflegends.com/api/versions.json'],
    ['ddragon/realm-euw.json', 'https://ddragon.leagueoflegends.com/realms/euw.json'],
    ['ddragon/item.json', `${DD}/item.json`],
    ['ddragon/champion.json', `${DD}/champion.json`],
    ['ddragon/championFull.json', `${DD}/championFull.json`],
    ['ddragon/map.json', `${DD}/map.json`],
    ['ddragon/summoner.json', `${DD}/summoner.json`],
    ['ddragon/runesReforged.json', `${DD}/runesReforged.json`],
    ['ddragon/champion/Karthus.json', `${DD}/champion/Karthus.json`],
    ['ddragon/champion/Anivia.json', `${DD}/champion/Anivia.json`],
    ['cdragon/content-metadata.json', `${CD}/content-metadata.json`],
    ['cdragon/items.json', `${CDV1}/items.json`],
    ['cdragon/champion-summary.json', `${CDV1}/champion-summary.json`],
    ['cdragon/maps.json', `${CDV1}/maps.json`],
    ['cdragon/items.cdtb.bin.json', `${CD}/game/items.cdtb.bin.json`],
    ['cdragon/lol.stringtable.json', `${CD}/game/en_us/data/menu/en_us/lol.stringtable.json`],
    ['cdragon/map11.bin.json', `${CD}/game/data/maps/shipping/map11/map11.bin.json`],
    ['cdragon/maps-common.bin.json', `${CD}/game/data/maps/shipping/common/common.bin.json`],
    ['meraki/items.json', `${MK}/items.json`],
    ['meraki/champions.json', `${MK}/champions.json`],
    ['wiki/ItemData.lua', `${WIKI}/Module:ItemData/data?action=raw`],
    ['wiki/ChampionData.lua', `${WIKI}/Module:ChampionData/data?action=raw`],
  ];
  for (const a of WIKI_ABILITIES) out.push([`wiki/abilities/${a.replace('/', '_')}.wikitext`, `${WIKI}/Template:Data_${a}?action=raw`]);
  for (const [id, page] of WIKI_ITEM_PAGES) out.push([`wiki/pages/${id}.html`, `${WIKI}/${encodeURIComponent(page).replace(/'/g, '%27')}`]);
  const summary = path.join(RAW, 'cdragon/champion-summary.json');
  if (fs.existsSync(summary)) for (const c of JSON.parse(fs.readFileSync(summary, 'utf8'))) if (c.id > 0) out.push([`cdragon/champions/${c.id}.json`, `${CDV1}/champions/${c.id}.json`]);
  const champs = path.join(RAW, 'ddragon/champion.json');
  if (fs.existsSync(champs))
    for (const key of Object.keys(JSON.parse(fs.readFileSync(champs, 'utf8')).data)) {
      const a = key.toLowerCase();
      out.push([`cdragon/characters/${a}.bin.json`, `${CD}/game/data/characters/${a}/${a}.bin.json`]);
    }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) for (const [p, u] of listSources()) console.log(`${p}\t${u}`);
