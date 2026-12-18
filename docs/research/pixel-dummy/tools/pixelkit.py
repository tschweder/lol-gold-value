"""Tiny pixel-art kit shared by the Gold Value sprite generators.

A sprite is a dict {(x, y): '#rrggbb'}. Shapes are painted back-to-front, then `outline()` adds the 1 px
--ink outline (same rule as the training dummy: every empty 4-neighbour of a filled pixel).

Shading rule (same as the dummy): light comes from the top-left; a 3-tone ramp (light, mid, shadow)
is chosen from  light = -nx*0.65 - ny*0.75  with thresholds 0.38 / -0.42.
"""
import math

from PIL import Image

INK = '#14181a'      # outline (= --ink)
FLASH = '#fff4dc'    # hit-flash fill (same as the dummy)
CREAM = '#ede8da'    # = --text
GOLD = '#f2c94c'     # = --gold
GOLD_D = '#b8862a'
DIM = '#234a52'      # = --rule (empty pips / unlit segments)


def ramp_pick(ramp, light, hi=0.38, lo=-0.42):
    return ramp[0] if light > hi else ramp[1] if light > lo else ramp[2]


def put(m, x, y, c):
    m[(int(x), int(y))] = c


def ellipse(m, cx, cy, rx, ry, ramp, fn=None):
    """Shaded ellipse. `fn(x, y, nx, ny)` may return a colour to override (belly, plates …) or None."""
    for y in range(int(cy - ry - 1), int(cy + ry + 2)):
        for x in range(int(cx - rx - 1), int(cx + rx + 2)):
            nx, ny = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
            if nx * nx + ny * ny <= 1.0:
                c = fn(x, y, nx, ny) if fn else None
                m[(x, y)] = c or ramp_pick(ramp, -nx * 0.65 - ny * 0.75)


def disc(m, cx, cy, r, colour):
    for y in range(int(cy - r - 1), int(cy + r + 2)):
        for x in range(int(cx - r - 1), int(cx + r + 2)):
            if math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r:
                m[(x, y)] = colour


def ring(m, cx, cy, r0, r1, colour, a0=None, a1=None):
    """Annulus r0 < d <= r1; optional angle window [a0, a1) in degrees (0 = up, clockwise)."""
    for y in range(int(cy - r1 - 1), int(cy + r1 + 2)):
        for x in range(int(cx - r1 - 1), int(cx + r1 + 2)):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            d = math.hypot(dx, dy)
            if r0 < d <= r1:
                if a0 is not None:
                    a = (math.degrees(math.atan2(dx, -dy)) + 360) % 360
                    if not (a0 <= a < a1):
                        continue
                m[(x, y)] = colour


def polygon(m, pts, colour, fn=None):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    for y in range(int(min(ys)) - 1, int(max(ys)) + 2):
        for x in range(int(min(xs)) - 1, int(max(xs)) + 2):
            px, py = x + 0.5, y + 0.5
            inside = False
            j = len(pts) - 1
            for i in range(len(pts)):
                xi, yi = pts[i]
                xj, yj = pts[j]
                if (yi > py) != (yj > py) and px < (xj - xi) * (py - yi) / (yj - yi + 1e-9) + xi:
                    inside = not inside
                j = i
            if inside:
                m[(x, y)] = (fn(x, y) if fn else None) or colour


def seg_dist(px, py, ax, ay, bx, by):
    vx, vy = bx - ax, by - ay
    L = vx * vx + vy * vy
    t = 0 if L == 0 else max(0.0, min(1.0, ((px - ax) * vx + (py - ay) * vy) / L))
    return math.hypot(px - (ax + t * vx), py - (ay + t * vy)), t


def line(m, a, b, w, colour):
    """Thick line, width w (w=1 -> a 1 px Bresenham-like line)."""
    if w <= 1:
        n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1]))) + 1
        for i in range(n):
            t = i / max(1, n - 1)
            m[(int(round(a[0] + (b[0] - a[0]) * t)), int(round(a[1] + (b[1] - a[1]) * t)))] = colour
        return
    for y in range(int(min(a[1], b[1]) - w), int(max(a[1], b[1]) + w + 1)):
        for x in range(int(min(a[0], b[0]) - w), int(max(a[0], b[0]) + w + 1)):
            if seg_dist(x + 0.5, y + 0.5, *a, *b)[0] <= w / 2:
                m[(x, y)] = colour


def tube(m, pts, radii, ramp, fn=None, mode='round'):
    """Tapered shaded tube along a polyline. mode 'round': each pixel is shaded like a sphere around its
    nearest spine point; 'column': mostly horizontal shading (good for a vertical serpent body)."""
    segs = list(zip(pts[:-1], pts[1:], radii[:-1], radii[1:]))
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    R = max(radii) + 1
    for y in range(int(min(ys) - R), int(max(ys) + R + 1)):
        for x in range(int(min(xs) - R), int(max(xs) + R + 1)):
            best = None
            for (a, b, ra, rb) in segs:
                d, t = seg_dist(x + 0.5, y + 0.5, *a, *b)
                r = ra + (rb - ra) * t
                if d <= r and (best is None or d / r < best[0]):
                    cx, cy = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                    best = (d / r, (x + 0.5 - cx) / r, (y + 0.5 - cy) / r)
            if best:
                _, nx, ny = best
                c = fn(x, y, nx, ny) if fn else None
                if c is None:
                    light = (-nx * 0.9 - ny * 0.25) if mode == 'column' else (-nx * 0.65 - ny * 0.75)
                    c = ramp_pick(ramp, light)
                m[(x, y)] = c


def outline(m, colour=INK):
    out = dict(m)
    for (x, y) in m:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + dx, y + dy) not in m:
                out[(x + dx, y + dy)] = colour
    return out


def flash(m):
    return {p: (c if c == INK else FLASH) for p, c in m.items()}


def shift(m, dx, dy):
    return {(x + dx, y + dy): c for (x, y), c in m.items()}


def merge(*ms):
    out = {}
    for m in ms:
        out.update(m)
    return out


def to_image(m, w, h):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    px = im.load()
    for (x, y), c in m.items():
        if 0 <= x < w and 0 <= y < h:
            px[x, y] = tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
    return im


def bbox(m):
    xs = [p[0] for p in m]
    ys = [p[1] for p in m]
    return min(xs), min(ys), max(xs), max(ys)
