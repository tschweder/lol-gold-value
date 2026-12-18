/**
 * Rune page editor (docs/SPEC-runes.md §4): primary and secondary tree, keystone, the three primary rows, two
 * secondary runes from different rows, three shard rows. Every choice keeps the page legal (changing a tree refills
 * its rows; a third secondary rune replaces the older one, as in the client); a page that arrives illegal from a
 * link is counted as it is and the engine's reasons are shown. URL-synced through `rp=` (src/runes/model.ts).
 * Inline on wide screens, a bottom sheet on phones.
 */
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Sheet } from '@/components/Sheet';
import { useApp, type RuneState } from '@/state/app';
import { useQuery } from '@/state/url';
import { useIsMobile } from '@/components/ui';
import { cx } from '@/lib/format';
import type { RunePage, RuneRecord, RuneTree } from '@/engine';
import { encodePage, firstPage, runeIconUrl, samePage, type RuneView } from './model';
import './runes.css';

export function useRuneSetter(runes: RuneState | null) {
  const { view } = useApp();
  const { set } = useQuery();
  return {
    setPage: (page: RunePage) => {
      if (!view.runes) return;
      if (runes?.defaultPage && samePage(page, runes.defaultPage)) set({ rp: null });
      else { const code = encodePage(view.runes, page); if (code) set({ rp: code }); }
    },
    setDefault: () => set({ rp: null }),
    setNone: () => set({ rp: 'none' }),
  };
}

export function RuneIcon({ id, size = 28, className, title }: { id: number; size?: number; className?: string; title?: string }) {
  const { view } = useApp();
  const r = view.runes?.runeById.get(id) ?? view.runes?.treeById.get(id);
  const [failed, setFailed] = useState(false);
  if (!r || failed) return <span className={cx('rune-ic rune-ic--missing', className)} style={{ width: size, height: size }} title={title ?? r?.name} aria-hidden />;
  return <img className={cx('rune-ic', className)} src={runeIconUrl(r.icon, id)} width={size} height={size} alt="" title={title ?? r.name} loading="lazy" decoding="async" draggable={false} onError={() => setFailed(true)} />;
}

/** The page as one row of icons (keystone large). */
export function RuneSummary({ page, size = 24 }: { page: RunePage; size?: number }) {
  const { view } = useApp();
  const rv = view.runes;
  if (!rv) return null;
  const name = (id: number) => rv.runeById.get(id)?.name ?? String(id);
  return (
    <span className="rune-sum" aria-label={`${name(page.perks[0])}; ${page.perks.slice(1).map(name).join(', ')}; shards ${page.shards.map(name).join(', ')}`} data-testid="rune-summary">
      <RuneIcon id={page.perks[0]} size={size + 12} className="rune-sum__key" />
      <RuneIcon id={page.primaryStyle} size={size - 6} className="rune-sum__tree" />
      {page.perks.slice(1, 4).map((id, i) => <RuneIcon key={`p${i}`} id={id} size={size} />)}
      <RuneIcon id={page.subStyle} size={size - 6} className="rune-sum__tree" />
      {page.perks.slice(4, 6).map((id, i) => <RuneIcon key={`s${i}`} id={id} size={size} />)}
      <span className="rune-sum__shards">{page.shards.map((id, i) => <RuneIcon key={`h${i}`} id={id} size={Math.round(size * 0.7)} className="rune-ic--shard" />)}</span>
    </span>
  );
}

const SOURCE_LABEL = { default: 'Default page', request: 'Your page', none: 'No runes' } as const;

export function RuneEditor({ runes, champName, compact }: { runes: RuneState | null; champName?: string; compact?: boolean }) {
  const { view } = useApp();
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const setter = useRuneSetter(runes);
  if (!view.runes) return null;
  if (!runes) return <p className="muted small rune-generic" data-testid="runes-generic">No runes without a champion: generic values are rune-less (wiki-comparable).</p>;
  const page = runes.page;
  return (
    <section className={cx('runes', compact && 'runes--compact')} aria-label="Rune page" data-testid="rune-editor">
      <div className="runes__head">
        <span className="dfield__label">Runes</span>
        <span className={cx('tag', runes.source === 'request' && 'tag--ok')} data-testid="rune-source" title={runes.source === 'default' ? 'The game’s recommended page for this champion' : undefined}>{SOURCE_LABEL[runes.source]}</span>
      </div>
      <div className="runes__row">
        {page ? <RuneSummary page={page} /> : <span className="muted small">No runes counted.</span>}
      </div>
      <div className="runes__actions">
        <button type="button" className="btn btn--sm" aria-expanded={open} onClick={() => setOpen((o) => !o)} data-testid="rune-edit">{open ? 'Done' : 'Edit runes'}</button>
        <button type="button" className="btn btn--sm btn--ghost" disabled={runes.source === 'default' || !runes.defaultPage} onClick={setter.setDefault} data-testid="rune-default" title={runes.defaultPage ? `The game’s recommended page${champName ? ` for ${champName}` : ''}` : 'No recommended page in the game data'}>Default page</button>
        <button type="button" className="btn btn--sm btn--ghost" disabled={runes.source === 'none'} onClick={setter.setNone} data-testid="rune-none">No runes</button>
      </div>
      {runes.problems.length > 0 && (
        <ul className="runes__problems" role="alert" data-testid="rune-problems">
          {runes.problems.map((p, i) => <li key={i}>{p.charAt(0).toUpperCase() + p.slice(1)}.</li>)}
          <li className="muted">The page is counted as it is; pick runes below to fix it.</li>
        </ul>
      )}
      {open && (mobile
        ? <RuneSheet onClose={() => setOpen(false)}><PageEditor rv={view.runes} page={page ?? runes.defaultPage ?? firstPage(view.runes, view.runes.trees[0].id, view.runes.trees[1].id)} onChange={setter.setPage} /></RuneSheet>
        : <PageEditor rv={view.runes} page={page ?? runes.defaultPage ?? firstPage(view.runes, view.runes.trees[0].id, view.runes.trees[1].id)} onChange={setter.setPage} />)}
    </section>
  );
}

function RuneSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return <Sheet title="Runes" ariaLabel="Edit runes" onClose={onClose} testid="rune-sheet" doneClass="btn btn--sm btn--primary">{children}</Sheet>;
}

/** A row of choices as a radio group: arrows move and choose, one tab stop per row. */
function Row({ label, ids, selected, onPick, rv, onInfo, big, testid }: { label: string; ids: number[]; selected: number | undefined; onPick: (id: number) => void; rv: RuneView; onInfo: (r: RuneRecord | RuneTree | null) => void; big?: boolean; testid: string }) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const i = Math.max(0, ids.indexOf(selected ?? -1));
    const next = ids[(i + d + ids.length) % ids.length];
    onPick(next);
    requestAnimationFrame(() => e.currentTarget?.querySelector<HTMLElement>(`[data-rune="${next}"]`)?.focus());
  };
  const tabbable = ids.includes(selected ?? -1) ? selected : ids[0];
  return (
    <div className={cx('rrow', big && 'rrow--big')} role="radiogroup" aria-label={label} onKeyDown={onKey} data-testid={testid}>
      {ids.map((id) => {
        const r = rv.runeById.get(id) ?? rv.treeById.get(id);
        const on = id === selected;
        return (
          <button key={id} type="button" role="radio" aria-checked={on} tabIndex={id === tabbable ? 0 : -1} data-rune={id}
            className={cx('rbtn', on && 'is-on')} aria-label={r?.name ?? String(id)} title={r && 'text' in r ? `${r.name}\n${r.text}` : r?.name}
            onClick={() => onPick(id)} onMouseEnter={() => onInfo(r ?? null)} onFocus={() => onInfo(r ?? null)}>
            <RuneIcon id={id} size={big ? 40 : 30} title="" />
            {'rows' in (r ?? {}) && <span className="rbtn__name">{r!.name}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function PageEditor({ rv, page, onChange }: { rv: RuneView; page: RunePage; onChange: (p: RunePage) => void }) {
  const [info, setInfo] = useState<RuneRecord | RuneTree | null>(null);
  const prim = rv.treeById.get(page.primaryStyle) ?? rv.trees[0];
  const sub = rv.treeById.get(page.subStyle) ?? rv.trees.find((t) => t.id !== prim.id)!;
  const secRow = (id: number) => sub.rows.findIndex((r, i) => i > 0 && r.includes(id));

  const setPrimary = (id: number) => {
    if (id === prim.id) return;
    const t = rv.treeById.get(id)!;
    const newSub = id === sub.id ? prim : sub;
    const keepSub = newSub.id === sub.id;
    const base = firstPage(rv, t.id, newSub.id, page.shards);
    onChange({ ...base, perks: [...base.perks.slice(0, 4), ...(keepSub ? page.perks.slice(4, 6) : base.perks.slice(4, 6))] });
  };
  const setSub = (id: number) => {
    if (id === sub.id || id === prim.id) return;
    const t = rv.treeById.get(id)!;
    onChange({ ...page, subStyle: id, perks: [...page.perks.slice(0, 4), t.rows[1][0], t.rows[2][0]] });
  };
  const setPrimaryRune = (row: number, id: number) => { const perks = [...page.perks]; perks[row] = id; onChange({ ...page, perks }); };
  const setSecondary = (id: number) => {
    const row = secRow(id);
    const [a, b] = page.perks.slice(4, 6);
    let next: number[];
    if (secRow(a) === row) next = [id, b];
    else if (secRow(b) === row) next = [a, id];
    else next = [b, id]; // a third row: the older pick goes (as in the client)
    onChange({ ...page, perks: [...page.perks.slice(0, 4), ...next] });
  };
  const setShard = (row: number, id: number) => { const shards = [...page.shards]; shards[row] = id; onChange({ ...page, shards }); };
  const ROWN = ['Keystone', 'Row 1', 'Row 2', 'Row 3'];

  return (
    <div className="rpe" data-testid="rune-page-editor">
      <div className="rpe__cols">
        <fieldset className="rpe__col">
          <legend>Primary</legend>
          <Row label="Primary tree" ids={rv.trees.map((t) => t.id)} selected={prim.id} onPick={setPrimary} rv={rv} onInfo={setInfo} testid="rune-primary-tree" />
          {prim.rows.slice(0, 4).map((ids, row) => <Row key={`${prim.id}-${row}`} label={`${prim.name} ${ROWN[row].toLowerCase()}`} ids={ids} selected={page.perks[row]} onPick={(id) => setPrimaryRune(row, id)} rv={rv} onInfo={setInfo} big={row === 0} testid={`rune-p${row}`} />)}
        </fieldset>
        <fieldset className="rpe__col">
          <legend>Secondary <span className="muted small">two runes, different rows</span></legend>
          <Row label="Secondary tree" ids={rv.trees.filter((t) => t.id !== prim.id).map((t) => t.id)} selected={sub.id} onPick={setSub} rv={rv} onInfo={setInfo} testid="rune-secondary-tree" />
          {sub.rows.slice(1, 4).map((ids, i) => <Row key={`${sub.id}-${i}`} label={`${sub.name} row ${i + 1} (secondary)`} ids={ids} selected={page.perks.slice(4, 6).find((id) => ids.includes(id))} onPick={setSecondary} rv={rv} onInfo={setInfo} testid={`rune-s${i + 1}`} />)}
          <p className="rpe__legend">Stat shards</p>
          {rv.shardRows.map((ids, row) => <Row key={`sh${row}`} label={`Shard row ${row + 1} (${['offense', 'flex', 'defense'][row]})`} ids={ids} selected={page.shards[row]} onPick={(id) => setShard(row, id)} rv={rv} onInfo={setInfo} testid={`rune-shard${row}`} />)}
        </fieldset>
      </div>
      <div className="rpe__info" aria-live="polite" data-testid="rune-info">
        {info ? <><strong>{info.name}</strong>{'text' in info && <span>{info.text}</span>}</> : <span className="muted">Point at or focus a rune to read what it does.</span>}
      </div>
    </div>
  );
}
