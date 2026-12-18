import { data, engine, sc } from './h.ts';
for (const p of ['mid-bruiser', 'early-bruiser', 'late-bruiser']) {
  const S = sc(p); const rat: number[] = []; const worst: any[] = [];
  for (const it of data.items as any[]) { if (it.class !== 'legendary' || !it.rankable) continue;
    const users = engine.debug.referenceUsers(it.id, S).slice(0, 6);
    for (const u of users) { const a = engine.valueItem(it.id, { scenario: S, championId: u }).totals.efficiency, b = engine.valueBuild([it.id], { scenario: S, championId: u }).totals.efficiency; rat.push(a / b); worst.push([it.name, u, a, b]); } }
  rat.sort((x, y) => x - y); worst.sort((x, y) => (y[2] - y[3]) - (x[2] - x[3]));
  const q = (f: number) => rat[Math.floor(f * (rat.length - 1))];
  console.log(`${p}: n=${rat.length} item-page ÷ one-item-build efficiency: min ${q(0).toFixed(2)} p10 ${q(0.1).toFixed(2)} median ${q(0.5).toFixed(2)} p90 ${q(0.9).toFixed(2)} max ${q(1).toFixed(2)}; share >1.10: ${(100 * rat.filter((x) => x > 1.1).length / rat.length).toFixed(0)}%`);
  console.log('   largest gaps: ' + worst.slice(0, 6).map((w) => `${w[0]} on ${w[1]}: ${(w[2] * 100).toFixed(0)}% vs ${(w[3] * 100).toFixed(0)}%`).join('; '));
}
