/**
 * Bottom sheet for phones: veil, Escape and outside click close, focus trapped, page scroll locked, portalled to
 * <body> (sticky columns create stacking contexts that would trap a fixed overlay). `bare`: the child is already a
 * dialog with its own head (the item picker) — only the veil is added.
 */
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus, useHotkey, useLockBodyScroll } from './ui';

export function Sheet({ title, ariaLabel, onClose, children, testid, done = 'Done', doneClass = 'btn', bare }: {
  title?: string; ariaLabel?: string; onClose: () => void; children: ReactNode; testid?: string; done?: string; doneClass?: string; bare?: boolean;
}) {
  const ref = useDialogFocus<HTMLDivElement>(!bare, { trap: true });
  useLockBodyScroll(!bare);
  useHotkey('Escape', onClose, !bare);
  return createPortal(
    <div className="veil veil--sheet" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      {bare ? children : (
        <div className="sheet" role="dialog" aria-modal="true" aria-label={ariaLabel ?? title} ref={ref} tabIndex={-1} data-testid={testid}>
          <header className="sheet__head"><h2>{title}</h2><button type="button" className={doneClass} onClick={onClose}>{done}</button></header>
          <div className="sheet__body">{children}</div>
        </div>
      )}
    </div>,
    document.body,
  );
}
