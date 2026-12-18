import { Link, useParams } from 'react-router-dom';
import { ContextChip } from '@/components/context/ContextChip';
import { ItemDetail } from '@/components/ItemDetail';
import { useApp } from '@/state/app';
import { carriedSearch, useQuery } from '@/state/url';
import { useMeta } from '@/lib/meta';

export default function ItemPage() {
  const { id } = useParams();
  const { view } = useApp();
  const { params } = useQuery();
  const itemId = Number(id);
  const item = view.itemById.get(itemId);
  useMeta({
    title: item ? `${item.name} — gold value and efficiency` : 'Item not found',
    description: item ? `What ${item.name} (${item.cost.toLocaleString('en-US')} g) is worth in gold: every stat, each passive with its derivation, and the value for the champion you play.` : undefined,
    noindex: !item,
  });
  return (
    <div className="page page--item">
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to={{ pathname: '/items', search: carriedSearch(params) }}>Items</Link><span aria-hidden>/</span><span aria-current="page">{item?.name ?? 'Not found'}</span>
        </nav>
        <ContextChip />
        <ItemDetail key={itemId} itemId={itemId} variant="page" />
      </div>
    </div>
  );
}
