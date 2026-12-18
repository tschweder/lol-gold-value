/**
 * Tablist + panel with roving focus (←/→ move and select), shared by every tabbed view. Ids and test ids are the
 * caller's so moved views keep their existing selectors.
 */
import type { ReactNode } from 'react';
import { cx } from '@/lib/format';
import { Kbd } from './ui';

export interface TabDef<T extends string> { id: T; title: ReactNode; sum?: ReactNode; testid?: string; hotkey?: string }

export function Tabs<T extends string>({ tabs, value, onChange, label, idPrefix, panelId, className }: {
  tabs: TabDef<T>[]; value: T; onChange: (id: T) => void; label: string; idPrefix: string; panelId: string; className?: string;
}) {
  return (
    <div className={cx('tabs', className)} role="tablist" aria-label={label}>
      {tabs.map((t, i) => (
        <button key={t.id} type="button" role="tab" id={`${idPrefix}${t.id}`} aria-selected={value === t.id} aria-controls={panelId} tabIndex={value === t.id ? 0 : -1}
          className="tab" onClick={() => onChange(t.id)} data-testid={t.testid}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length].id;
            onChange(n);
            document.getElementById(`${idPrefix}${n}`)?.focus();
          }}>
          <span className="tab__title">{t.title}</span>
          {t.sum !== undefined && <span className="tab__sum">{t.sum}</span>}
          {t.hotkey && <span className="tab__key hide-mobile"><Kbd>{t.hotkey}</Kbd></span>}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({ id, labelledBy, className, children }: { id: string; labelledBy: string; className?: string; children: ReactNode }) {
  return <div className={cx('tabpanel', className)} role="tabpanel" id={id} aria-labelledby={labelledBy}>{children}</div>;
}
