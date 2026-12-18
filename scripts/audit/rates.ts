import { data, engine } from './h.ts';
console.log('preset          GPO    AD    AP    AS  crit haste  leth apen% mpenF mpen% | GPO/AD GPO/AP min..max/GPO | GPE  health armor  MR | GPE/health | g per dmg | g per EHP | medO medE');
for (const S of data.scenarios) {
  const r = engine.debug.exchangeRates(S);
  const o: any = Object.fromEntries(r.offense.map((x: any) => [x.stat, x.goldPerPercent])), d: any = Object.fromEntries(r.defense.map((x: any) => [x.stat, x.goldPerPercent]));
  const vals = r.offense.map((x: any) => x.goldPerPercent);
  const f = (x: number) => x.toFixed(0).padStart(5);
  console.log(`${S.id.padEnd(14)} ${f(r.GPO)} ${f(o.attackDamage)} ${f(o.abilityPower)} ${f(o.attackSpeedPercent)} ${f(o.critChancePercent)} ${f(o.abilityHaste)} ${f(o.lethality)} ${f(o.armorPenPercent)} ${f(o.magicPenFlat)} ${f(o.magicPenPercent)} |  ${(r.GPO / o.attackDamage).toFixed(2)}   ${(r.GPO / o.abilityPower).toFixed(2)}   ${(Math.min(...vals) / r.GPO).toFixed(2)}..${(Math.max(...vals) / r.GPO).toFixed(2)} | ${f(r.GPE)} ${f(d.health)} ${f(d.armor)} ${f(d.magicResist)} |  ${(r.GPE / d.health).toFixed(2)} | ${(r.GPO * 100 / r.meanO).toFixed(2)} | ${(r.GPE * 100 / r.meanE).toFixed(2)} | ${r.meanO.toFixed(0)} ${r.meanE.toFixed(0)}`);
}
