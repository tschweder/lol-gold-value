import { data, engine } from './h.ts';
const bad: string[] = []; const counts: Record<string, number> = {};
const note = (k: string, msg: string) => { counts[k] = (counts[k] ?? 0) + 1; if (counts[k] <= 25) bad.push(`[${k}] ${msg}`); };
const hi: any[] = [], lo: any[] = [];
let n = 0; const t0 = Date.now();
for (const S of data.scenarios) {
  for (const champ of [undefined, ...data.kits.map((k: any) => k.id)]) {
    const rows = engine.tableRows({ scenario: S, championId: champ });
    for (const v of rows) {
      n++;
      const it = data.items.find((i: any) => i.id === v.itemId)!;
      const t = v.totals;
      for (const [k, x] of Object.entries(t)) { if (typeof x === 'number' && !Number.isFinite(x)) note('nonfinite-total', `${S.id} ${champ} ${v.name} ${k}=${x}`); }
      for (const l of v.stats) { if (!Number.isFinite(l.gold) || !Number.isFinite(l.fit)) note('nonfinite-stat', `${S.id} ${champ} ${v.name} ${l.stat}`); if (l.fit < 0 || l.fit > 2.5 + 1e-9) note('fit-range', `${S.id} ${champ} ${v.name} ${l.stat} fit=${l.fit}`); if (l.gold < -1e-9) note('neg-stat', `${S.id} ${champ} ${v.name} ${l.stat} ${l.gold}`); }
      for (const e of v.effects) {
        if (!Number.isFinite(e.gold) || !Number.isFinite(e.fit) || !Number.isFinite(e.genericGold)) note('nonfinite-effect', `${S.id} ${champ} ${v.name} ${e.effectId} gold=${e.gold} fit=${e.fit}`);
        if (e.gold < -1e-9 && !e.isCost) note('neg-effect', `${S.id} ${champ} ${v.name} ${e.effectId} ${e.gold}`);
        if (e.gold > 1e-9 && e.isCost) note('pos-cost', `${S.id} ${champ} ${v.name} ${e.effectId} ${e.gold}`);
        if (e.fit >= 99) note('effect-fit-99', `${S.id} ${champ} ${v.name} ${e.effectId} gold=${e.gold} generic=${e.genericGold}`);
      }
      if ((it as any).rankable && t.efficiency !== null) {
        if (t.efficiency > 4) { note('eff>400', `${S.id} ${champ} ${v.name} ${(t.efficiency * 100).toFixed(0)}%`); }
        if (t.efficiency < 0.2) { note('eff<20', `${S.id} ${champ} ${v.name} ${(t.efficiency * 100).toFixed(0)}%`); }
        if (!champ) { if (t.efficiency > 2) hi.push([S.id, v.name, t.efficiency]); if (t.efficiency < 0.6) lo.push([S.id, v.name, t.efficiency]); }
      }
    }
  }
  // profiles
  for (const k of data.kits) {
    const p = engine.championProfile(k.id, S);
    for (const [s, f] of Object.entries<any>(p.statFit)) { if (!Number.isFinite(f.fit) || f.fit < 0 || f.fit > 2.5) note('profile-fit', `${S.id} ${k.id} ${s} ${f.fit}`); if (!Number.isFinite(f.unclamped)) note('profile-unclamped-nan', `${S.id} ${k.id} ${s}`); }
    if (!Number.isFinite(p.offense.total) || !Number.isFinite(p.effectiveHealth)) note('profile-nan', `${S.id} ${k.id}`);
  }
}
console.log('rows', n, 'ms', Date.now() - t0);
console.log(counts);
console.log(bad.join('\n'));
console.log('generic >200%:', hi.map((x) => `${x[0]} ${x[1]} ${(x[2] * 100).toFixed(0)}%`).join('; '));
console.log('generic <60%:', lo.map((x) => `${x[0]} ${x[1]} ${(x[2] * 100).toFixed(0)}%`).join('; '));
