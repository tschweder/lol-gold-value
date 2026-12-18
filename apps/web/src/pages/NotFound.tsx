import { Link } from 'react-router-dom';
import { carriedSearch, useQuery } from '@/state/url';
import { useMeta } from '@/lib/meta';

export default function NotFound() {
  const { params } = useQuery();
  const search = carriedSearch(params);
  useMeta({ title: 'Page not found', noindex: true });
  return (
    <div className="page page--404">
      <div className="wrap">
        <p className="label">404</p>
        <h1>There is nothing at this address</h1>
        <p className="muted">The link may be mistyped, or it points at something that is not in this patch.</p>
        <p className="page-404__links">
          <Link className="btn btn--primary" to={{ pathname: '/', search }}>Workbench</Link>
          <Link className="btn" to={{ pathname: '/items', search }}>All items</Link>
          <Link className="btn btn--ghost" to={{ pathname: '/guide', search }}>Guide</Link>
        </p>
      </div>
    </div>
  );
}
