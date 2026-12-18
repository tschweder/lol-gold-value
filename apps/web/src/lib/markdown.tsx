import { Fragment, type ReactNode } from 'react';

/**
 * Small, dependency-free Markdown renderer for the methodology text (headings,
 * paragraphs, lists, fenced code, GFM tables, block quotes, rules; inline code,
 * bold, italic, links). Output is React elements — no HTML injection.
 */
export interface Heading { level: number; text: string; id: string }

export const slugify = (s: string): string => s.toLowerCase().replace(/`/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  // `_emphasis_` only at word boundaries (GFM): CONSTANTS.HOLDER_AVG_HEALTH stays one word.
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|((?<![\w])_[^_\s][^_]*_(?![\w]))|(\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0; let m: RegExpExecArray | null; let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0]; const key = `${keyBase}-${i++}`;
    if (tok.startsWith('`')) out.push(<code key={key}>{tok.slice(1, -1)}</code>);
    else if (tok.startsWith('**')) out.push(<strong key={key}>{inline(tok.slice(2, -2), key)}</strong>);
    else if (tok.startsWith('[')) {
      const mm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok)!;
      const href = mm[2];
      const safe = /^(https?:|#|\/|mailto:)/.test(href);
      out.push(safe ? <a key={key} href={href} {...(/^https?:/.test(href) ? { target: '_blank', rel: 'noreferrer noopener' } : {})}>{inline(mm[1], key)}</a> : mm[1]);
    } else out.push(<em key={key}>{inline(tok.slice(1, -1), key)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const splitRow = (line: string): string[] => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));

export function renderMarkdown(src: string, opts?: { idPrefix?: string; skipTitle?: boolean }): { nodes: ReactNode[]; headings: Heading[] } {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const nodes: ReactNode[] = [];
  const headings: Heading[] = [];
  const prefix = opts?.idPrefix ?? '';
  const used = new Set<string>();
  let i = 0; let k = 0; let titleSkipped = false;
  const isBlockStart = (l: string) => /^(#{1,6} |```|>|\s*[-*+] |\s*\d+[.)] |\|)/.test(l) || /^(-{3,}|\*{3,})\s*$/.test(l);

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const key = `b${k++}`;
    const h = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line);
    if (h) {
      i++;
      const level = h[1].length;
      if (level === 1 && opts?.skipTitle && !titleSkipped) { titleSkipped = true; continue; }
      let id = prefix + slugify(h[2]);
      while (used.has(id)) id += '-2';
      used.add(id);
      headings.push({ level, text: h[2].replace(/[`*_]/g, ''), id });
      const Tag = `h${Math.min(6, Math.max(2, level))}` as 'h2';
      nodes.push(<Tag key={key} id={id}>{inline(h[2], key)}</Tag>);
      continue;
    }
    if (line.startsWith('```')) {
      const buf: string[] = []; i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++;
      nodes.push(<pre key={key} tabIndex={0}><code>{buf.join('\n')}</code></pre>);
      continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) { i++; nodes.push(<hr key={key} />); continue; }
    if (line.startsWith('|') && i + 1 < lines.length && /^\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const head = splitRow(line); i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(splitRow(lines[i++]));
      nodes.push(
        <div className="md-table" key={key} tabIndex={0} role="region" aria-label="Table">
          <table className="ledger">
            <thead><tr>{head.map((c, j) => <th key={j} scope="col">{inline(c, `${key}h${j}`)}</th>)}</tr></thead>
            <tbody>{rows.map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j} className={/^[\d.,+\-−×%\s]+(g|%|s)?$/.test(c) ? 'r num' : undefined}>{inline(c, `${key}r${ri}c${j}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (line.startsWith('>')) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''));
      nodes.push(<blockquote key={key}>{inline(buf.join(' '), key)}</blockquote>);
      continue;
    }
    const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      const ordered = /\d/.test(li[2]);
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]);
        if (m) { items.push(m[3]); i++; }
        else if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && items.length) { items[items.length - 1] += ' ' + lines[i].trim(); i++; }
        else break;
      }
      const L = ordered ? 'ol' : 'ul';
      nodes.push(<L key={key}>{items.map((t, j) => <li key={j}>{inline(t, `${key}i${j}`)}</li>)}</L>);
      continue;
    }
    const buf: string[] = [line]; i++;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) buf.push(lines[i++]);
    nodes.push(<p key={key}>{inline(buf.join(' '), key)}</p>);
  }
  return { nodes: nodes.map((n, j) => <Fragment key={j}>{n}</Fragment>), headings };
}
