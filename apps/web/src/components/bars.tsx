import { clamp, cx, fmtPct, toneOf } from '@/lib/format';

/**
 * Efficiency bullet bar, read against a PAR: the tick in the middle is the par
 * (the median of the item's class; 100 % only when a class has no median), and
 * the bar spans 0 to twice that. Solid gold = value from raw stats, hatched
 * teal = value from passives. A passive that is a net cost shortens the bar.
 */
export function BulletBar({ stat, total, cost, par, parLabel, className }: { stat: number; total: number; cost: number; par?: number | null; parLabel?: string; className?: string }) {
  if (cost <= 0) return <span className={cx('bullet bullet--na', className)} aria-hidden />;
  const p = par && par > 0 ? par : 1;
  const scale = (ratio: number) => clamp(ratio / (2 * p), 0, 1) * 100;
  const t = scale(Math.max(0, total) / cost);
  const s = Math.min(scale(Math.max(0, stat) / cost), t);
  const over = total / cost > 2 * p;
  return (
    <span className={cx('bullet', over && 'bullet--overflow', !par && 'bullet--nopar', className)} role="img"
      aria-label={`${fmtPct(total / cost)} efficient (${fmtPct(stat / cost)} from stats, ${fmtPct((total - stat) / cost)} from passives); ${parLabel ?? (par ? `par ${fmtPct(p)}` : 'tick at 100%')}`}
      title={parLabel ?? (par ? `Tick: class median ${fmtPct(p)}` : 'Tick: 100%')}>
      <span className="bullet__stat" style={{ width: `${s}%` }} />
      <span className="bullet__passive" style={{ left: `${s}%`, width: `${Math.max(0, t - s)}%` }} />
      <span className="bullet__par" />
    </span>
  );
}

/** Wide value bar: solid stats + hatched passives, with a marker at the gold spent. */
export function ValueBar({ stat, passive, cost, className, compareTotal, parGold, parLabel, champDelta }: {
  stat: number; passive: number; cost: number; className?: string; compareTotal?: number; parGold?: number | null; parLabel?: string;
  /** With a champion: `stat` and `passive` are the typical buyer's figures and this is what the champion adds (+) or loses (−) on top. */
  champDelta?: number;
}) {
  const generic = stat + passive;
  const total = generic + (champDelta ?? 0);
  if (passive < 0) { stat = Math.max(0, generic); passive = 0; } // a net-cost passive shortens the bar
  const max = Math.max(cost, total, generic, compareTotal ?? 0, parGold ?? 0, 1) * 1.06;
  const pc = (v: number) => `${clamp((v / max) * 100, 0, 100)}%`;
  const d = champDelta ?? 0;
  return (
    <div className={cx('vbar', className)} role="img" aria-label={`Value ${Math.round(total)} gold (${Math.round(stat)} from stats, ${Math.round(passive)} from passives${champDelta !== undefined ? `, ${Math.round(d)} champion-specific` : ''}) against ${Math.round(cost)} gold spent`}>
      <div className="vbar__track">
        <span className="vbar__stat" style={{ width: pc(stat) }} />
        <span className="vbar__passive" style={{ left: pc(stat), width: pc(passive) }} />
        {d > 0.5 && <span className="vbar__gain" style={{ left: pc(generic), width: pc(d) }} />}
        {d < -0.5 && <span className="vbar__loss" style={{ left: pc(total), width: pc(-d) }} />}
        {compareTotal !== undefined && <span className="vbar__cmp" style={{ left: pc(compareTotal) }} title="Pinned build" />}
        {parGold != null && parGold > 0 && <span className="vbar__par" style={{ left: pc(parGold) }} title={parLabel} />}
        {cost > 0 && <span className="vbar__cost" style={{ left: pc(cost) }}><span className="vbar__cost-label">spent</span></span>}
      </div>
    </div>
  );
}

/** Diverging bar around a centre par line: right = worth more for this champion, left = worth less. */
export function DivergingBar({ fit, className }: { fit: number; className?: string }) {
  const tone = toneOf(fit);
  // Linear and symmetric: the left half is ×0–×1, the right half ×1–×2 (anything above is clipped).
  const d = clamp(fit - 1, -1, 1);
  const w = Math.abs(d) * 50;
  return (
    <span className={cx('diverge', `diverge--${tone}`, className)} role="img" aria-label={`weight ×${fit.toFixed(2)}, ${tone === 'par' ? 'at par' : tone === 'over' ? 'above par' : 'below par'}`}>
      <span className="diverge__fill" style={d < 0 ? { right: '50%', width: `${w}%` } : { left: '50%', width: `${w}%` }} />
      <span className="diverge__par" />
    </span>
  );
}

/** Horizontal share bar with labelled segments (offense by source). */
export function ShareBar({ parts }: { parts: { key: string; label: string; value: number }[] }) {
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0) || 1;
  return (
    <div className="share" role="img" aria-label={parts.map((p) => `${p.label} ${Math.round((p.value / total) * 100)}%`).join(', ')}>
      {parts.filter((p) => p.value > 0).map((p) => (
        <span key={p.key} className={cx('share__seg', `share__seg--${p.key}`)} style={{ width: `${(p.value / total) * 100}%` }} title={`${p.label} ${Math.round((p.value / total) * 100)}%`}>
          {(p.value / total) > 0.07 && <span className="share__label">{p.label}</span>}
        </span>
      ))}
    </div>
  );
}
