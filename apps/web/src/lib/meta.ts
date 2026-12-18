import { useEffect } from 'react';

const SITE = 'Gold Value';

function setMeta(selector: string, attr: 'content' | 'href', value: string, create?: () => HTMLElement): void {
  let el = document.head.querySelector<HTMLElement>(selector);
  if (!el && create) { el = create(); document.head.appendChild(el); }
  el?.setAttribute(attr, value);
}

/**
 * Per-route <title>, description, canonical and Open Graph tags. The static
 * shells written by scripts/postbuild.mjs carry the same values for crawlers
 * that do not run scripts; this keeps them right while navigating in the app.
 */
export function useMeta({ title, description, noindex }: { title: string; description?: string; noindex?: boolean }): void {
  useEffect(() => {
    const full = title.includes(SITE) ? title : `${title} — ${SITE}`;
    document.title = full;
    const url = `${location.origin}${location.pathname}`;
    setMeta('meta[property="og:title"]', 'content', full);
    setMeta('meta[property="og:url"]', 'content', url);
    setMeta('link[rel="canonical"]', 'href', url);
    if (description) {
      setMeta('meta[name="description"]', 'content', description);
      setMeta('meta[property="og:description"]', 'content', description);
    }
    setMeta('meta[name="robots"]', 'content', noindex ? 'noindex' : 'index, follow', () => { const m = document.createElement('meta'); m.setAttribute('name', 'robots'); return m; });
  }, [title, description, noindex]);
}
