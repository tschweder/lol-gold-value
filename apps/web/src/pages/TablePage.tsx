import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { ContextChip } from '@/components/context/ContextChip';
import { Link } from 'react-router-dom';
import type { ItemValuation } from '@/engine';
import type { UiItem } from '@/engine/view';
import { useApp, useCtx } from '@/state/app';
import { carriedSearch, GRADES, useQuery } from '@/state/url';
import { useBuild } from '@/state/build';
import { useTable } from '@/state/table';
import { showToast } from '@/state/toast';
import { openChampionPicker } from '@/state/ui';
import { Help } from '@/components/Popover';
import { useMeta } from '@/lib/meta';
import { Chip, EmptyState, Est, Gold, ItemIcon, Kbd, StatTag, useHotkey, useIsMobile } from '@/components/ui';
import { BulletBar } from '@/components/bars';
import { cx, fmtEff, fmtGold, fmtPct, fmtSigned, ptsVs, toneArrow, toneVs, type Tone } from '@/lib/format';
import { CLASS_FILTERS, classLabel, STAT_GROUPS, type StatGroup } from '@/lib/stats';
import { itemStatGroups, makeMatcher } from '@/lib/search';

type SortKey = 'name' | 'cost' | 'stats' | 'passive' | 'total' | 'eff' | 'fit';
const SORTS: { key: SortKey; label: string }[] = [
  { key: 'eff', label: 'Efficiency' }, { key: 'fit', label: 'For champion' }, { key: 'total', label: 'Total value' },
  { key: 'passive', label: 'Passive value' }, { key: 'stats', label: 'Stat value' }, { key: 'cost', label: 'Cost' }, { key: 'name', label: 'Name' },
];
const DEFAULT_CLASS = 'legendary';

interface Row {
  item: UiItem; v: ItemValuation; groups: Set<StatGroup>;
  cost: number; gStat: number; gPassive: number; gTotal: number;
  /** generic efficiency; null = the item costs nothing */
  gEff: number | null;
  /** the class median it is read against (null = the class has none) and the signed distance in points */
  par: number | null; dPar: number | null;
  /** for the selected champion */
  cEff: number | null; delta: number | null;
  est: boolean; hasPassive: boolean; valued: boolean;
}

export default function TablePage() {
  const { view } = useApp();
  const ctx = useCtx();
  const { params, set } = useQuery();
  const build = useBuild();
  const table = useTable();
  const mobile = useIsMobile();
  const champ = ctx.kit;

  useMeta({
    title: champ ? `Item gold efficiency for ${champ.name}` : 'Item gold efficiency, passives included',
    description: `Gold efficiency of every League of Legends item in patch ${view.patch}: raw stats at wiki prices, passives valued in gold, and everything re-weighted for the champion you play.`,
  });

  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);
  useEffect(() => { setText(q); }, [q]);
  const dq = useDeferredValue(text);
  const sort = (SORTS.some((s) => s.key === params.get('sort')) ? params.get('sort') : champ ? 'fit' : 'eff') as SortKey;
  const dir = params.get('dir') === 'asc' ? 'asc' : params.get('dir') === 'desc' ? 'desc' : sort === 'name' ? 'asc' : 'desc';
  const clsRaw = params.get('cls');
  // Default: legendaries. A search with no explicit class looks through every class.
  const cls = clsRaw === 'all' || CLASS_FILTERS.some((f) => f.id === clsRaw) ? clsRaw! : dq.trim() ? 'all' : DEFAULT_CLASS;
  const statRaw = params.get('stat') ?? '';
  const stat = useMemo(() => statRaw.split(',').filter((g) => STAT_GROUPS.some((x) => x.id === g)) as StatGroup[], [statRaw]);
  const showUnranked = params.get('nr') === '1' || dq.trim().length > 0;
  const openId = Number(params.get('item')) || null;
  const [filtersOpen, setFiltersOpen] = useState(false);

  // One engine call per context: with a champion the valuation carries both the adjusted and the generic totals.
  const rows = useMemo<Row[]>(() => {
    const counted = GRADES[ctx.grade];
    const out: Row[] = [];
    for (const v of table.rows) {
      const item = view.itemById.get(v.itemId);
      if (!item) continue;
      const t = v.totals;
      const gStat = (t.statEfficiency ?? 0) * v.cost || v.stats.reduce((s, l) => s + l.genericGold, 0);
      const gTotal = t.genericTotalGold;
      const live = v.effects.filter((e) => e.type !== 'ignored');
      const par = table.par[item.cls]?.generic ?? null;
      const gEff = t.genericEfficiency;
      const cEff = champ ? t.efficiency : null;
      out.push({
        item, v, groups: itemStatGroups(item), cost: v.cost, gStat, gPassive: gTotal - gStat, gTotal, gEff,
        par, dPar: gEff != null && par != null ? ptsVs(gEff, par) : null,
        cEff, delta: cEff != null && gEff != null ? ptsVs(cEff, gEff) : null,
        est: live.some((e) => e.grade === 'C' && counted.includes('C') && e.genericGold !== 0),
        hasPassive: item.passives.length > 0 || v.effects.length > 0, valued: live.length > 0,
      });
    }
    return out;
  }, [table, view, ctx.grade, champ]);

  const matcher = useMemo(() => makeMatcher(dq), [dq]);
  const { ranked, unranked } = useMemo(() => {
    const classes = cls === 'all' ? null : new Set(CLASS_FILTERS.find((f) => f.id === cls)?.classes ?? [cls]);
    const pool = rows.filter((r) => matcher.score(r.item) > 0 && (!classes || classes.has(r.item.cls)) && stat.every((g) => r.groups.has(g)));
    const val = (r: Row): number | string | null => {
      switch (sort) {
        case 'name': return r.item.name;
        case 'cost': return r.cost;
        case 'stats': return r.gStat;
        case 'passive': return r.gPassive;
        case 'total': return r.gTotal;
        case 'fit': return r.cEff ?? r.gEff;
        default: return r.gEff;
      }
    };
    const sign = dir === 'asc' ? 1 : -1;
    const by = (a: Row, b: Row) => {
      const va = val(a), vb = val(b);
      if (va === null || vb === null) return va === vb ? a.item.name.localeCompare(b.item.name) : va === null ? 1 : -1; // n/a always last
      const c = typeof va === 'string' ? va.localeCompare(vb as string) : va - (vb as number);
      return c !== 0 ? c * sign : a.item.name.localeCompare(b.item.name);
    };
    // Free upgrades, transformations and free items are not purchases: they never enter the ranking.
    return { ranked: pool.filter((r) => r.item.rankable).sort(by), unranked: pool.filter((r) => !r.item.rankable).sort(by) };
  }, [rows, matcher, cls, stat, sort, dir]);

  const summary = useMemo(() => {
    const best = ranked.reduce<Row | null>((b, r) => ((r.cEff ?? r.gEff ?? -1) > (b ? b.cEff ?? b.gEff ?? -1 : -1) ? r : b), null);
    return { best };
  }, [ranked]);

  const setSort = useCallback((key: SortKey) => {
    const defaultDir = key === 'name' ? 'asc' : 'desc';
    const nextDir = key === sort ? (dir === 'asc' ? 'desc' : 'asc') : defaultDir;
    set({ sort: key, dir: nextDir === defaultDir ? null : nextDir });
  }, [sort, dir, set]);
  const setClass = (id: string) => set({ cls: id === DEFAULT_CLASS && !dq.trim() ? null : id });
  const toggleStat = (id: string) => {
    const next = stat.includes(id as StatGroup) ? stat.filter((x) => x !== id) : [...stat, id];
    set({ stat: next.length ? next.join(',') : null });
  };
  const onSearch = (value: string) => { setText(value); set({ q: value.trim() ? value : null }); };
  const filterCount = (cls !== DEFAULT_CLASS ? 1 : 0) + stat.length;
  const resetAll = () => { setText(''); set({ q: null, cls: null, stat: null }); };

  const searchRef = useRef<HTMLInputElement>(null);
  useHotkey('/', (e) => { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); });

  const openItem = useCallback((id: number) => set({ item: id }, { push: true }), [set]);
  const buildIds = build.ids;
  const addItem = useCallback((item: UiItem) => {
    if (buildIds.length >= 6) { showToast('The build already has six items — remove one first.'); return; }
    build.add(item.id);
    showToast(`Added ${item.name} to the build (${buildIds.length + 1}/6)`, { label: 'Undo', run: () => { build.undo(); } });
  }, [build, buildIds.length]);

  // The table header sticks right under the filter bar, whatever height the bar wraps to.
  const barRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = barRef.current, page = pageRef.current;
    if (!bar || !page) return;
    const ro = new ResizeObserver(() => page.style.setProperty('--filter-h', `${bar.offsetHeight}px`));
    ro.observe(bar);
    return () => ro.disconnect();
  }, []);

  const linkSearch = carriedSearch(params);
  const champName = champ?.name;
  const clsName = cls === 'all' ? 'all classes' : (CLASS_FILTERS.find((f) => f.id === cls)?.label ?? cls).toLowerCase();
  const parNow = cls !== 'all' && cls !== 'other' ? table.par[cls]?.generic ?? null : null;
  const parList = ['legendary', 'epic', 'basic', 'boots', 'starter'].filter((c) => table.par[c]?.generic != null).map((c) => `${c} ${fmtPct(table.par[c].generic!)}`).join(' · ');
  const th = (key: SortKey, label: string, cls2 = '', title?: string) => (
    <th scope="col" className={cx(cls2, sort === key && 'is-sorted')} aria-sort={sort === key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="th-btn" onClick={() => setSort(key)} title={title} data-testid={`sort-${key}`}>
        <span>{label}</span>{sort === key && <span className="th-caret" aria-hidden>{dir === 'asc' ? '▲' : '▼'}</span>}
      </button>
    </th>
  );
  const unrankedHead = unranked.length > 0 && (
    <>
      <strong>Not ranked · {unranked.length}</strong>
      <span>Free upgrades, transformations and free items. Their listed cost is the price of the item they came from (or nothing), so the percentage is not a purchase decision.</span>
      <button type="button" className="btn btn--sm" aria-expanded={showUnranked} onClick={() => set({ nr: showUnranked ? null : 1 })} disabled={dq.trim().length > 0} data-testid="toggle-unranked">{showUnranked ? 'Hide' : 'Show'}</button>
    </>
  );

  return (
    <div className="page page--table" ref={pageRef}>
      <section className="band">
        <div className="wrap band__inner">
          <div className="band__text">
            <p className="label">Items · patch {view.patch}</p>
            <h1 className="band__title">Gold efficiency of every item, passives included</h1>
            <ContextChip />
            <div className="band__lede">
              Stats at wiki prices plus every passive valued in gold{champ ? <>, re-weighted for <strong>{champ.name}</strong></> : null}. Par is the class median, not 100%.{' '}
              {!champ && <><button type="button" className="link" onClick={openChampionPicker}>Pick a champion</button> · </>}
              <Help title="What am I looking at?" label="What am I looking at?" testid="table-help" align="left"><ol className="intro__list">
                <li><strong>Stat value</strong> is what the item’s stats would cost bought one by one from basic items — the wiki’s gold efficiency, reproduced exactly.</li>
                <li><strong>Passive value</strong> prices the passive in a defined fight. Grades: <strong>A</strong> exact, <strong>B</strong> modelled, <strong>C</strong> an estimate (marked <Est />) you can adjust or filter out.</li>
                <li><strong>100% is not par.</strong> Basic items are the dearest way to buy stats, so a typical legendary sits near {table.par.legendary?.generic != null ? fmtPct(table.par.legendary.generic) : '130%'}. Read each item against the <strong>median of its class</strong> — the tick on every bar.</li>
                <li><strong>Pick a champion</strong>: the same stat is worth different gold on different champions. Open Malignance’s ultimate-haste line for <Link to={{ pathname: '/items/3118', search: carriedSearch(params, { champ: 'Karthus' }) }}>Karthus</Link> (a 200-second ultimate) and for <Link to={{ pathname: '/items/3118', search: carriedSearch(params, { champ: 'Anivia' }) }}>Anivia</Link> (a toggle: worth nothing).</li>
              </ol></Help>
            </div>
          </div>
          <dl className="band__facts">
            <div><dt>Ranked</dt><dd className="num" data-testid="shown-count">{ranked.length}<small> {clsName}</small></dd></div>
            {parNow != null && <div><dt>Median {clsName}</dt><dd className="num" data-testid="class-median">{fmtPct(parNow)}</dd></div>}
            <div className="band__best"><dt>{champ ? `Best for ${champ.name}` : 'Most efficient'}</dt><dd>{summary.best ? <button type="button" className="link" onClick={() => openItem(summary.best!.item.id)}>{summary.best.item.name} <span className="num">{fmtEff(summary.best.cEff ?? summary.best.gEff)}</span></button> : '—'}</dd></div>
          </dl>
        </div>
      </section>

      <div className="filterbar" ref={barRef}>
        <div className="wrap filterbar__inner">
          <div className="filterbar__row">
            <div className="search">
              <input ref={searchRef} className="input" type="search" placeholder="Search name, nickname or stat" aria-label="Search items" value={text} autoComplete="off" spellCheck={false}
                onChange={(e) => onSearch(e.target.value)} data-testid="table-search" />
              <span className="search__hint hide-mobile"><Kbd>/</Kbd></span>
            </div>
            <button type="button" className="btn filters-toggle" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((o) => !o)}>Filters{filterCount ? ` (${filterCount})` : ''}</button>
            <label className="sort-select show-mobile-flex">
              <span className="sr-only">Sort by</span>
              <select value={sort} onChange={(e) => set({ sort: e.target.value, dir: null })}>
                {SORTS.filter((s) => s.key !== 'fit' || champ).map((s) => <option key={s.key} value={s.key}>{s.key === 'fit' && champ ? `For ${champ.name}` : s.label}</option>)}
              </select>
              <button type="button" className="btn btn--icon" onClick={() => setSort(sort)} aria-label={`Sort direction: ${dir === 'asc' ? 'ascending' : 'descending'}`}>{dir === 'asc' ? '▲' : '▼'}</button>
            </label>
            <div className={cx('filterbar__chips', !filtersOpen && 'is-collapsed')}>
              <div className="chipset" role="radiogroup" aria-label="Item class">
                <span className="label">Class</span>
                {CLASS_FILTERS.map((f) => <button key={f.id} type="button" role="radio" aria-checked={cls === f.id} className="chip" onClick={() => setClass(f.id)} data-testid={`class-${f.id}`}>{f.label}</button>)}
                <button type="button" role="radio" aria-checked={cls === 'all'} className="chip" onClick={() => setClass('all')} data-testid="class-all">All</button>
              </div>
              <div className="chipset" role="group" aria-label="Stats (all selected must be present)">
                <span className="label">Stats</span>
                {STAT_GROUPS.map((g) => <Chip key={g.id} pressed={stat.includes(g.id)} onClick={() => toggleStat(g.id)}>{g.label}</Chip>)}
              </div>
            </div>
            {(filterCount > 0 || q) && <button type="button" className="btn btn--ghost filterbar__reset" onClick={resetAll}>Reset</button>}
          </div>
          {matcher.reading && <p className="filterbar__reading">Reading as <span className="tag">{matcher.reading}</span></p>}
        </div>
      </div>

      <div className="wrap">
        <p className="table-legend" data-testid="table-legend">
          <span><span className="legend__key legend__key--stat" /> stats</span>
          <span><span className="legend__key legend__key--passive" /> passives</span>
          <span><span className="legend__key legend__key--tick" /> {parNow != null ? <>par = median {clsName} (<span className="num">{fmtPct(parNow)}</span>)</> : <>par = the median of the item’s own class{parList ? <> (<span className="num">{parList}</span>)</> : null}</>}</span>
          <span><span className="num">±n</span> points above or below that par</span>
          <span><Est /> includes an estimate</span>
        </p>
        {ranked.length === 0 && unranked.length === 0 ? (
          <EmptyState title={`No items match${q ? ` “${q}”` : ' these filters'}`} action={<button type="button" className="btn" onClick={resetAll}>Clear search and filters</button>}>
            Try a name fragment, a nickname such as “bork”, or a stat such as “lethality”.
          </EmptyState>
        ) : mobile ? (
          <>
            <ul className="cards" data-testid="item-cards">
              {ranked.map((r) => <Card key={r.item.id} r={r} champName={champName} onOpen={openItem} />)}
            </ul>
            {unranked.length > 0 && <div className="unranked-head" data-testid="unranked-head">{unrankedHead}</div>}
            {showUnranked && unranked.length > 0 && (
              <ul className="cards cards--unranked" data-testid="unranked-cards">
                {unranked.map((r) => <Card key={r.item.id} r={r} champName={champName} onOpen={openItem} />)}
              </ul>
            )}
          </>
        ) : (
          <table className="ledger etable" data-testid="item-table">
            <caption className="sr-only">Gold efficiency of {ranked.length} items ({clsName}){champ ? `, adjusted for ${champ.name}` : ''}</caption>
            <thead>
              <tr>
                {th('name', 'Item', 'col-item')}
                {th('cost', 'Cost', 'r col-cost')}
                {th('stats', 'Stat value', 'r col-stats', 'Raw stats at wiki prices')}
                {th('passive', 'Passive value', 'r col-passive', 'Passives and actives valued in gold, for the item’s typical buyers')}
                {th('total', 'Total', 'r col-total')}
                {th('eff', 'Efficiency', 'col-eff', 'Total value ÷ cost, and the distance to the class median in points. Solid = stats, hatched = passives, tick = class median')}
                {th('fit', champName ? `For ${champName}` : 'For champion', 'r col-fit', champName ? `Efficiency re-weighted for ${champName}, and the change against the generic figure in points` : 'Pick a champion to see adjusted values')}
                <th scope="col" className="col-add"><span className="sr-only">Add to build</span></th>
              </tr>
            </thead>
            <tbody data-testid="ranked-rows">
              {ranked.map((r) => <TableRow key={r.item.id} r={r} champName={champName} open={openId === r.item.id} linkSearch={linkSearch} onOpen={openItem} onAdd={addItem} />)}
              {ranked.length === 0 && <tr className="erow--none"><td colSpan={8} className="dim">No ranked {clsName === 'all classes' ? 'item' : clsName} item matches — see the not-ranked group below{cls !== 'all' ? ', or look in all classes' : ''}.</td></tr>}
            </tbody>
            {unranked.length > 0 && (
              <tbody data-testid="unranked-rows">
                <tr className="unranked-row"><td colSpan={8}><div className="unranked-head" data-testid="unranked-head">{unrankedHead}</div></td></tr>
                {showUnranked && unranked.map((r) => <TableRow key={r.item.id} r={r} champName={champName} open={openId === r.item.id} linkSearch={linkSearch} onOpen={openItem} onAdd={addItem} />)}
              </tbody>
            )}
          </table>
        )}
        <p className="table-foot muted small">
          Stat value reproduces the wiki’s gold efficiency. Passive value is our model: <strong>A</strong> arithmetic, <strong>B</strong> modelled in the selected fight, <strong>C</strong> an estimate (marked <Est />). With no champion selected a passive is valued for the item’s typical buyers.{' '}
          <Link to={{ pathname: '/guide', search: linkSearch }}>How it works</Link>
        </p>
      </div>
    </div>
  );
}

function PassiveCell({ r }: { r: Row }) {
  if (!r.hasPassive) return <span className="dim">—</span>;
  if (!r.valued) return <span className="dim small">not valued</span>;
  return <><Gold value={r.gPassive} signed className={r.gPassive < -0.5 ? 'tone-under' : undefined} />{r.est && <Est />}</>;
}

const deltaTone = (d: number): Tone => (d > 3 ? 'over' : d < -3 ? 'under' : 'par');

function FitCell({ r }: { r: Row }) {
  if (r.cEff === null || r.delta === null) return <span className="dim">—</span>;
  const tone = deltaTone(r.delta);
  return (
    <span className="fitcell">
      <span className="num fitcell__eff">{fmtPct(r.cEff)}</span>
      <span className={cx('num fitcell__delta', `tone-${tone}`)} title="Change against the generic figure, in points"><span aria-hidden>{toneArrow(tone)}</span> {fmtSigned(r.delta)}</span>
    </span>
  );
}

function ParDelta({ r }: { r: Row }) {
  if (r.dPar === null) return <span className="effcell__delta" />;
  const tone = deltaTone(r.dPar);
  return <span className={cx('num effcell__delta', `tone-${tone}`)} data-testid="vs-par" title={`${fmtSigned(r.dPar)} points against the median ${classLabel(r.item.cls).toLowerCase()} (${fmtPct(r.par!)})`}>{fmtSigned(r.dPar)}</span>;
}

const TableRow = memo(function TableRow({ r, champName, open, linkSearch, onOpen, onAdd }: {
  r: Row; champName?: string; open: boolean; linkSearch: string; onOpen: (id: number) => void; onAdd: (item: UiItem) => void;
}) {
  const { item } = r;
  const ranked = item.rankable;
  const tone = toneVs(r.gEff, r.par);
  const click = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let the link open a new tab
    e.preventDefault();
    onOpen(item.id);
  };
  const key = (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter') { e.preventDefault(); onOpen(item.id); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus(); }
  };
  return (
    <tr className={cx('erow', open && 'is-open', !ranked && 'erow--unranked')} onClick={click} onKeyDown={key} tabIndex={0} data-item={item.id} data-rankable={ranked}
      aria-label={`${item.name}, ${r.gEff != null ? fmtPct(r.gEff) + ' efficient' : 'efficiency not applicable'}${ranked ? '' : ', not ranked'}`}>
      <th scope="row" className="col-item">
        <span className="itemcell">
          <ItemIcon item={item} size={32} />
          <span className="itemcell__text">
            <Link className="itemcell__name" to={{ pathname: `/items/${item.id}`, search: linkSearch }} tabIndex={-1} title={item.name}>{item.name}</Link>
            <span className="itemcell__meta">{classLabel(item.cls)}{item.stats.slice(0, 5).map(([s]) => <StatTag key={s} stat={s} />)}</span>
          </span>
        </span>
      </th>
      <td className="r col-cost"><Gold value={r.cost} className="cost" /></td>
      <td className="r col-stats"><Gold value={r.gStat} /></td>
      <td className="r col-passive"><PassiveCell r={r} /></td>
      <td className="r col-total">
        <Gold value={r.gTotal} />
        <span className="total-split num">{fmtGold(r.gStat)}{Math.abs(r.gPassive) > 0.5 && <> {r.gPassive < 0 ? '−' : '+'} {fmtGold(Math.abs(r.gPassive))}{r.est ? '~' : ''}</>}</span>
      </td>
      {ranked ? (
        <>
          <td className="col-eff">
            <span className="effcell">
              <span className={cx('num effcell__pct', `tone-${tone}`)} data-testid="eff">{fmtEff(r.gEff)}</span>
              <ParDelta r={r} />
              <BulletBar stat={r.gStat} total={r.gTotal} cost={r.cost} par={r.par} />
            </span>
          </td>
          <td className="r col-fit" title={champName ? undefined : 'Pick a champion to see adjusted values'}><FitCell r={r} /></td>
        </>
      ) : (
        <td className="col-unranked" colSpan={2}>
          <span className="unranked-eff">
            <span className="num dim" data-testid="eff">{fmtEff(r.gEff)}</span>
            {champName && r.cEff != null && <span className="num dim">· {fmtEff(r.cEff)} for {champName}</span>}
            <span className="tag">not ranked</span>
          </span>
          {item.costNote && <span className="costnote" data-testid="costnote">{item.costNote}</span>}
        </td>
      )}
      <td className="col-add">
        <button type="button" className="btn btn--ghost btn--icon addbtn" onClick={() => onAdd(item)} disabled={!item.purchasable} aria-label={`Add ${item.name} to the build`} title="Add to build" tabIndex={-1}>+</button>
      </td>
    </tr>
  );
});

const Card = memo(function Card({ r, champName, onOpen }: { r: Row; champName?: string; onOpen: (id: number) => void }) {
  const { item } = r;
  const ranked = item.rankable;
  const tone = ranked ? toneVs(r.gEff, r.par) : 'par';
  return (
    <li>
      <button type="button" className={cx('card', !ranked && 'card--unranked')} onClick={() => onOpen(item.id)} data-item={item.id} data-rankable={ranked}>
        <ItemIcon item={item} size={40} />
        <span className="card__main">
          <span className="card__top">
            <span className="card__name">{item.name}</span>
            <span className={cx('num card__eff', ranked ? `tone-${tone}` : 'dim')} data-testid="eff">{fmtEff(r.gEff)}{ranked && r.dPar !== null && <small className="card__delta"> {fmtSigned(r.dPar)}</small>}</span>
          </span>
          <span className="card__line">
            <span className="num"><span className="cost">{fmtGold(r.cost)}</span> → {fmtGold(r.gTotal)}<span className="unit">g</span></span>
            {ranked && r.cost > 0 ? <BulletBar stat={r.gStat} total={r.gTotal} cost={r.cost} par={r.par} /> : <span className="tag">not ranked</span>}
          </span>
          <span className="card__line card__sub num">
            {classLabel(item.cls)} · stats {fmtGold(r.gStat)}{r.hasPassive && (r.valued ? <> {r.gPassive < 0 ? '−' : '+'} passive {fmtGold(Math.abs(r.gPassive))}{r.est ? '~' : ''}</> : ' · passive not valued')}
          </span>
          {!ranked && item.costNote && <span className="card__line costnote" data-testid="costnote">{item.costNote}</span>}
          {champName && r.cEff !== null && r.delta !== null && (
            <span className="card__line card__fit num">
              For {champName} {fmtPct(r.cEff)}
              <span className={`tone-${deltaTone(r.delta)}`}>{toneArrow(deltaTone(r.delta))} {fmtSigned(r.delta)}</span>
            </span>
          )}
        </span>
      </button>
    </li>
  );
});
