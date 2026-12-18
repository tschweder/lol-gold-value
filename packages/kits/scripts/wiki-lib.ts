// Parser for League wiki ability templates (Template:Data <Champion>/<Ability>).
// The wikitext is treated as untrusted data: it is only tokenised with string
// functions and a tiny arithmetic parser — nothing is evaluated or executed.

export interface WikiTerm { coeff: number[]; unit: string; stat: string | null }
export interface WikiLine { label: string; field: string; base: number[] | null; ratios: WikiTerm[]; raw: string; perLevel?: boolean }
export interface WikiAbility {
  title: string;
  skill: string;
  fields: Record<string, string>;
  cooldown: number[] | null;
  recharge: number[] | null;
  staticCooldown: number | null;
  cost: number[] | null;
  costType: string;
  cdStart: string;
  lines: WikiLine[];
  toggle: boolean;
  onHitEffects: boolean;
  targeting: string;
  affects: string;
  damageType: string;
}

/** Split template body into |key = value fields (top level only). */
export function parseFields(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  let depth = 0;
  let cur = '';
  const parts: string[] = [];
  for (let i = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; cur += two; i++; continue; }
    if (two === '}}' || two === ']]') { depth--; cur += two; i++; continue; }
    if (text[i] === '|' && depth === 1) { parts.push(cur); cur = ''; continue; }
    cur += text[i];
  }
  parts.push(cur);
  for (const p of parts) {
    const m = /^\s*([a-z0-9 _]+?)\s*=([\s\S]*)$/i.exec(p);
    if (m) out[m[1].trim().toLowerCase()] = m[2].trim();
  }
  return out;
}

function arith(text: string): number {
  let p = 0;
  const sk = () => { while (p < text.length && /\s/.test(text[p])) p++; };
  const atom = (): number => {
    sk();
    if (text[p] === '(') { p++; const v = sum(); sk(); if (text[p] === ')') p++; return v; }
    if (text[p] === '-') { p++; return -atom(); }
    const mm = /^(?:\d+\.?\d*|\.\d+)/.exec(text.slice(p));
    if (!mm) throw new Error('arith: ' + text);
    p += mm[0].length;
    return Number(mm[0]);
  };
  const prod = (): number => {
    let v = atom();
    for (;;) { sk(); if (text[p] === '*') { p++; v *= atom(); } else if (text[p] === '/') { p++; v /= atom(); } else return v; }
  };
  const sum = (): number => {
    let v = prod();
    for (;;) { sk(); if (text[p] === '+') { p++; v += prod(); } else if (text[p] === '-') { p++; v -= prod(); } else return v; }
  };
  const v = sum();
  sk();
  if (p < text.length) throw new Error('arith trailing: ' + text);
  return v;
}
const tryArith = (t: string): number | null => { try { const v = arith(t.trim()); return Number.isFinite(v) ? v : null; } catch { return null; } };

/** {{ap|A to B}} / {{ap|A to B N}} / {{ap|a|b|c}} / plain number -> per-rank values (n ranks). */
export function progression(inner: string, n: number): number[] | null {
  const args = inner.split('|').map((x) => x.trim()).filter((x) => x !== '' && !/^[a-z0-9 ]+=/i.test(x));
  if (args.length === 0) return null;
  if (args.length === 1) {
    const m = /^(.+?)\s+to\s+(.+?)(?:\s+(\d+))?$/.exec(args[0]);
    if (m) {
      const a = tryArith(m[1]), b = tryArith(m[2]);
      const cnt = m[3] ? Number(m[3]) : n;
      if (a === null || b === null) return null;
      const full = Array.from({ length: cnt }, (_, i) => (cnt === 1 ? a : a + ((b - a) * i) / (cnt - 1)));
      return fit(full, n);
    }
    const v = tryArith(args[0]);
    return v === null ? null : Array(n).fill(v);
  }
  const vals = args.map(tryArith);
  if (vals.some((v) => v === null)) return null;
  return fit(vals as number[], n);
}
function fit(vals: number[], n: number): number[] {
  if (vals.length === n) return vals;
  if (vals.length > n) return vals.slice(0, n);
  return [...vals, ...Array(n - vals.length).fill(vals[vals.length - 1])];
}

/** Find top-level {{name|...}} templates in a string. */
export function templates(text: string, name: string): string[] {
  const out: string[] = [];
  const open = '{{' + name + '|';
  let i = 0;
  while ((i = text.indexOf(open, i)) >= 0) {
    let depth = 0;
    let j = i;
    for (; j < text.length; j++) {
      if (text.startsWith('{{', j)) { depth++; j++; } else if (text.startsWith('}}', j)) { depth--; j++; if (depth === 0) break; }
    }
    out.push(text.slice(i + open.length, j - 1));
    i = j + 1;
  }
  return out;
}
function splitTop(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < text.length; i++) {
    const two = text.slice(i, i + 2);
    if (two === '{{' || two === '[[') { depth++; cur += two; i++; continue; }
    if (two === '}}' || two === ']]') { depth--; cur += two; i++; continue; }
    if (text[i] === '|' && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += text[i];
  }
  out.push(cur);
  return out;
}
const strip = (s: string) => s.replace(/\{\{fd\|([^}|]+)\}\}/g, '$1').replace(/'''?/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1');

export function unitToStat(unitRaw: string): string | null {
  const u = unitRaw.toLowerCase().replace(/\{\{[a-z]+\|/g, ' ').replace(/[{}|]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/per 100/.test(u)) return 'per100:' + (/ap/.test(u) ? 'ap' : /bonus ad/.test(u) ? 'bonusAd' : /ad/.test(u) ? 'ad' : '?');
  if (/target'?s? (max|maximum) health|of the target's maximum|enemy'?s? max/.test(u)) return 'targetMaxHealth';
  if (/target'?s? current health/.test(u)) return 'targetCurrentHealth';
  if (/target'?s? missing health/.test(u)) return 'targetMissingHealth';
  if (/bonus health/.test(u)) return 'bonusHealth';
  if (/missing health/.test(u)) return 'missingHealth';
  if (/current health/.test(u)) return 'currentHealth';
  if (/(max|maximum) health/.test(u)) return 'maxHealth';
  if (/bonus ad\b|bonus attack damage/.test(u)) return 'bonusAd';
  if (/base ad\b/.test(u)) return 'baseAd';
  if (/\bad\b|attack damage/.test(u)) return 'ad';
  if (/\bap\b|ability power/.test(u)) return 'ap';
  if (/bonus armor/.test(u)) return 'bonusArmor';
  if (/armor/.test(u)) return 'armor';
  if (/bonus magic resist/.test(u)) return 'bonusMr';
  if (/magic resist/.test(u)) return 'mr';
  if (/bonus mana/.test(u)) return 'bonusMana';
  if (/mana/.test(u)) return 'maxMana';
  if (/lethality/.test(u)) return 'lethality';
  if (/attack speed/.test(u)) return 'attackSpeed';
  if (/movement speed|move speed/.test(u)) return 'moveSpeed';
  if (/critical strike chance/.test(u)) return 'critChance';
  return null;
}

/** Parse one {{st}} value such as "{{ap|50 to 130}} {{as|(+ 25% AP)}}" into base + ratio terms. */
export function parseValue(valueRaw: string, n: number): { base: number[] | null; ratios: WikiTerm[]; perLevel: boolean } {
  let value = strip(valueRaw);
  const perLevel = /\{\{pp\|/.test(value);
  const ratios: WikiTerm[] = [];
  // "(+ ...)" groups
  const groups: string[] = [];
  value = value.replace(/\(\s*\+\s*((?:[^()]|\([^()]*\))*)\)/g, (_m, g) => { groups.push(g); return ' '; });
  const lead = (txt: string): { coeff: number[] | null; rest: string } => {
    const t = txt.trim();
    const mAp = /^\{\{(?:ap|pp)\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}/.exec(t);
    if (mAp) return { coeff: t.startsWith('{{pp') ? null : progression(mAp[1], n), rest: t.slice(mAp[0].length) };
    const mNum = /^[-\d.]+(?:\s*[*/+-]\s*[\d.]+)*/.exec(t);
    if (mNum) { const v = tryArith(mNum[0]); return { coeff: v === null ? null : Array(n).fill(v), rest: t.slice(mNum[0].length) }; }
    return { coeff: null, rest: t };
  };
  for (let g of groups) {
    // inner "(+ Y% per 100 AP)" inside "(+ X% ... of target's maximum health)"
    g = g.replace(/\{\{as\|\s*\(\s*\+\s*([^()]*)\)\s*\}\}|\(\s*\+\s*([^()]*)\)/g, (_m, a, b) => {
      const inner = lead(String(a ?? b));
      if (inner.coeff) ratios.push({ coeff: inner.coeff, unit: inner.rest.replace(/^\s*%\s*/, '').replace(/[{}]/g, '').trim().slice(0, 60), stat: unitToStat(inner.rest) });
      return ' ';
    });
    const { coeff, rest } = lead(g.replace(/^\{\{as\|/, ''));
    if (!coeff) { ratios.push({ coeff: [], unit: g.slice(0, 60), stat: unitToStat(g) }); continue; }
    ratios.push({ coeff, unit: rest.replace(/^\s*%\s*/, '').replace(/[{}]/g, '').trim().slice(0, 60), stat: unitToStat(rest) });
  }
  // leading term: {{as|...}} wrappers removed
  const head = value.replace(/\{\{as\|/g, ' ').trim();
  const { coeff, rest } = lead(head);
  let base: number[] | null = null;
  if (coeff) {
    const unit = rest.replace(/\}\}/g, ' ').trim();
    if (/^%/.test(unit) && unitToStat(unit)) ratios.unshift({ coeff, unit: unit.replace(/^%\s*/, '').slice(0, 60), stat: unitToStat(unit) });
    else base = coeff;
  }
  return { base, ratios, perLevel };
}

/** {{#vardefine:name|value}} ... {{#var:name}} -> textual substitution (values are numbers / arithmetic). */
export function substituteVars(text: string): string {
  const vars: Record<string, string> = {};
  let t = text;
  for (let guard = 0; guard < 200; guard++) {
    const m = /\{\{#vardefine(?:echo)?:\s*([^|{}]+?)\s*\|((?:[^{}]|\{\{#var:[^{}]+\}\})*)\}\}/.exec(t);
    if (!m) break;
    const echo = /^\{\{#vardefineecho/.test(m[0]);
    let val = m[2].trim().replace(/\{\{#var:\s*([^{}|]+?)\s*\}\}/g, (_x, nme) => vars[nme] ?? '0');
    vars[m[1]] = val;
    t = t.slice(0, m.index) + (echo ? val : '') + t.slice(m.index + m[0].length);
  }
  t = t.replace(/\{\{#var:\s*([^{}|]+?)\s*\}\}/g, (_x, nme) => vars[nme] ?? '0');
  // {{#expr: a*b}} with plain arithmetic
  for (let guard = 0; guard < 200; guard++) {
    const m = /\{\{#expr:\s*([^{}]+)\}\}/.exec(t);
    if (!m) break;
    const v = tryArith(m[1].replace(/round\s*\d+/g, ''));
    t = t.slice(0, m.index) + (v === null ? '0' : String(+v.toFixed(6))) + t.slice(m.index + m[0].length);
  }
  return t;
}

export function parseAbility(title: string, textRaw: string, n: number): WikiAbility {
  const text = substituteVars(textRaw);
  const fields = parseFields(text);
  const lines: WikiLine[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (!/^leveling\d*$/.test(k)) continue;
    for (const st of templates(v, 'st')) {
      const args = splitTop(st);
      for (let i = 0; i + 1 < args.length; i += 2) {
        const label = strip(args[i]).replace(/\{\{[^{}]*\}\}/g, ' ').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
        const pv = parseValue(args[i + 1], n);
        lines.push({ label, field: k, base: pv.base, ratios: pv.ratios, raw: args[i + 1].replace(/\s+/g, ' ').slice(0, 220), ...(pv.perLevel ? { perLevel: true } : {}) });
      }
    }
  }
  const prog = (raw: string | undefined): number[] | null => {
    if (!raw) return null;
    let t = strip(raw).trim();
    const tt = /^\{\{tt\|((?:[^{}|]|\{\{[^{}]*\}\})*)\|/.exec(t);
    if (tt) t = tt[1];
    const ap = /\{\{ap\|([^{}]*)\}\}/.exec(t);
    if (ap) return progression(ap[1], n);
    const num = /^[\d.]+/.exec(t);
    return num ? Array(n).fill(Number(num[0])) : null;
  };
  const desc = Object.entries(fields).filter(([k]) => /^description\d*$/.test(k)).map(([, v]) => v).join(' ');
  return {
    title,
    skill: (fields.skill ?? '').trim(),
    fields,
    cooldown: prog(fields.cooldown),
    recharge: prog(fields.recharge),
    staticCooldown: fields.static ? Number(strip(fields.static).replace(/[^\d.].*$/, '')) || null : null,
    cost: prog(fields.cost),
    costType: strip(fields.costtype ?? '').replace(/\{\{[a-z]+\|/g, '').replace(/[{}]/g, '').trim(),
    cdStart: (fields.cdstart ?? '').trim(),
    lines,
    toggle: /\{\{sbc\|Toggle/i.test(desc),
    onHitEffects: /true/i.test(fields.onhiteffects ?? ''),
    targeting: strip(fields.targeting ?? '').replace(/[{}]/g, ''),
    affects: strip(fields.affects ?? ''),
    damageType: strip(fields.damagetype ?? ''),
  };
}
