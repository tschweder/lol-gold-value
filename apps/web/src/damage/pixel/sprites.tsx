/**
 * Original pixel effect sprites (docs/SPEC-dummy-runes-items-smite.md §3): `public/img/pixel/sprites.json` maps every
 * sprite to frames on a sheet. Loaded once (same origin; CSP connect-src 'self'), drawn as a background frame at an
 * integer scale with pixelated rendering. When the map or a sprite is missing, `Sprite` renders a small CSS pixel
 * effect in the same palette (`.pxfx-fb--<sprite>`), so the dummy works before the art exists.
 */
import { useEffect, useState, type CSSProperties } from 'react';
import { cx } from '@/lib/format';
import './sprites.css';

type Rect = [number, number, number, number];
interface Anim { frames: Rect[]; ms: number; loop: boolean }
interface SpriteDef { frameSize: [number, number]; anchor?: [number, number]; animations: Record<string, Anim> }
interface Sheet { file: string; size: [number, number]; sprites: Record<string, SpriteDef> }
export interface SpriteIndex { [id: string]: { sheet: Sheet; def: SpriteDef } }

const BASE = `${import.meta.env.BASE_URL}img/pixel/`;
let loading: Promise<SpriteIndex | null> | null = null;
let loaded: SpriteIndex | null | undefined;

function load(): Promise<SpriteIndex | null> {
  if (!loading) {
    loading = fetch(`${BASE}sprites.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { sheets?: Record<string, Sheet> } | null) => {
        if (!j?.sheets) return null;
        const idx: SpriteIndex = {};
        for (const sheet of Object.values(j.sheets)) for (const [id, def] of Object.entries(sheet.sprites)) idx[id] = { sheet, def };
        return idx;
      })
      .catch(() => null)
      .then((idx) => { loaded = idx; return idx; });
  }
  return loading;
}

/** The sprite index, or null while loading / when the art is not there (then the CSS fallbacks are drawn). */
export function useSprites(): SpriteIndex | null {
  const [idx, setIdx] = useState<SpriteIndex | null>(loaded ?? null);
  useEffect(() => { if (loaded === undefined) { let on = true; void load().then((x) => { if (on) setIdx(x); }); return () => { on = false; }; } }, []);
  return idx;
}

/** Total play time of an animation sequence (for one-shot effects), with a fallback when the art is missing. */
export function animMs(idx: SpriteIndex | null, id: string, anims: string[], fallback = 420): number {
  const d = idx?.[id]?.def;
  if (!d) return fallback;
  const t = anims.reduce((s, a) => s + (d.animations[a] ? d.animations[a].frames.length * (d.animations[a].ms || 200) : 0), 0);
  return t || fallback;
}

/**
 * One sprite: plays `anims` in order (each animation's frames at its ms; a looping last animation repeats; ms 0 =
 * hold). `still` shows the first frame only (reduced motion).
 */
export function Sprite({ id, anims, scale = 3, still = false, className, style, title }: { id: string; anims: string | string[]; scale?: number; still?: boolean; className?: string; style?: CSSProperties; title?: string }) {
  const idx = useSprites();
  const list = Array.isArray(anims) ? anims : [anims];
  const entry = idx?.[id];
  const frames: { r: Rect; ms: number }[] = [];
  let loopFrom = -1;
  if (entry) for (const a of list) { const an = entry.def.animations[a]; if (!an) continue; if (an.loop) loopFrom = frames.length; for (const r of an.frames) frames.push({ r, ms: an.ms }); }
  const key = `${id}:${list.join(',')}`;
  const [i, setI] = useState(0);
  useEffect(() => { setI(0); }, [key]);
  useEffect(() => {
    if (still || frames.length < 2) return;
    const cur = frames[Math.min(i, frames.length - 1)];
    if (!cur.ms) return;
    const last = i >= frames.length - 1;
    if (last && loopFrom < 0) return;
    const t = window.setTimeout(() => setI(last ? loopFrom : i + 1), cur.ms);
    return () => window.clearTimeout(t);
  }, [i, key, still, frames.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!entry || !frames.length) return <span className={cx('pxfx-fb', `pxfx-fb--${id.replace(/\./g, '-')}`, still && 'is-still', className)} style={style} aria-hidden title={title} />;
  const [x, y, w, h] = frames[Math.min(still ? 0 : i, frames.length - 1)].r;
  const [sw, sh] = entry.sheet.size;
  return (
    <span className={cx('pxs', className)} aria-hidden title={title} data-sprite={id}
      style={{ width: w * scale, height: h * scale, backgroundImage: `url(${BASE}${entry.sheet.file})`, backgroundPosition: `${-x * scale}px ${-y * scale}px`, backgroundSize: `${sw * scale}px ${sh * scale}px`, ...style }} />
  );
}
