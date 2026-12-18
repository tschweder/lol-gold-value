// Tooltip template parser. Riot tooltips mark what a number means with tags
// (<magicDamage>, <physicalDamage>, <trueDamage>, <healing>, <shield>, ...), which is
// the main signal for turning a named calculation into a damage / heal / shield part.

export interface TipRef {
  raw: string;        // text between the delimiters
  name: string;       // referenced calculation / data value (lower-case)
  mult: number;       // "*100" style multiplier inside the placeholder
  tags: string[];     // enclosing tag stack, innermost last (lower-case)
  inTag: string;      // text inside the innermost enclosing semantic tag
  sentence: string;   // plain sentence with placeholders shown as {name}
  after: string;      // sentence text after this placeholder
  before: string;     // sentence text before this placeholder
  sentenceIndex: number;
  section: 'passive' | 'active' | 'toggle' | null;
  order: number;
}
export interface ParsedTooltip { refs: TipRef[]; plain: string; sentences: string[] }

const TOKEN = /<br\s*\/?>|<\/?[a-zA-Z][^>]*>|@[^@<>\s][^@<>]*@|\{\{[^}]+\}\}/g;

export function parseTooltip(raw: string): ParsedTooltip {
  const refs: (TipRef & { pos: number; tagStart: number; tagEnd: number })[] = [];
  let flat = '';
  const stack: { tag: string; start: number }[] = [];
  const tagSpans: { tag: string; start: number; end: number }[] = [];
  let section: TipRef['section'] = null;
  let last = 0;
  let order = 0;
  const src = raw ?? '';
  for (const m of src.matchAll(TOKEN)) {
    flat += src.slice(last, m.index);
    last = m.index! + m[0].length;
    const tok = m[0];
    if (/^<br/i.test(tok)) { flat += ' ¶ '; continue; }
    if (tok.startsWith('</')) {
      const tag = tok.slice(2, -1).trim().toLowerCase();
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i].tag === tag) { tagSpans.push({ tag, start: stack[i].start, end: flat.length }); stack.splice(i, 1); break; }
      continue;
    }
    if (tok.startsWith('<')) {
      const tag = tok.slice(1, -1).trim().split(/\s/)[0].toLowerCase();
      if (tag === 'li') flat += ' ¶ ';
      if (!tok.endsWith('/>')) stack.push({ tag, start: flat.length });
      if (tag === 'spellpassive' || tag === 'passive') section = 'passive';
      else if (tag === 'spellactive' || tag === 'active') section = 'active';
      else if (tag === 'toggle') section = 'toggle';
      continue;
    }
    const inner = tok.startsWith('@') ? tok.slice(1, -1) : tok.slice(2, -2);
    const em = /^\s*([A-Za-z0-9_.:{}]+?)\s*(?:\*\s*(-?[\d.]+)\s*)?$/.exec(inner);
    const name = (em ? em[1] : inner.trim()).toLowerCase();
    const mult = em && em[2] ? Number(em[2]) : 1;
    const pos = flat.length;
    flat += `{${name}}`;
    refs.push({ raw: inner, name, mult, tags: stack.map((s) => s.tag), inTag: '', sentence: '', after: '', before: '', sentenceIndex: -1, section, order: order++, pos, tagStart: stack.length ? stack[stack.length - 1].start : -1, tagEnd: -1 });
  }
  flat += src.slice(last);
  // sentence boundaries
  const bounds: number[] = [0];
  const re = /\.(?=\s|$)|¶/g;
  for (const m of flat.matchAll(re)) bounds.push(m.index! + 1);
  bounds.push(flat.length);
  const sentences: string[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) sentences.push(flat.slice(bounds[i], bounds[i + 1]).replace(/¶/g, '').replace(/\s+/g, ' ').trim());
  // compact index: empty sentences (double line breaks) do not count as distance
  const compactIdx: number[] = [];
  { let c = -1; for (const s of sentences) { if (s.replace(/[^a-z0-9{]/gi, '') !== '') c++; compactIdx.push(Math.max(0, c)); } }
  for (const ref of refs) {
    let si = 0;
    while (si + 1 < bounds.length - 1 && bounds[si + 1] <= ref.pos) si++;
    ref.sentenceIndex = compactIdx[si];
    const s0 = bounds[si], s1 = bounds[si + 1];
    ref.sentence = sentences[si];
    ref.before = flat.slice(s0, ref.pos).replace(/¶/g, '').replace(/\s+/g, ' ');
    ref.after = flat.slice(ref.pos + ref.name.length + 2, s1).replace(/¶/g, '').replace(/\s+/g, ' ');
    const span = tagSpans.filter((t) => t.start <= ref.pos && t.end >= ref.pos).sort((a, b) => b.start - a.start)[0];
    ref.inTag = span ? flat.slice(span.start, span.end).replace(/\s+/g, ' ') : '';
  }
  const plain = flat.replace(/\s*¶\s*/g, ' / ').replace(/\s+/g, ' ').trim();
  return { refs: refs.map(({ pos, tagStart, tagEnd, ...rest }) => rest), plain, sentences };
}
