import { data, engine, sc } from './h.ts';
const S = sc(process.argv[2] ?? 'mid-bruiser');
const profs = data.kits.map((k: any) => ({ k, p: engine.championProfile(k.id, S) }));
const show = (stat: string, n = 14) => {
  const l = profs.map((x: any) => ({ id: x.k.id, f: x.p.statFit[stat].fit, u: x.p.statFit[stat].unclamped })).sort((a: any, b: any) => b.u - a.u);
  console.log(`\n${stat}: TOP ${l.slice(0, n).map((x: any) => `${x.id} ${x.u.toFixed(2)}`).join(', ')}`);
  console.log(`   BOTTOM ${l.slice(-n).map((x: any) => `${x.id} ${x.u.toFixed(2)}`).join(', ')}`);
  console.log(`   clamped at 2.5: ${l.filter((x: any) => x.u > 2.5).length}; median ${l[Math.floor(l.length / 2)].u.toFixed(2)}`);
};
for (const s of ['ultimateHaste', 'attackDamage', 'abilityPower', 'attackSpeedPercent', 'critChancePercent', 'abilityHaste', 'health', 'armor', 'magicResist', 'healShieldPowerPercent', 'lethality', 'onHitDamage', 'mana', 'omnivampPercent', 'lifeStealPercent', 'magicPenFlat']) show(s);
// checks
const bad: string[] = [];
for (const { k, p } of profs as any[]) {
  if (!k.usesMana && (p.statFit.mana.fit !== 0 || p.statFit.baseManaRegenPercent.fit !== 0)) bad.push(`${k.id} manaless but mana fit ${p.statFit.mana.fit}`);
  if (k.usesMana && p.statFit.mana.fit < 0.5) bad.push(`${k.id} mana < floor`);
}
console.log('\nmana checks:', bad.length ? bad.join('; ') : 'ok', '| manaless count', (profs as any[]).filter((x) => !x.k.usesMana).length);
console.log('archetypes:', JSON.stringify((profs as any[]).reduce((m: any, x) => { m[x.k.archetype] = (m[x.k.archetype] ?? 0) + 1; return m; }, {})));
console.log('parseQuality:', JSON.stringify((profs as any[]).reduce((m: any, x) => { m[x.k.parseQuality] = (m[x.k.parseQuality] ?? 0) + 1; return m; }, {})));
