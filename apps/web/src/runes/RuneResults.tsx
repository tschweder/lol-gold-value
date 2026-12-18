/** Workbench · Value: the page's runes with their gold equivalent (free: not part of the efficiency) and rune tunables. */
import type { BuildValuation } from '@/engine';
import { useApp, useCtx } from '@/state/app';
import { useQuery } from '@/state/url';
import { Gold, GradeBadge, SectionLabel } from '@/components/ui';
import { TunableRow } from '@/components/ItemDetail';
import { cx } from '@/lib/format';
import { RuneIcon } from './RuneEditor';
import './runes.css';

export function RunesSection({ bv }: { bv: BuildValuation }) {
  const { view } = useApp();
  const ctx = useCtx();
  const { set } = useQuery();
  if (!view.runes) return null;
  if (!ctx.runes) return <><SectionLabel>Runes</SectionLabel><p className="muted small" data-testid="runes-generic-results">No runes in generic mode — pick a champion to count a rune page.</p></>;
  const runes = bv.runes ?? [];
  const total = bv.totals.runeGold ?? runes.reduce((s, r) => s + r.gold, 0);
  const modelled = (id: number) => view.runeModelById.get(id)?.effects?.some((e) => e.type !== 'ignored');
  const tun = runes.filter((r, i) => runes.findIndex((x) => x.runeId === r.runeId) === i).flatMap((r) => {
    const model = view.runeModelById.get(r.runeId);
    const used = new Set(r.lines.flatMap((l) => l.tunablesUsed));
    return Object.entries(model?.tunables ?? {}).filter(([k]) => used.has(k)).map(([k, t]) => ({ r, key: k, t, value: ctx.runeTunables[r.runeId]?.[k] ?? t.default }));
  });
  return (
    <section className="rresults" aria-label="Runes" data-testid="rune-results">
      <SectionLabel aside={<><Gold value={total} /> free</>}>Runes</SectionLabel>
      <p className="rfree"><span className="tag" data-testid="rune-free">free — not part of efficiency</span><span>What each rune of the page is worth in gold in this build. Runes cost nothing, so this is shown beside the items; the item values above are already computed with the page.</span></p>
      {ctx.runes.source === 'none' || !runes.length ? <p className="muted small">{ctx.runes.source === 'none' ? 'No runes on this build (the “No runes” page).' : 'This page’s runes add nothing the model counts here.'}</p> : (
        <table className="ledger rtable">
          <thead><tr><th scope="col">Rune</th><th scope="col">Counted as</th><th scope="col" className="r">Gold equivalent</th></tr></thead>
          <tbody>
            {runes.map((r, i) => (
              <tr key={`${r.runeId}-${i}`} data-testid="rune-row" data-rune={r.runeId} className={cx(Math.abs(r.gold) < 0.5 && 'is-par')}>
                <th scope="row"><span className="rname"><RuneIcon id={r.runeId} size={26} /><span>{r.name}</span></span></th>
                <td className="rlines">{!modelled(r.runeId) ? <span className="faint">not encoded yet — counts nothing until its model lands</span> : r.lines.length ? r.lines.map((l, i) => <span key={i} className="rline">{l.label}{l.grade !== 'A' && <> <GradeBadge grade={l.grade} /></>}{i < r.lines.length - 1 ? ' · ' : ''}</span>) : '—'}{modelled(r.runeId) && r.warnings?.length ? <span className="tone-under"> · {r.warnings[0]}</span> : null}</td>
                <td className="r"><Gold value={r.gold} /></td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th scope="row">Runes total</th><td /><td className="r"><Gold value={total} /></td></tr></tfoot>
        </table>
      )}
      {tun.length > 0 && (<>
        <p className="label rassume__title">Rune assumptions</p>
        <div className="rassume" data-testid="rune-tunables">
          {tun.map((a) => (
            <div key={`${a.r.runeId}-${a.key}`} className="rassume__item">
              <p className="small faint">{a.r.name}</p>
              <TunableRow id={`r${a.r.runeId}-${a.key}`} t={a.t} value={a.value} onChange={(v) => set({ [`rt.${a.r.runeId}.${a.key}`]: v === a.t.default ? null : v })} />
            </div>
          ))}
        </div>
      </>)}
    </section>
  );
}
