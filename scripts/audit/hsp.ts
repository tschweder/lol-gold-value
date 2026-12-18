import { data, engine, sc } from './h.ts';
const S = sc('mid-bruiser');
const el = (data.kits as any[]).map((k) => ({ id: k.id, e: engine.championProfile(k.id, S).statFit.healShieldPowerPercent.elasticity })).sort((a, b) => b.e - a.e);
const max = el[0].e; const users = el.filter((x) => x.e > 0.02 * max);
console.log('HSP offense users:', users.length, 'top quarter:', Math.ceil(users.length * 0.25), users.slice(0, 8).map((x) => `${x.id} ${x.e.toFixed(3)}`).join(', '));
for (const p of ['mid-bruiser', 'mid-tank', 'late-tank', 'early-squishy']) { const S2 = sc(p); const pr = engine.championProfile('Soraka', S2); console.log(p, 'Soraka AP', pr.statFit.abilityPower.fit.toFixed(2), 'haste', pr.statFit.abilityHaste.fit.toFixed(2), 'HSP', pr.statFit.healShieldPowerPercent.fit.toFixed(2), '| Lulu AP', engine.championProfile('Lulu', S2).statFit.abilityPower.fit.toFixed(2), '| Janna HSP', engine.championProfile('Janna', S2).statFit.healShieldPowerPercent.fit.toFixed(2), '| Moonstone on Soraka', (engine.valueItem(6617, { scenario: S2, championId: 'Soraka' }).totals.efficiency * 100).toFixed(0) + '%'); }
