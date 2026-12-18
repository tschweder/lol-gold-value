/**
 * Popover anchored to a button (Escape and outside clicks close it; focus returns to the button), and `Help`: the one
 * "(?)" explanation popover of the site. Generalised from the match page's method popover.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cx } from '@/lib/format';
import { useDialogFocus } from './ui';

export function Popover({ label, title, children, testid, className, buttonClass = 'btn btn--sm btn--ghost', align = 'right' }: {
  label: ReactNode; title: string; children: ReactNode; testid?: string; className?: string; buttonClass?: string; align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const pop = useDialogFocus<HTMLDivElement>(open, { trap: false });
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    const onDown = (e: MouseEvent) => { if (!pop.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, [open, pop]);
  return (
    <span className={cx('mpop', className)}>
      <button ref={btn} type="button" className={cx(buttonClass, 'mpop__btn')} aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen((o) => !o)} data-testid={testid ? `${testid}-open` : undefined}>
        {label}
      </button>
      {open && (
        <div ref={pop} className={cx('mpop__panel', align === 'left' && 'mpop__panel--left')} role="dialog" aria-label={title} tabIndex={-1} data-testid={testid ? `${testid}-popover` : undefined}>
          <div className="mpop__head"><strong>{title}</strong><button type="button" className="btn btn--icon btn--sm btn--ghost" aria-label="Close" onClick={() => { setOpen(false); btn.current?.focus(); }}>×</button></div>
          <div className="mpop__body">{children}</div>
        </div>
      )}
    </span>
  );
}

/** "(?)" next to a headline; `label` adds words after the mark ("How is this estimated?"). */
export function Help({ title, children, label, testid, align }: { title: string; children: ReactNode; label?: ReactNode; testid?: string; align?: 'left' | 'right' }) {
  return (
    <Popover title={title} testid={testid ?? 'help'} align={align} buttonClass={label ? 'btn btn--sm btn--ghost' : 'help-btn'}
      label={<><span className="mpop__q" aria-hidden>?</span>{label ?? <span className="sr-only">About {title.toLowerCase()}</span>}</>}>
      {children}
    </Popover>
  );
}
