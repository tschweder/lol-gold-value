import { data, engine, sc } from './h.ts';
import { STAT_LABELS } from 'packages/engine/src/index.ts';
const S = sc('mid-bruiser');
const sv: any = (data.statValues as any);
const labelToStat: Record<string, string> = {}; for (const [k, l] of Object.entries<any>(STAT_LABELS)) labelToStat[l] = k;
const rows: any[] = [];
for (const it of data.items as any[]) {
  const m: any = data.models.find((x: any) => x.itemId === it.id);
  const g = engine.valueItem(it.id, { scenario: S });
  for (const p of m.passives) for (const ef of p.effects) {
    if (!(ef.type === 'stat' || ef.type === 'statAmp') || (ef.beneficiary && ef.beneficiary !== 'self') || ef.combatOnly) continue;
    const ge = g.effects.find((e: any) => e.effectId === ef.id && e.passiveRef === p.ref);
    if (!ge || ge.genericGold < 1) continue;
    // average wiki-price value over reference users
    let wikiSum = 0, n = 0, priced = true;
    for (const u of g.referenceUsers.championIds) {
      const v = engine.valueItem(it.id, { scenario: S, championId: u });
      const e = v.effects.find((e: any) => e.effectId === ef.id && e.passiveRef === p.ref);
      let w = 0;
      for (const s of e.steps) { const mm = /^(.*) granted$/.exec(s.label); if (mm) { const st = labelToStat[mm[1]]; const pr = sv[st]; if (!pr || pr.source !== 'wiki-anchor' || (pr.pricing ?? 'fixed') !== 'fixed') priced = false; else w += Number(s.value) * pr.goldPerPoint; } }
      wikiSum += w; n++;
    }
    if (!priced || !n) continue;
    const wiki = wikiSum / n;
    rows.push({ item: it.name, ef: ef.id, grade: ef.grade, generic: ge.genericGold, wiki, ratio: ge.genericGold / wiki, cost: it.cost.total });
  }
}
rows.sort((a, b) => a.ratio - b.ratio);
for (const r of rows) console.log(`${r.item.padEnd(26)} ${r.ef.padEnd(22)} [${r.grade}] generic ${Math.round(r.generic).toString().padStart(5)} g vs wiki-priced ${Math.round(r.wiki).toString().padStart(5)} g  ratio ${r.ratio.toFixed(2)}  (Δ ${(100 * (r.generic - r.wiki) / r.cost).toFixed(0)} pts of efficiency)`);
