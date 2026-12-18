import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { ChampionKit } from '@/engine';
import { championIconUrl, type UiItem } from '@/engine/view';
import { cx, fmtGold } from '@/lib/format';
import { statMeta } from '@/lib/stats';

// ───────────── Segmented control (radiogroup) ─────────────

export interface SegOption<T extends string> { value: T; label: ReactNode; title?: string }

export function Segmented<T extends string>({ value, options, onChange, label, size = 'md', className }: {
  value: T; options: SegOption<T>[]; onChange: (v: T) => void; label: string; size?: 'sm' | 'md'; className?: string;
}) {
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = options.findIndex((o) => o.value === value);
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = options[(i + d + options.length) % options.length];
    onChange(next.value);
    const el = e.currentTarget.querySelector<HTMLElement>(`[data-value="${next.value}"]`);
    el?.focus();
  };
  return (
    <div className={cx('seg', size === 'sm' && 'seg--sm', className)} role="radiogroup" aria-label={label} onKeyDown={onKey}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1}
          data-value={o.value} title={o.title} className="seg__btn" onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ───────────── Chip, key cap, badges ─────────────

export function Chip({ pressed, onClick, children, title, count }: { pressed: boolean; onClick: () => void; children: ReactNode; title?: string; count?: number }) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} onClick={onClick} title={title}>
      {children}{count !== undefined && <span className="chip__count">{count}</span>}
    </button>
  );
}

export const Kbd = ({ children }: { children: ReactNode }) => <kbd className="kbd">{children}</kbd>;

const GRADE_TITLE = {
  A: 'Grade A — pure arithmetic (stat grants with a certain uptime)',
  B: 'Grade B — modelled in the selected fight scenario',
  C: 'Grade C — an estimate: a judgment call you can adjust',
} as const;

export function GradeBadge({ grade, verbose }: { grade: 'A' | 'B' | 'C'; verbose?: boolean }) {
  return (
    <span className={cx('grade', `grade--${grade.toLowerCase()}`)} title={GRADE_TITLE[grade]}>
      {grade}{(verbose || grade === 'C') && <span className="grade__word">{grade === 'C' ? 'est.' : grade === 'B' ? 'modelled' : 'exact'}</span>}
    </span>
  );
}

/** The estimate mark: a dotted "est." — values that rest on grade-C estimates (judgment calls you can adjust). */
export const Est = ({ title = 'Includes grade C estimates — judgment calls you can adjust' }: { title?: string }) => (
  <abbr className="est" title={title} aria-label="includes estimates">est.</abbr>
);

export function StatTag({ stat }: { stat: string }) {
  const m = statMeta(stat);
  return <span className="stat-tag" title={m.label}>{m.abbr}</span>;
}

// ───────────── Numbers ─────────────

/** Gold amount in tabular mono with a dim unit. */
export function Gold({ value, signed, className }: { value: number; signed?: boolean; className?: string }) {
  const r = Math.round(value);
  return (
    <span className={cx('num', className)}>
      {signed && r > 0 ? '+' : ''}{fmtGold(r)}<span className="unit">g</span>
    </span>
  );
}

// ───────────── Icons (self-hosted images) ─────────────

function Img({ src, size, alt, className, initial }: { src: string; size: number; alt: string; className?: string; initial: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (failed) return <span className={cx('icon icon--missing', className)} style={{ width: size, height: size, fontSize: Math.max(10, size * 0.4) }} aria-hidden={alt === ''}>{initial}</span>;
  return <img className={cx('icon', className)} src={src} width={size} height={size} alt={alt} loading="lazy" decoding="async" draggable={false} onError={() => setFailed(true)} />;
}

export const ItemIcon = ({ item, size = 32, className }: { item: Pick<UiItem, 'iconUrl' | 'name'>; size?: number; className?: string }) =>
  <Img src={item.iconUrl} size={size} alt="" className={className} initial={item.name.charAt(0)} />;

export const ChampIcon = ({ kit, size = 32, className }: { kit: Pick<ChampionKit, 'icon' | 'id' | 'name'>; size?: number; className?: string }) =>
  <Img src={championIconUrl(kit)} size={size} alt="" className={cx('icon--champ', className)} initial={kit.name.charAt(0)} />;

// ───────────── States ─────────────

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty" role="status">
      <p className="empty__title">{title}</p>
      {children && <p className="empty__body">{children}</p>}
      {action}
    </div>
  );
}

export const Skeleton = ({ w = '100%', h = 14 }: { w?: number | string; h?: number }) => <span className="skel" style={{ width: w, height: h }} aria-hidden />;

export function SectionLabel({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return <div className="section-label"><h2>{children}</h2>{aside && <span className="section-label__aside">{aside}</span>}</div>;
}

// ───────────── Hooks ─────────────

export function useMediaQuery(query: string): boolean {
  const [match, setMatch] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false));
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}
export const useIsMobile = () => useMediaQuery('(max-width: 767px)');

const isTyping = (el: EventTarget | null) => el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

/** Global single-key shortcut that never fires while typing or with a modifier held. */
export function useHotkey(key: string | string[], handler: (e: globalThis.KeyboardEvent) => void, enabled = true) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!enabled) return;
    const keys = Array.isArray(key) ? key : [key];
    const on = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey) return;
      const combo = `${e.ctrlKey || e.metaKey ? 'mod+' : ''}${e.key.length === 1 ? e.key.toLowerCase() : e.key}`;
      if (!keys.includes(combo)) return;
      if (isTyping(e.target) && !combo.startsWith('mod+') && e.key !== 'Escape') return;
      if (isTyping(e.target) && combo === 'mod+z') return; // leave native text undo alone
      ref.current(e);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [enabled, Array.isArray(key) ? key.join('|') : key]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Focus the first focusable child on mount, keep Tab inside, restore focus on unmount. */
export function useDialogFocus<T extends HTMLElement>(active: boolean, opts?: { trap?: boolean; initial?: string }) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    const prev = document.activeElement as HTMLElement | null;
    const focusables = () => (root ? [...root.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null) : []);
    const first = (opts?.initial && root?.querySelector<HTMLElement>(opts.initial)) || root;
    first?.focus({ preventScroll: true });
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!opts?.trap || e.key !== 'Tab' || !root) return;
      const f = focusables();
      if (!f.length) return;
      const a = document.activeElement;
      if (e.shiftKey && (a === f[0] || !root.contains(a))) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (a === f[f.length - 1] || !root.contains(a))) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (prev && document.contains(prev)) prev.focus({ preventScroll: true });
    };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

export function useLockBodyScroll(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = prev; };
  }, [active]);
}

export { useId };
