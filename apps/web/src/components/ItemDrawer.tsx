import { useLocation } from 'react-router-dom';
import { useQuery } from '@/state/url';
import { ItemDetail } from './ItemDetail';
import { useDialogFocus, useHotkey, useIsMobile, useLockBodyScroll } from './ui';

/** Item detail as a non-modal right-hand drawer (a full-height sheet on phones), driven by `?item=<id>`. */
export function ItemDrawer() {
  const { params, set } = useQuery();
  const loc = useLocation();
  const raw = params.get('item');
  const id = raw ? Number(raw) : NaN;
  const open = Number.isInteger(id) && !loc.pathname.startsWith('/items/');
  if (!open) return null;
  return <DrawerPanel key={id} id={id} onClose={() => set({ item: null })} />;
}

function DrawerPanel({ id, onClose }: { id: number; onClose: () => void }) {
  const mobile = useIsMobile();
  const ref = useDialogFocus<HTMLElement>(true, { trap: mobile });
  useLockBodyScroll(mobile);
  useHotkey('Escape', onClose);
  return (
    <aside className="drawer" role="dialog" aria-modal={mobile} aria-labelledby="drawer-title" ref={ref} tabIndex={-1} data-testid="item-drawer">
      <ItemDetail itemId={id} variant="drawer" onClose={onClose} />
    </aside>
  );
}
