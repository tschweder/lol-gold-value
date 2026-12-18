// Shared helpers for the recon scripts. Pure data handling: nothing from the
// downloaded files is ever evaluated or executed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..', '..');
export const RAW = path.join(ROOT, 'data', 'raw');
export const RESEARCH = path.join(ROOT, 'data', 'research');

export const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
export const writeJson = (p, obj) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n');
};

// League bin files hash field / entry names with 32-bit FNV-1a over the
// lower-cased string. CommunityDragon prints unknown hashes as "{xxxxxxxx}".
export function fnv1a(str) {
  let h = 0x811c9dc5;
  const s = str.toLowerCase();
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
export const binHash = (str) => '{' + fnv1a(str).toString(16).padStart(8, '0') + '}';

// Round float32 noise (0.30000001192092896 -> 0.3).
export function r(x, digits = 4) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return x;
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}

// Strip Riot tooltip markup -> plain text.
export function stripMarkup(s) {
  if (!s) return '';
  return s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li>/gi, '\n- ')
    .replace(/%i:[A-Za-z0-9_]+%/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .replace(/ +([.,;:%)])/g, '$1')
    .replace(/\( +/g, '(')
    .trim();
}

// Strip League wiki template markup -> plain text (best effort, for
// comparisons / human reading only).
export function stripWiki(s) {
  if (!s) return '';
  let out = String(s);
  const positional = (a) => a.filter((x) => !/^[a-z0-9 _]+=/i.test(x));
  // Resolve innermost templates first so nested {{rd|{{fd|1.5}}|...}} works.
  for (let guard = 0; guard < 500; guard++) {
    const m = /\{\{([^{}]*)\}\}/.exec(out);
    if (!m) break;
    const parts = m[1].split('|');
    const name = parts[0].trim().toLowerCase();
    const args = positional(parts.slice(1));
    let rep;
    if (name === 'rd') rep = `${args[0]} (melee) / ${args[1]} (ranged)`;
    else if (name === 'fd') rep = args[0] ?? '';
    else if (name === 'g') rep = `${(parts[1] || '').replace(/^text=/, '')} gold`;
    else if (name === 'ft') rep = args[0] ?? '';
    else if (name === 'pp' || name === 'ap') rep = '[' + args.join(' | ') + ']';
    else if (parts.length === 1) rep = '';
    // {{tip|target|display}} shows its last argument; the colour/link helpers
    // ({{as|text|colour}}, {{ai|ability|champion}}, {{ii|item}} ...) show their first.
    else if (name === 'tip' || name === 'tt') rep = name === 'tt' ? args[0] ?? '' : args[args.length - 1] ?? '';
    else if (['as', 'sti', 'stil', 'ii', 'cai', 'ai', 'ci', 'si', 'nie', 'bi', 'ui', 'ri', 'iis', 'sbc', 'csl', 'cis', 'ais'].includes(name)) rep = args[0] ?? '';
    else rep = args.join(' ');
    out = out.slice(0, m.index) + rep + out.slice(m.index + m[0].length);
  }
  return out
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'{2,}/g, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li>/gi, '\n- ')
    .replace(/<[^>]+>/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

// Minimal parser for the Lua table literal used by the League wiki data
// modules ("return { [\"key\"] = value, ... }"). Data only - never executed.
export function parseLuaTable(src) {
  let i = 0;
  const n = src.length;
  const err = (msg) => {
    throw new Error(`lua parse: ${msg} at ${i}: ${JSON.stringify(src.slice(i, i + 60))}`);
  };
  function ws() {
    for (;;) {
      while (i < n && /\s/.test(src[i])) i++;
      if (src.startsWith('--[[', i)) {
        const e = src.indexOf(']]', i);
        i = e < 0 ? n : e + 2;
      } else if (src.startsWith('--', i)) {
        const e = src.indexOf('\n', i);
        i = e < 0 ? n : e + 1;
      } else break;
    }
  }
  function str() {
    const q = src[i++];
    let out = '';
    while (i < n && src[i] !== q) {
      if (src[i] === '\\') {
        const c = src[i + 1];
        i += 2;
        if (c === 'n') out += '\n';
        else if (c === 't') out += '\t';
        else if (c === '\n') out += '\n';
        else out += c;
      } else out += src[i++];
    }
    i++;
    return out;
  }
  function longStr() {
    // [[ ... ]] or [=[ ... ]=]
    const m = /^\[(=*)\[/.exec(src.slice(i, i + 10));
    const close = ']' + m[1] + ']';
    const e = src.indexOf(close, i);
    const out = src.slice(i + m[0].length, e);
    i = e + close.length;
    return out;
  }
  function value() {
    ws();
    const c = src[i];
    if (c === '{') return table();
    if (c === '"' || c === "'") {
      let s = str();
      ws();
      while (src.startsWith('..', i)) {
        i += 2;
        ws();
        s += String(value());
        ws();
      }
      return s;
    }
    if (c === '[' && /^\[=*\[/.test(src.slice(i, i + 10))) return longStr();
    const m = /^[-(]*(?:0x[0-9a-fA-F]+|\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+)[-+*/().\d\s]*/.exec(src.slice(i, i + 120));
    if (m) {
      // Plain number or a constant arithmetic expression such as -5+1000/17.
      const text = m[0].replace(/\s+$/, '');
      i += text.length;
      return arith(text);
    }
    const id = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(src.slice(i, i + 80));
    if (id) {
      i += id[0].length;
      if (id[0] === 'true') return true;
      if (id[0] === 'false') return false;
      if (id[0] === 'nil') return null;
      return { __ident: id[0] };
    }
    err('unexpected token');
  }
  function arith(text) {
    // Tiny recursive-descent evaluator for + - * / and parentheses.
    let p = 0;
    const sk = () => {
      while (p < text.length && /\s/.test(text[p])) p++;
    };
    const atom = () => {
      sk();
      if (text[p] === '(') {
        p++;
        const v = sum();
        sk();
        p++;
        return v;
      }
      if (text[p] === '-') {
        p++;
        return -atom();
      }
      const mm = /^(?:0x[0-9a-fA-F]+|\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+)/.exec(text.slice(p));
      if (!mm) throw new Error('arith: ' + text);
      p += mm[0].length;
      return Number(mm[0]);
    };
    const prod = () => {
      let v = atom();
      for (;;) {
        sk();
        if (text[p] === '*') {
          p++;
          v *= atom();
        } else if (text[p] === '/') {
          p++;
          v /= atom();
        } else return v;
      }
    };
    const sum = () => {
      let v = prod();
      for (;;) {
        sk();
        if (text[p] === '+') {
          p++;
          v += prod();
        } else if (text[p] === '-') {
          p++;
          v -= prod();
        } else return v;
      }
    };
    return sum();
  }
  function table() {
    i++; // {
    const obj = {};
    const arr = [];
    let keyed = false;
    for (;;) {
      ws();
      if (src[i] === '}') {
        i++;
        break;
      }
      if (src[i] === '[' && !/^\[=*\[/.test(src.slice(i, i + 10))) {
        i++;
        ws();
        const k = value();
        ws();
        if (src[i] !== ']') err('expected ]');
        i++;
        ws();
        if (src[i] !== '=') err('expected =');
        i++;
        obj[k] = value();
        keyed = true;
      } else {
        const save = i;
        const id = /^[A-Za-z_][A-Za-z0-9_]*\s*=(?!=)/.exec(src.slice(i, i + 80));
        if (id) {
          i += id[0].length;
          obj[id[0].replace(/\s*=$/, '')] = value();
          keyed = true;
        } else {
          i = save;
          arr.push(value());
        }
      }
      ws();
      if (src[i] === ',' || src[i] === ';') i++;
    }
    if (!keyed) return arr;
    arr.forEach((v, idx) => (obj[idx + 1] = v));
    return obj;
  }
  const start = src.indexOf('return');
  i = start < 0 ? 0 : start + 'return'.length;
  ws();
  return value();
}
