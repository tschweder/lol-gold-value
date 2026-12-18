/** Champion page: the champion's default rune page (the game's recommended page) — what the calculators count by default. */
import { Link } from 'react-router-dom';
import { useApp } from '@/state/app';
import { carriedSearch, useQuery } from '@/state/url';
import { SectionLabel } from '@/components/ui';
import { RuneIcon, RuneSummary } from './RuneEditor';
import './runes.css';

export function DefaultRunes({ championId, champName }: { championId: string; champName: string }) {
  const { view, engine, data } = useApp();
  const { params } = useQuery();
  if (!view.runes) return null;
  const page = engine.defaultRunePage?.(championId);
  const meta = (data.runePages?.[championId] ?? {}) as { position?: string };
  return (
    <section aria-label="Default rune page" data-testid="default-runes">
      <SectionLabel aside={meta.position ? `recommended for ${meta.position.toLowerCase()}` : undefined}>Default rune page</SectionLabel>
      {!page ? <p className="muted small">The game data has no recommended page for {champName}; the calculators count no runes unless you pick a page.</p> : (
        <>
          <RuneSummary page={page} size={26} />
          <ul className="rdefault">
            {[...page.perks, ...page.shards].map((id, i) => { const r = view.runes!.runeById.get(id); return <li key={`${id}-${i}`} title={r?.text}><RuneIcon id={id} size={18} /> {r?.name ?? id}</li>; })}
          </ul>
          <p className="muted small">The game’s recommended page. The workbench counts it unless you change the runes there (<Link to={{ pathname: '/', search: carriedSearch(params, { champ: championId, rp: null }) }}>open in the workbench</Link>).</p>
        </>
      )}
    </section>
  );
}
