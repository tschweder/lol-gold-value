import { data, engine, sc, item } from './h.ts';
import { kitHasAllyHealOrShield } from 'packages/engine/src/effects.ts';
const S = sc('mid-bruiser');
for (const [i, look] of [['Muramana', ['Ezreal', 'Jayce', 'Ryze', 'Samira']], ['Manamune', ['Ezreal']], ["Nashor's Tooth", ['Kayle', 'Kaisa', 'Teemo', 'Katarina', 'Gwen', 'Diana']], ['Frozen Heart', ['Malphite', 'Rammus', 'Nautilus', 'Leona', 'Ornn']], ["Liandry's Torment", ['Brand', 'Zyra', 'Malzahar', 'Rumble', 'Singed', 'Teemo', 'Amumu']], ['Navori Flickerblade', ['Xayah', 'Yasuo', 'Tristana', 'Lucian']], ["Sterak's Gage", ['Darius', 'Riven', 'Aatrox', 'Sett']], ['Trinity Force', ['Camille', 'Jax', 'Irelia', 'Nasus', 'Gangplank']]] as const) {
  const users = engine.debug.referenceUsers(item(i).id, S);
  console.log(`${i} (${users.length}): ${users.join(', ')}\n    ${look.map((c: string) => `${c}: ${users.includes(c) ? 'IN #' + (users.indexOf(c) + 1) : 'not in set'}`).join('; ')}`);
}
const ench = (data.kits as any[]).filter((k) => k.archetype === 'enchanter');
console.log('\nenchanters:', ench.map((k) => `${k.id}${kitHasAllyHealOrShield(k) ? '' : '(no ally heal/shield)'}`).join(', '));
for (const i of ['Moonstone Renewer', 'Staff of Flowing Water', 'Ardent Censer', 'Redemption', 'Dawncore', 'Echoes of Helia', "Mikael's Blessing"]) {
  const it = item(i); const g = engine.valueItem(it.id, { scenario: S });
  const all = ench.filter(kitHasAllyHealOrShield).map((k) => { const v = engine.valueItem(it.id, { scenario: S, championId: k.id }); return { id: k.id, p: v.totals.passiveGold, t: v.totals.totalGold }; }).sort((a, b) => b.t - a.t);
  const mean = all.reduce((s, x) => s + x.p, 0) / all.length, med = [...all].sort((a, b) => a.p - b.p)[Math.floor(all.length / 2)].p;
  console.log(`${i}: generic passive ${Math.round(g.totals.passiveGold)} (refs ${g.referenceUsers.championIds.join(',')}) | all ${all.length} enchanters: mean ${Math.round(mean)}, median ${Math.round(med)} | ${all.map((x) => `${x.id} ${Math.round(x.p)}/${(x.t / it.cost.total * 100).toFixed(0)}%`).join(', ')}`);
}
