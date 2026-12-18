import { data, engine, sc } from './h.ts';
import { ratioWeights } from 'packages/engine/src/loadout.ts';
const S = sc('mid-bruiser');
const rates = engine.debug.exchangeRates(S);
const groups: Record<string, string[]> = {};
const os: any[] = [];
for (const k of data.kits as any[]) {
  const lo = engine.debug.loadout(k.id, S);
  const w = ratioWeights(k);
  (groups[`${k.archetype}/${lo.variant}`] ??= []).push(`${k.id}${k.adaptive === 'magic' ? '(m)' : ''}`);
  os.push({ id: k.id, a: k.archetype, v: lo.variant, O: lo.O, E: lo.E, energy: k.resource });
}
for (const [g, l] of Object.entries(groups)) console.log(`\n${g} (${l.length}): ${l.join(', ')}`);
os.sort((a, b) => b.O - a.O);
console.log('\nmedian O', rates.meanO.toFixed(0));
console.log('TOP O:', os.slice(0, 25).map((x) => `${x.id} ${x.O.toFixed(0)} (${x.a}/${x.v})`).join(', '));
console.log('BOTTOM O:', os.slice(-25).map((x) => `${x.id} ${x.O.toFixed(0)} (${x.a}/${x.v})`).join(', '));
console.log('energy/other resources:', os.filter((x) => !['Mana', 'None'].includes(x.energy)).map((x) => `${x.id}:${x.energy}`).join(', '));
