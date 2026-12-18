import { data, engine, sc } from './h.ts';
import { rotate } from 'packages/engine/src/rotation.ts';
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
// class medians per preset (rankable only)
for (const S of data.scenarios) {
  const rows = engine.tableRows({ scenario: S }); const by: any = {};
  for (const v of rows) { const it: any = data.items.find((i: any) => i.id === v.itemId); if (!it.rankable || v.totals.efficiency === null) continue; (by[it.class] ??= []).push(v.totals.efficiency); }
  console.log(`${S.id.padEnd(14)} ` + ['legendary', 'epic', 'boots', 'starter', 'basic', 'consumable'].map((c) => `${c} med ${(med(by[c]) * 100).toFixed(0)}% [${(Math.min(...by[c]) * 100).toFixed(0)}..${(Math.max(...by[c]) * 100).toFixed(0)}] n=${by[c].length}`).join(' | '));
}
const S = sc('mid-bruiser');
const kits = data.kits as any[];
const profs = kits.map((k) => ({ k, p: engine.championProfile(k.id, S) }));
const manaUsers = profs.filter((x) => x.k.usesMana);
console.log('\nmana users', manaUsers.length, 'unclamped>0:', manaUsers.filter((x) => x.p.statFit.mana.unclamped > 1e-6).length, ' fit exactly 0.5:', manaUsers.filter((x) => Math.abs(x.p.statFit.mana.fit - 0.5) < 1e-9).length, ' above 0.5:', manaUsers.filter((x) => x.p.statFit.mana.fit > 0.5 + 1e-9).map((x) => `${x.k.id} ${x.p.statFit.mana.fit.toFixed(2)}`).join(', '));
console.log('unclamped>0.02 (gain anything):', manaUsers.filter((x) => x.p.statFit.mana.unclamped > 0.02).length, manaUsers.filter((x) => x.p.statFit.mana.unclamped > 0.02).map((x) => `${x.k.id} ${x.p.statFit.mana.unclamped.toFixed(2)}`).join(', '));
const allyFit = (s: string) => kits.reduce((t, k) => t + Math.min(1, engine.championProfile(k.id, S).statFit[s].fit), 0) / kits.length;
console.log('allyFit:', ['attackSpeedPercent', 'attackDamage', 'abilityPower', 'abilityHaste', 'onHitDamage', 'health', 'armor', 'magicResist', 'mana', 'moveSpeedPercent', 'healShieldPowerPercent', 'critChancePercent'].map((s) => `${s} ${allyFit(s).toFixed(2)}`).join(', '));
// damage shares
const sh: any = { attacks: 0, physical: 0, magic: 0, ultimate: 0, true: 0 };
for (const k of kits) { const lo = engine.debug.loadout(k.id, S); const r = lo.rotation; const tot = Math.max(r.damage, 1e-9); for (const c of r.components) { if (c.kind === 'attack') sh.attacks += c.dealt / tot; if (c.damageType === 'physical') sh.physical += c.dealt / tot; else if (c.damageType === 'magic') sh.magic += c.dealt / tot; else sh.true += c.dealt / tot; if (c.isUltimate) sh.ultimate += c.dealt / tot; } }
console.log('ally damage shares:', Object.entries(sh).map(([k, v]: any) => `${k} ${(100 * v / kits.length).toFixed(0)}%`).join(', '));
console.log('hints:', (data.models as any[]).filter((m) => m.referenceUsers).length, 'utilityShare ults:', kits.filter((k) => k.abilities.R.utilityShare).length, 'usesMana:', kits.filter((k) => k.usesMana).length, 'not rankable:', (data.items as any[]).filter((i) => !i.rankable).length, 'transformOf:', (data.items as any[]).filter((i) => i.transformOf).map((i) => i.name).join(', '));
console.log('items with wiki row?', (data.items as any[]).length);
// clamp counts per preset
for (const S2 of data.scenarios) { const cl: string[] = []; for (const k of kits) { const p = engine.championProfile(k.id, S2); for (const [s, f] of Object.entries<any>(p.statFit)) if (f.unclamped > 2.5) cl.push(`${k.id}.${s}=${f.unclamped.toFixed(1)}`); } console.log(`${S2.id}: clamped ${cl.length}: ${cl.slice(0, 14).join(', ')}`); }
// Karthus/Anivia ult haste all presets
console.log(data.scenarios.map((S2: any) => `${S2.id}: K ${engine.championProfile('Karthus', S2).statFit.ultimateHaste.fit.toFixed(2)} A ${engine.championProfile('Anivia', S2).statFit.ultimateHaste.fit.toFixed(2)}`).join(' | '));
