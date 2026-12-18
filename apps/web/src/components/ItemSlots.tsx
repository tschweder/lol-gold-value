import { Sheet } from './Sheet';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { EvalContext } from '@/engine';
import type { UiItem } from '@/engine/view';
import { useApp, useCtx } from '@/state/app';
import { MAX_SLOTS, useBuild } from '@/state/build';
import { Chip, EmptyState, ItemIcon, Kbd, StatTag, useDialogFocus, useHotkey, useLockBodyScroll } from '@/components/ui';
import { cx, fmtGold, fmtPct, fmtSigned, prettyPassive, toneVs } from '@/lib/format';
import { classLabel, STAT, STAT_GROUPS, type StatGroup } from '@/lib/stats';
import { makeMatcher } from '@/lib/search';

/* Item slots and the docked item picker: used by the workbench loadout
   (both edit the same `items` in the URL). */

// ───────────────────────── slots ─────────────────────────

export function Slots({ ids, active, suppressed, onOpen, arrange, onSelect, overCap = [] }: { ids: number[]; active: number | null; suppressed: boolean[]; onOpen: (slot: number) => void; arrange: number | null; onSelect: (slot: number) => void; overCap?: string[] }) {
  const { view } = useApp();
  const build = useBuild();
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const focusSlot = (i: number) => requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-slot="${i}"] .slot__main`)?.focus());
  const arranging = arrange !== null;

  const onKey = (e: KeyboardEvent, i: number, name: string) => {
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); build.removeAt(i, name); focusSlot(Math.max(0, Math.min(i, ids.length - 2))); }
    else if (e.shiftKey && e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); build.move(i, i - 1); focusSlot(i - 1); }
    else if (e.shiftKey && e.key === 'ArrowRight' && i < ids.length - 1) { e.preventDefault(); build.move(i, i + 1); focusSlot(i + 1); }
  };
  const drop = (e: DragEvent, i: number) => {
    e.preventDefault();
    if (drag !== null && i < ids.length) build.move(drag, i);
    setDrag(null); setOver(null);
  };

  return (
    <div className={cx('slots', arranging && 'is-arranging')} ref={listRef} role="list" aria-label="Item slots" data-testid="slots">
      {Array.from({ length: MAX_SLOTS }, (_, i) => {
        const item = i < ids.length ? view.itemById.get(ids[i]) : undefined;
        const filled = i < ids.length;
        const name = item?.name ?? '';
        return (
          <div key={i} role="listitem" data-slot={i} data-filled={filled || undefined} data-item={filled ? ids[i] : undefined}
            className={cx('slot', filled ? 'slot--filled' : 'slot--empty', active === i && 'is-active', arrange === i && 'is-selected', over === i && drag !== null && drag !== i && 'is-over', drag === i && 'is-dragging')}
            onDragOver={(e) => { if (drag !== null && filled) { e.preventDefault(); setOver(i); } }}
            onDragLeave={() => setOver((o) => (o === i ? null : o))}
            onDrop={(e) => drop(e, i)}>
            {filled ? (
              <>
                <button type="button" className="slot__main" draggable={!arranging} onDragStart={(e) => { setDrag(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)); }} onDragEnd={() => { setDrag(null); setOver(null); }}
                  onClick={() => (arranging ? onSelect(i) : onOpen(i))} onKeyDown={(e) => onKey(e, i, name)} aria-pressed={arranging ? arrange === i : undefined}
                  aria-label={arranging ? `Slot ${i + 1}: ${name}. Select to move.` : `Slot ${i + 1}: ${name}. Press Enter to replace, Delete to remove.`} title={name}>
                  {item ? <ItemIcon item={item} size={64} /> : <span className="icon icon--missing" style={{ width: 64, height: 64 }}>?</span>}
                </button>
                {!arranging && <button type="button" className="slot__remove" onClick={() => build.removeAt(i, name)} aria-label={`Remove ${name}`} title="Remove" data-testid={`remove-${i}`}>×</button>}
                {suppressed[i] && <span className="slot__warn" title="A passive of this item is suppressed in this build" aria-label="Passive suppressed">!</span>}
                {overCap[i] && <span className="slot__cap" title={overCap[i]} data-testid={`overcap-${i}`}>over cap</span>}
              </>
            ) : (
              <button type="button" className="slot__main" onClick={() => onOpen(i)} aria-label={`Slot ${i + 1}: empty. Add an item.`} disabled={arranging}>
                <span aria-hidden>+</span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ───────────────────────── docked item picker ─────────────────────────

const PICK_CLASSES: { id: string; label: string; classes: string[] }[] = [
  { id: 'finished', label: 'Finished', classes: ['legendary', 'boots'] },
  { id: 'components', label: 'Components', classes: ['epic', 'basic'] },
  { id: 'starter', label: 'Starters', classes: ['starter'] },
  { id: 'all', label: 'All', classes: ['legendary', 'boots', 'epic', 'basic', 'starter', 'support-quest', 'champion-specific', 'consumable'] },
];

export function ItemPicker({ slot, ids, onPick, onClose, mobile, evalCtx }: { slot: number; ids: number[]; onPick: (item: UiItem) => void; onClose: () => void; mobile: boolean; evalCtx?: EvalContext }) {
  const { view, engine } = useApp();
  const ctx0 = useCtx();
  const ctx = evalCtx ? { ...ctx0, evalCtx } : ctx0;
  const [q, setQ] = useState('');
  const dq = useDeferredValue(q);
  const [clsId, setClsId] = useState('finished');
  const [groups, setGroups] = useState<StatGroup[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const ref = useDialogFocus<HTMLDivElement>(true, { trap: mobile, initial: 'input' });
  useLockBodyScroll(mobile);
  useHotkey('Escape', onClose);

  const replacing = slot < ids.length ? view.itemById.get(ids[slot]) : undefined;
  const baseIds = useMemo(() => ids.filter((_, i) => i !== slot), [ids, slot]);
  const baseKey = baseIds.join(',');

  // Marginal value of every candidate inside THIS build (caps, overlaps and unique passives respected).
  // The Finished tab (what opens first) is valued while the picker opens; the other classes in the next task, so
  // opening never blocks for the whole item list. Each value is the candidate in the same build, so the split
  // changes no number.
  const rank = useCallback((classes: string[]) => {
    const m = new Map<number, { gained: number; perGold: number }>();
    try {
      for (const r of engine.rankNextItems(baseIds, ctx.evalCtx, { limit: 999, classes })) m.set(r.itemId, { gained: r.goldGained, perGold: r.goldPerGold });
    } catch { /* the list still works without marginal values */ }
    return m;
  }, [engine, baseKey, ctx.evalCtx]); // eslint-disable-line react-hooks/exhaustive-deps
  const firstClasses = PICK_CLASSES[0].classes;
  const restClasses = PICK_CLASSES[3].classes.filter((c) => !firstClasses.includes(c));
  const marginalFirst = useMemo(() => rank(firstClasses), [rank]); // eslint-disable-line react-hooks/exhaustive-deps
  const [marginalRest, setMarginalRest] = useState<Map<number, { gained: number; perGold: number }> | null>(null);
  useEffect(() => {
    setMarginalRest(null);
    const t = setTimeout(() => setMarginalRest(rank(restClasses)), 0);
    return () => clearTimeout(t);
  }, [rank]); // eslint-disable-line react-hooks/exhaustive-deps
  const marginal = useMemo(() => (marginalRest ? new Map([...marginalFirst, ...marginalRest]) : marginalFirst), [marginalFirst, marginalRest]);

  const matcher = useMemo(() => makeMatcher(dq), [dq]);
  const pool = useMemo(() => view.items.filter((i) => i.purchasable && i.cost > 0), [view]);
  // With a query, search across every class so "Enter picks the first result" never depends on the tab.
  const activeCls = dq.trim() ? 'all' : clsId;
  const search = useCallback((query: string) => {
    const m = makeMatcher(query);
    const typed = query.trim().length > 0;
    const scored = pool
      .map((item) => ({ item, s: m.score(item), m: marginal.get(item.id) }))
      .filter(({ item, s }) => s > 0 && groups.every((g) => item.stats.some(([st]) => STAT[st]?.group === g)));
    const cid = typed ? 'all' : clsId;
    const classes = PICK_CLASSES.find((c) => c.id === cid)!.classes;
    // Browsing "Finished" lists shop purchases only; free upgrades are still found by name or under "All".
    const inTab = (x: { item: UiItem }, c: { id: string; classes: string[] }) => c.classes.includes(x.item.cls) && (c.id === 'all' || x.item.rankable);
    return {
      counts: Object.fromEntries(PICK_CLASSES.map((c) => [c.id, scored.filter((x) => inTab(x, c)).length])) as Record<string, number>,
      results: scored.filter((x) => inTab(x, { id: cid, classes }))
        .sort((a, b) => (typed ? b.s - a.s : 0) || (b.m?.gained ?? -1) - (a.m?.gained ?? -1) || a.item.name.localeCompare(b.item.name)),
    };
  }, [pool, marginal, groups, clsId]);
  const { counts, results } = useMemo(() => search(dq), [search, dq]);

  // After a pick the panel stays open for the next slot: keep the cursor in the search box.
  // (The query is cleared in the same tick as the pick, so keystrokes that follow immediately are never lost.)
  useEffect(() => { inputRef.current?.focus(); if (listRef.current) listRef.current.scrollTop = 0; }, [slot, ids.length]);

  const choose = (item: UiItem) => { setQ(''); onPick(item); };
  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const rows = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-row]') ?? [])];
    const i = rows.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); rows[Math.min(rows.length - 1, i + 1)]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) inputRef.current?.focus(); else rows[i - 1]?.focus(); }
  };

  const body = (
    <div className={cx('picker', mobile && 'picker--sheet')} ref={ref} tabIndex={-1} role="dialog" aria-modal={mobile} aria-label={`Choose an item for slot ${slot + 1}`} data-testid="item-picker">
      <header className="picker__head">
        <h2><span className="num">Slot {slot + 1}</span> <small>of {MAX_SLOTS}{replacing ? ` · replacing ${replacing.name}` : ''}</small></h2>
        <button type="button" className="btn btn--ghost" onClick={onClose} aria-label="Close item picker">{mobile ? 'Done' : <Kbd>Esc</Kbd>}</button>
      </header>
      <div className="picker__controls">
        <input ref={inputRef} autoFocus className="input" type="search" placeholder="Name, nickname or stat" aria-label="Search items" value={q} autoComplete="off" spellCheck={false} data-testid="picker-search"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            // Enter uses the text as typed right now, not the (deferred) list on screen.
            if (e.key === 'Enter') { e.preventDefault(); const first = search(e.currentTarget.value).results[0]; if (first) choose(first.item); }
            if (e.key === 'ArrowDown') { e.preventDefault(); listRef.current?.querySelector<HTMLButtonElement>('button[data-row]')?.focus(); }
          }} />
        <p className="picker__reading">{matcher.reading ? <>Reading as <span className="tag">{matcher.reading}</span></> : <span className="muted">Try <em>bork</em> · <em>lethality</em> · <em>anti heal</em> · <em>haste</em></span>}</p>
        <div className="picker__tabs" role="group" aria-label="Item class">
          {PICK_CLASSES.map((c) => <Chip key={c.id} pressed={activeCls === c.id} onClick={() => setClsId(c.id)} count={counts[c.id]}>{c.label}</Chip>)}
        </div>
        <div className="picker__stats" role="group" aria-label="Stats (all selected must be present)">
          {STAT_GROUPS.map((g) => <Chip key={g.id} pressed={groups.includes(g.id)} onClick={() => setGroups((cur) => (cur.includes(g.id) ? cur.filter((x) => x !== g.id) : [...cur, g.id]))}>{g.label}</Chip>)}
        </div>
      </div>
      {results.length === 0 ? (
        <EmptyState title={`No items match${q ? ` “${q}”` : ''}`} action={<button type="button" className="btn" onClick={() => { setQ(''); setGroups([]); setClsId('all'); }}>Clear search and filters</button>} />
      ) : (
        <ul className="picker__list" ref={listRef} onKeyDown={onListKey}>
          <li className="picker__cols" aria-hidden><span>Item</span><span className="r">Cost</span><span className="r">Adds here</span><span className="r" title="Value added ÷ cost, inside this build">Marginal</span></li>
          {results.map(({ item, m }, i) => {
            const owned = ids.includes(item.id) && replacing?.id !== item.id;
            const tone = m ? toneVs(m.perGold, 1) : 'par';
            return (
              <li key={item.id}>
                <button type="button" data-row className={cx('prow', i === 0 && 'is-first')} onClick={() => choose(item)} title={item.passives.map((p) => `${p.name}: ${prettyPassive(p.text)}`).join('\n') || item.plaintext}>
                  <ItemIcon item={item} size={36} />
                  <span className="prow__text">
                    <span className="prow__name"><span className="prow__nm">{item.name}</span>{i === 0 && <span className="prow__enter hide-mobile"><Kbd>↵</Kbd></span>}</span>
                    <span className="prow__meta">{classLabel(item.cls)}{item.stats.slice(0, 5).map(([s]) => <StatTag key={s} stat={s} />)}{!item.rankable && <span className="tag" title={item.costNote}>free upgrade</span>}{owned && <span className="tag tag--warn">already in build</span>}</span>
                  </span>
                  <span className="r num cost">{fmtGold(item.cost)}</span>
                  <span className={cx('r num', m && m.gained < -0.5 && 'tone-under')}>{m ? <>{fmtSigned(m.gained)}<span className="unit">g</span></> : <span className="dim">—</span>}</span>
                  <span className={cx('r num', `tone-${tone}`)}>{m ? fmtPct(m.perGold) : ''}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <footer className="picker__foot">
        {mobile ? 'Tap an item to add it. The sheet stays open for the next slot.' : <><Kbd>↵</Kbd> picks the first result · the panel stays open and moves to the next slot · <Kbd>↓</Kbd> browses</>}
      </footer>
    </div>
  );
  if (!mobile) return body;
  return <Sheet bare onClose={onClose}>{body}</Sheet>;
}

