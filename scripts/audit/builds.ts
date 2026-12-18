import { data, engine, sc, item } from './h.ts';
const B: Record<string, Record<string, string[]>> = {
  Jinx: {
    'A Kraken/Runaan/IE/LDR': ['Kraken Slayer', "Runaan's Hurricane", 'Infinity Edge', "Lord Dominik's Regards", "Berserker's Greaves"],
    'B YunTal/IE/Runaan/LDR': ['Yun Tal Wildarrows', 'Infinity Edge', "Runaan's Hurricane", "Lord Dominik's Regards", "Berserker's Greaves"],
    'C Stormrazor/PD/IE/BT': ['Stormrazor', 'Phantom Dancer', 'Infinity Edge', 'Bloodthirster', "Berserker's Greaves"],
    'WRONG full AP': ["Rabadon's Deathcap", "Luden's Echo", 'Void Staff', 'Shadowflame', "Sorcerer's Shoes"],
    'WRONG tank': ['Sunfire Aegis', 'Thornmail', 'Kaenic Rookern', "Jak'Sho, The Protean", 'Plated Steelcaps'],
  },
  Karthus: {
    'A Liandry/Malig/Rabadon/Void': ["Liandry's Torment", 'Malignance', "Rabadon's Deathcap", 'Void Staff', "Sorcerer's Shoes"],
    'B Blackfire/Liandry/Zhonya/Rabadon': ['Blackfire Torch', "Liandry's Torment", "Zhonya's Hourglass", "Rabadon's Deathcap", "Sorcerer's Shoes"],
    'C Malig/Shadowflame/Rabadon/Crypt': ['Malignance', 'Shadowflame', "Rabadon's Deathcap", 'Cryptbloom', "Sorcerer's Shoes"],
    'WRONG crit AD': ['Kraken Slayer', 'Infinity Edge', 'Phantom Dancer', 'Bloodthirster', "Berserker's Greaves"],
  },
  Darius: {
    'A Trinity/Sterak/DMP/FoN': ['Trinity Force', "Sterak's Gage", "Dead Man's Plate", 'Force of Nature', 'Plated Steelcaps'],
    'B Stride/Sterak/BC/Thornmail': ['Stridebreaker', "Sterak's Gage", 'Black Cleaver', 'Thornmail', "Mercury's Treads"],
    'C BC/Sterak/Visage/Randuin': ['Black Cleaver', "Sterak's Gage", 'Spirit Visage', "Randuin's Omen", 'Plated Steelcaps'],
    'WRONG full AP': ["Rabadon's Deathcap", "Luden's Echo", 'Void Staff', 'Shadowflame', "Sorcerer's Shoes"],
  },
  Zed: {
    'A Youmuu/EoN/Serylda/BC': ["Youmuu's Ghostblade", 'Edge of Night', "Serylda's Grudge", 'Hubris', 'Ionian Boots of Lucidity'],
    'B Eclipse/Profane/Serylda/EoN': ['Eclipse', 'Profane Hydra', "Serylda's Grudge", 'Edge of Night', 'Ionian Boots of Lucidity'],
    'C Hubris/Voltaic/Axiom/Serylda': ['Hubris', 'Voltaic Cyclosword', 'Axiom Arc', "Serylda's Grudge", 'Ionian Boots of Lucidity'],
    'WRONG tank': ['Heartsteel', "Warmog's Armor", 'Thornmail', 'Spirit Visage', 'Plated Steelcaps'],
    'WRONG enchanter': ['Moonstone Renewer', 'Redemption', 'Ardent Censer', 'Dawncore', 'Ionian Boots of Lucidity'],
  },
  Soraka: {
    'A Moonstone/Redemption/Ardent/Dawncore': ['Moonstone Renewer', 'Redemption', 'Ardent Censer', 'Dawncore', 'Ionian Boots of Lucidity'],
    'B Helia/Moonstone/SoFW/Mikael': ['Echoes of Helia', 'Moonstone Renewer', 'Staff of Flowing Water', "Mikael's Blessing", 'Ionian Boots of Lucidity'],
    'C Redemption/SoFW/Dawncore/Locket': ['Redemption', 'Staff of Flowing Water', 'Dawncore', 'Locket of the Iron Solari', 'Ionian Boots of Lucidity'],
    'WRONG crit AD': ['Kraken Slayer', 'Infinity Edge', 'Phantom Dancer', 'Bloodthirster', "Berserker's Greaves"],
    'WRONG full AP mage': ["Rabadon's Deathcap", "Luden's Echo", 'Void Staff', 'Shadowflame', "Sorcerer's Shoes"],
  },
  Ornn: {
    'A Sunfire/Thornmail/Rookern/JakSho': ['Sunfire Aegis', 'Thornmail', 'Kaenic Rookern', "Jak'Sho, The Protean", 'Plated Steelcaps'],
    'B Heartsteel/Sunfire/FoN/Randuin': ['Heartsteel', 'Sunfire Aegis', 'Force of Nature', "Randuin's Omen", "Mercury's Treads"],
    'C FrozenHeart/Abyssal/Thornmail/Despair': ['Frozen Heart', 'Abyssal Mask', 'Thornmail', 'Unending Despair', 'Plated Steelcaps'],
    'WRONG crit AD': ['Kraken Slayer', 'Infinity Edge', 'Phantom Dancer', 'Bloodthirster', "Berserker's Greaves"],
    'WRONG full AP': ["Rabadon's Deathcap", "Luden's Echo", 'Void Staff', 'Shadowflame', "Sorcerer's Shoes"],
  },
};
const presets = process.argv.slice(2).length ? process.argv.slice(2) : ['late-bruiser'];
for (const p of presets) {
  const S = sc(p);
  console.log(`\n===== preset ${p} (baseline ${S.baselineGold})`);
  for (const [champ, builds] of Object.entries(B)) {
    console.log(`\n${champ}`);
    for (const [name, items] of Object.entries(builds)) {
      const ids = items.map((i) => item(i).id);
      const v = engine.valueBuild(ids, { scenario: S, championId: champ });
      const g = engine.valueBuild(ids, { scenario: S });
      const stat = v.items.reduce((s: number, i: any) => s + i.totals.statGold, 0), pas = v.items.reduce((s: number, i: any) => s + i.totals.passiveGold, 0);
      console.log(`  ${name.padEnd(40)} cost ${v.totals.cost}  value ${Math.round(v.totals.totalGold).toString().padStart(6)} (stats ${Math.round(stat)}, passives ${Math.round(pas)})  eff ${(v.totals.efficiency * 100).toFixed(0)}%   generic ${(g.totals.totalGold / g.totals.cost * 100).toFixed(0)}%  | per item: ${v.items.map((i: any) => `${i.name.split(' ')[0].slice(0, 9)} ${(i.totals.efficiency * 100).toFixed(0)}`).join(', ')}${v.warnings.length ? '  !' + v.warnings.length : ''}`);
    }
  }
}
