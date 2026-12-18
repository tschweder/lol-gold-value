import { data, engine, sc, item } from './h.ts';
const S = sc('mid-bruiser');
const q: [string, string[], string[]][] = [
  ['Jinx', ['Kraken Slayer', "Berserker's Greaves"], ["Runaan's Hurricane", 'Infinity Edge', 'Phantom Dancer', "Lord Dominik's Regards", 'Bloodthirster', 'Trinity Force', 'Black Cleaver', 'Sunfire Aegis']],
  ['Darius', ['Trinity Force', 'Plated Steelcaps'], ["Sterak's Gage", "Dead Man's Plate", 'Force of Nature', 'Spirit Visage', 'Black Cleaver', 'Yun Tal Wildarrows', 'Stormrazor', "Death's Dance"]],
  ['Zed', ["Youmuu's Ghostblade", 'Ionian Boots of Lucidity'], ['Edge of Night', 'Hubris', 'Voltaic Cyclosword', 'Axiom Arc', "Serylda's Grudge", 'Black Cleaver', "Lord Dominik's Regards", 'Heartsteel']],
  ['Soraka', ['Moonstone Renewer', 'Ionian Boots of Lucidity'], ['Redemption', 'Ardent Censer', "Mikael's Blessing", 'Dawncore', 'Echoes of Helia', 'Staff of Flowing Water', 'Actualizer', 'Blackfire Torch', 'Locket of the Iron Solari']],
  ['Karthus', ["Liandry's Torment", "Sorcerer's Shoes"], ["Rabadon's Deathcap", 'Malignance', "Zhonya's Hourglass", 'Morellonomicon', 'Void Staff', 'Rod of Ages', 'Kaenic Rookern']],
];
for (const [c, base, look] of q) {
  const r = engine.rankNextItems(base.map((i) => item(i).id), { scenario: S, championId: c }, { classes: ['legendary'] });
  const byGpg = [...r].sort((a: any, b: any) => b.goldPerGold - a.goldPerGold);
  console.log(`\n${c} after ${base.join(' + ')} (${r.length} candidates)`);
  for (const l of look) { const id = item(l).id; const i = r.findIndex((x: any) => x.itemId === id); const j = byGpg.findIndex((x: any) => x.itemId === id); console.log(`   ${l.padEnd(28)} rank by gold #${i + 1} (+${Math.round(r[i]?.goldGained ?? 0)} g)   rank by gold-per-gold #${j + 1} (${(r[i]?.goldPerGold ?? 0).toFixed(2)})`); }
  console.log('   top by g/g: ' + byGpg.slice(0, 8).map((x: any) => `${x.valuation.name} ${x.goldPerGold.toFixed(2)}`).join(', '));
}
