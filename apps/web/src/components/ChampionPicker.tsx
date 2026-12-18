import { useCallback, useDeferredValue, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useApp, useCtx } from '@/state/app';
import { useQuery } from '@/state/url';
import { pushRecentChampion, readRecentChampions, setFlag, useFlag } from '@/state/ui';
import { ChampIcon, Chip, Kbd, useDialogFocus, useHotkey, useLockBodyScroll } from './ui';
import { cx } from '@/lib/format';

const ROLES = ['All', 'Fighter', 'Tank', 'Mage', 'Assassin', 'Marksman', 'Support'] as const;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function ChampionPicker() {
  const open = useFlag('championPicker');
  if (!open) return null;
  return <PickerDialog />;
}

function PickerDialog() {
  const { view } = useApp();
  const ctx = useCtx();
  const { set } = useQuery();
  const [q, setQ] = useState('');
  const [role, setRole] = useState<(typeof ROLES)[number]>('All');
  const dq = useDeferredValue(q);
  const close = () => setFlag('championPicker', false);
  const ref = useDialogFocus<HTMLDivElement>(true, { trap: true, initial: 'input' });
  const gridRef = useRef<HTMLDivElement>(null);
  useLockBodyScroll(true);
  useHotkey('Escape', close);

  const recents = useMemo(() => readRecentChampions().map((id) => view.kitById.get(id)).filter((k) => !!k), [view]);
  const search = useCallback((query: string) => {
    const n = norm(query);
    return view.kits.filter((k) => (role === 'All' || k.tags.includes(role)) && (!n || norm(k.name).includes(n) || norm(k.id).includes(n)))
      .sort((a, b) => (n ? Number(norm(b.name).startsWith(n)) - Number(norm(a.name).startsWith(n)) : 0));
  }, [view, role]);
  const results = useMemo(() => search(dq), [search, dq]);

  const choose = (id: string | null) => {
    if (id) pushRecentChampion(id);
    set({ champ: id, rp: null });
    close();
  };

  // Arrow keys move through the portrait grid; Enter in the search box takes the first result.
  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const tiles = [...(gridRef.current?.querySelectorAll<HTMLButtonElement>('button[data-tile]') ?? [])];
    const i = tiles.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const top = tiles[i].offsetTop;
    const cols = Math.max(1, tiles.filter((t) => t.offsetTop === tiles[0].offsetTop).length);
    let j = i;
    if (e.key === 'ArrowRight') j = i + 1;
    else if (e.key === 'ArrowLeft') j = i - 1;
    else if (e.key === 'ArrowDown') j = i + cols;
    else if (e.key === 'ArrowUp') { j = i - cols; if (j < 0) { e.preventDefault(); ref.current?.querySelector('input')?.focus(); return; } }
    else if (e.key === 'Home') j = tiles.findIndex((t) => t.offsetTop === top);
    else if (e.key === 'End') j = tiles.length - 1 - [...tiles].reverse().findIndex((t) => t.offsetTop === top);
    else return;
    e.preventDefault();
    tiles[Math.min(tiles.length - 1, Math.max(0, j))]?.focus();
  };

  return (
    <div className="veil" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="modal champ-picker" role="dialog" aria-modal="true" aria-label="Choose a champion" ref={ref} tabIndex={-1}>
        <header className="champ-picker__head">
          <h2>Choose a champion</h2>
          <input
            autoFocus className="input" type="search" placeholder="Type a name" aria-label="Search champions" value={q} autoComplete="off" spellCheck={false}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              // Enter uses the text as typed right now, not the (deferred) list on screen.
              if (e.key === 'Enter') { e.preventDefault(); const first = search(e.currentTarget.value)[0]; if (first) choose(first.id); }
              if (e.key === 'ArrowDown') { e.preventDefault(); gridRef.current?.querySelector<HTMLButtonElement>('button[data-tile]')?.focus(); }
            }}
          />
          <button type="button" className="btn btn--ghost" onClick={close} aria-label="Close champion picker"><span className="hide-mobile"><Kbd>Esc</Kbd></span><span className="show-mobile">Close</span></button>
        </header>
        <div className="champ-picker__chips" role="group" aria-label="Filter by class">
          {ROLES.map((r) => <Chip key={r} pressed={role === r} onClick={() => setRole(r)}>{r}</Chip>)}
        </div>
        <div className="champ-picker__body" ref={gridRef} onKeyDown={onGridKey}>
          {!dq && role === 'All' && (
            <div className="champ-picker__row">
              <button type="button" className={cx('champ-any', !ctx.championId && 'is-current')} onClick={() => choose(null)}>
                <span className="champ-any__glyph" aria-hidden>∅</span>
                <span><strong>Any champion</strong><small>Generic values — the wiki-compatible view</small></span>
              </button>
              {recents.length > 0 && (
                <div className="champ-recents" aria-label="Recently picked">
                  <span className="label">Recent</span>
                  {recents.map((k) => (
                    <button key={k!.id} type="button" className="champ-recent" onClick={() => choose(k!.id)} title={k!.name}>
                      <ChampIcon kit={k!} size={32} /><span className="sr-only">{k!.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {results.length === 0 ? (
            <p className="champ-picker__none" role="status">No champion matches “{q}”. <button type="button" className="link" onClick={() => { setQ(''); setRole('All'); }}>Clear</button></p>
          ) : (
            <div className="champ-grid">
              {results.map((k) => (
                <button key={k.id} type="button" data-tile className={cx('champ-tile', k.id === ctx.championId && 'is-current')} onClick={() => choose(k.id)} aria-current={k.id === ctx.championId || undefined}>
                  <ChampIcon kit={k} size={56} />
                  <span className="champ-tile__name">{k.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <footer className="champ-picker__foot hide-mobile">
          <span><Kbd>↵</Kbd> picks the first result</span><span><Kbd>↓</Kbd> then arrow keys move through the grid</span>
        </footer>
      </div>
    </div>
  );
}
