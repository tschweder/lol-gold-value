/** First visit (no loadout in the link, none saved): one question — who are you playing? */
import { useMemo, useState } from 'react';
import { useApp } from '@/state/app';
import { readRecentChampions } from '@/state/ui';
import { ChampIcon } from '@/components/ui';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function FirstVisit({ onPick, onSkip }: { onPick: (id: string) => void; onSkip: () => void }) {
  const { view } = useApp();
  const [q, setQ] = useState('');
  const recents = useMemo(() => readRecentChampions().map((id) => view.kitById.get(id)).filter((k) => !!k).slice(0, 6), [view]);
  const results = useMemo(() => {
    const n = norm(q);
    return view.kits.filter((k) => !n || norm(k.name).includes(n) || norm(k.id).includes(n))
      .sort((a, b) => (n ? Number(norm(b.name).startsWith(n)) - Number(norm(a.name).startsWith(n)) : 0)).slice(0, 18);
  }, [view, q]);
  const first = results[0];
  return (
    <section className="fv" aria-labelledby="fv-title" data-testid="first-visit">
      <h1 id="fv-title" className="fv__title">Who are you playing?</h1>
      <form className="fv__search" role="search" onSubmit={(e) => { e.preventDefault(); if (first) onPick(first.id); }}>
        <label className="sr-only" htmlFor="fv-q">Champion</label>
        <input id="fv-q" className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a champion" autoComplete="off" spellCheck={false} autoFocus data-testid="fv-search" />
        <button type="submit" className="btn btn--primary" disabled={!first} data-testid="fv-go">{first ? `Play ${first.name}` : 'No match'}</button>
      </form>
      {recents.length > 0 && !q && (
        <div className="fv__recent" data-testid="fv-recent">
          <span className="label">Recent</span>
          {recents.map((k) => <button key={k.id} type="button" className="fv__tile fv__tile--sm" onClick={() => onPick(k.id)}><ChampIcon kit={k} size={32} /><span>{k.name}</span></button>)}
        </div>
      )}
      <div className="fv__grid" data-testid="fv-results">
        {results.map((k) => <button key={k.id} type="button" className="fv__tile" onClick={() => onPick(k.id)} data-testid="fv-champion" data-champ={k.id}><ChampIcon kit={k} size={44} /><span>{k.name}</span></button>)}
      </div>
      <p className="fv__skip"><button type="button" className="link" onClick={onSkip} data-testid="fv-skip">Continue without a champion</button> <span className="muted small">— generic values, as the wiki prices items</span></p>
    </section>
  );
}
