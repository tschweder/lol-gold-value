"""Original pixel-art training dummy + panel icons, drawn entirely in code (no third-party art).

Run (from anywhere):  python3 -I docs/research/pixel-dummy/tools/make_original_dummy.py
Writes docs/research/pixel-dummy/assets/original-dummy/:
  dummy-sheet.png        all frames side by side, 1x (64x52 per frame)
  dummy-<frame>.png      each frame, 1x
  icon-<name>.png        11-12 px panel icons, 1x
  dummy-frames.json      palette + every frame as rows of palette keys ('.' = transparent),
                         ready to port to an inline-SVG / canvas renderer in the web app
  dummy-idle.svg         the idle frame as <rect> runs (shape-rendering: crispEdges) to show the SVG route

Licence: our own work; the owner can put it under the project's licence (or CC0).
"""
import json
import math
import os

from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'original-dummy')

# ---- palette (keys are single chars so frames serialise as strings) --------------------------
PAL = {
    'o': '#14181a',  # outline (= --ink)
    'A': '#efd4a0',  # burlap light
    'B': '#c9a26b',  # burlap mid
    'C': '#94703f',  # burlap shadow
    'S': '#f2c94c',  # straw (= --gold)
    'T': '#b8862a',  # straw shadow
    'W': '#8a5530',  # wood
    'X': '#5a341d',  # wood shadow
    'R': '#d8463b',  # target red
    'Q': '#9e2c27',  # target red shadow
    'c': '#ede8da',  # cream (= --text)
    'k': '#3a2a1c',  # stitches / holes
    'F': '#fff4dc',  # hit-flash fill
}

LW, LH = 34, 50  # local art grid incl. 1 px outline margin (art itself is 32 x 48)


def put(img, x, y, k):
    if 0 <= x < LW and 0 <= y < LH:
        img[(x, y)] = k


def ellipse(img, cx, cy, rx, ry, shade=True):
    for y in range(LH):
        for x in range(LW):
            nx, ny = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
            if nx * nx + ny * ny <= 1.0:
                light = -nx * 0.65 - ny * 0.75
                put(img, x, y, 'A' if light > 0.38 else 'B' if light > -0.42 else 'C')


def build(worn=False):
    """Returns {(x, y): key} for the standing dummy in local coords (no outline yet)."""
    m = {}
    o = 1  # margin offset
    # arm stick (behind body)
    for x in range(4, 30):
        put(m, x + o, 20 + o, 'W')
        put(m, x + o, 21 + o, 'X')
    # straw tufts at both arm ends (mirrored fan)
    tuft = [(0, 18), (1, 19), (0, 20), (1, 20), (2, 20), (0, 21), (1, 21), (2, 21), (0, 22), (1, 22), (0, 23), (2, 19), (2, 22), (3, 20), (3, 21)]
    for (x, y) in tuft:
        k = 'T' if y >= 22 else 'S'
        put(m, x + o, y + o, k)
        put(m, 31 - x + o, y + o, k)
    # post
    for y in range(30, 45):
        for x in range(14, 18):
            put(m, x + o, y + o, 'W' if x < 16 else 'X')
    # base plank + feet
    for x in range(7, 25):
        put(m, x + o, 44 + o, 'W')
        put(m, x + o, 45 + o, 'X')
    for x in (8, 9, 10, 21, 22, 23):
        put(m, x + o, 46 + o, 'X')
    # body sack
    ellipse(m, 16 + o, 26.5 + o, 9.5, 9.2)
    # head sack
    ellipse(m, 16 + o, 11 + o, 6.6, 6.6)
    # straw tuft on top of the head
    for (x, y) in [(13, 3), (15, 2), (16, 2), (18, 3), (14, 3), (17, 3), (12, 4), (19, 4), (14, 1), (17, 1), (15, 3), (16, 3)]:
        put(m, x + o, y + o, 'S' if y < 3 else 'T')
    # neck rope + belt rope (twisted: alternating light/dark)
    for x in range(12, 20):
        put(m, x + o, 17 + o, 'S' if x % 2 else 'T')
    for x in range(8, 24):
        if (x + o, 33 + o) in m:
            put(m, x + o, 33 + o, 'S' if x % 2 else 'T')
    # X eyes + stitched mouth
    for (ex) in (12, 19):
        for (dx, dy) in [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)]:
            put(m, ex + dx + o, 10 + dy + o, 'k')
    for x in range(13, 19):
        put(m, x + o, 14 + o, 'k' if x % 2 else 'C')
    # target on the chest
    tcx, tcy = 16 + o, 26 + o
    for y in range(LH):
        for x in range(LW):
            d = math.hypot(x + 0.5 - tcx, y + 0.5 - tcy)
            low = (x + 0.5 - tcx) + (y + 0.5 - tcy) > 2.5  # lower-right half gets the darker red
            if d <= 0.9:
                put(m, x, y, 'c')
            elif d <= 2.4:
                put(m, x, y, 'Q' if low else 'R')
            elif d <= 3.7:
                put(m, x, y, 'c')
            elif d <= 5.2:
                put(m, x, y, 'Q' if low else 'R')
    if worn:  # torn burlap with straw poking out (use below ~35 % HP)
        for (x, y) in [(9, 22), (10, 23), (9, 23), (10, 24)]:
            put(m, x + o, y + o, 'k')
        for (x, y) in [(8, 23), (7, 22), (7, 24), (6, 23)]:
            put(m, x + o, y + o, 'S')
        for (x, y) in [(20, 8), (21, 9), (20, 9)]:
            put(m, x + o, y + o, 'k')
        for (x, y) in [(22, 8), (23, 7)]:
            put(m, x + o, y + o, 'S')
        for (x, y) in [(22, 30), (23, 31), (22, 31)]:
            put(m, x + o, y + o, 'k')
    return m


def outline(m, key='o'):
    out = dict(m)
    for (x, y) in m:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            p = (x + dx, y + dy)
            if p not in m:
                out[p] = key
    return out


def place(dst, m, ox, oy):
    for (x, y), k in m.items():
        dst[(x + ox, y + oy)] = k


FW, FH = 64, 52  # frame size; standing dummy sits at x 4..37, leaving room to fall to the right
SX, SY = 4, 1


def frame_idle(worn=False):
    f = {}
    place(f, build(worn), SX, SY)
    return outline(f)


def frame_flash():
    f = frame_idle()
    return {p: ('o' if k == 'o' else 'F') for p, k in f.items()}


def frame_lean(dx_top=2):
    """Rocked back by the hit: rows above the post top shift right, mid rows 1 px."""
    m = build()
    f = {}
    for (x, y), k in m.items():
        ly = y - 1
        shift = dx_top if ly < 18 else (1 if ly < 36 else 0)
        f[(x + shift + SX, y + SY)] = k
    # two straw bits knocked loose, flying left
    for p in [(SX + 1, SY + 12), (SX - 1, SY + 9), (SX + 2, SY + 8)]:
        f[p] = 'S'
    return outline(f)


def frame_destroyed():
    m = build(worn=True)
    o = 1
    f = {}
    # stump: base + 7 px of post with a splintered top
    for (x, y), k in m.items():
        ly = y - o
        if ly >= 38:
            f[(x + SX, y + SY)] = k
    for (x, y) in [(14, 37), (15, 36), (17, 37), (16, 37)]:
        f[(x + o + SX, y + o + SY)] = 'W' if x < 16 else 'X'
    # upper body without the arm stick, rotated 90 deg clockwise, lying on the ground to the right
    upper = {}
    for (x, y), k in m.items():
        ly, lx = y - o, x - o
        arm_stick = ly in (20, 21) and k in 'WX'
        arm_tuft = 17 <= ly <= 24 and (lx < 4 or lx > 27)
        if ly < 36 and not arm_stick and not arm_tuft:
            upper[(lx, ly)] = k
    # rotate 90 deg clockwise: (x, y) -> (h-1-y, x)
    h = 36
    rot = {(h - 1 - y, x): k for (x, y), k in upper.items()}
    # head points right; settle it on the ground line (ground = frame y 48)
    maxy = max(y for _, y in rot)
    ox, oy = 26, 48 - maxy
    for (x, y), k in rot.items():
        f[(x + ox, y + oy)] = k
    # snapped arm stick lying in front, straw scattered
    for x in range(3, 15):
        f[(x, 49)] = 'W'
        f[(x, 50)] = 'X'
    for p in [(1, 50), (16, 50), (24, 50), (25, 48), (45, 50), (57, 49), (61, 50)]:
        f[p] = 'S' if p[0] % 2 else 'T'
    return outline(f)


FRAMES = {
    'idle': frame_idle(),
    'hit-flash': frame_flash(),
    'hit-lean': frame_lean(),
    'worn': frame_idle(worn=True),
    'destroyed': frame_destroyed(),
}

# ---- panel icons (ASCII, 1 char = 1 px) ----------------------------------------------------------
ICON_PAL = {'o': '#14181a', 'R': '#e0534a', 'D': '#9e2c27', 'W': '#fff4dc',
            'L': '#d4e2e2', 'G': '#8aa8ad', 'H': '#5d7f86',
            'B': '#9b8cf0', 'P': '#5f4fc4', 'Y': '#f2c94c', 'Z': '#b8862a', 'K': '#3a2a1c'}
ICONS = {
    'heart': [  # max HP
        '..ooo.ooo..',
        '.oRRRoRRRo.',
        'oRWWRRRRRRo',
        'oRWRRRRRRRo',
        'oRRRRRRRRDo',
        '.oRRRRRRDo.',
        '..oRRRRDo..',
        '...oRRDo...',
        '....oDo....',
        '.....o.....',
    ],
    'heart-broken': [  # destroyed / 0 HP
        '..ooo.ooo..',
        '.oRRRoRoRo.',
        'oRWWRoRRRRo',
        'oRWRRRoRRRo',
        'oRRRRoRRRDo',
        '.oRRRRoRDo.',
        '..oRRoRDo..',
        '...oRRoo...',
        '....oDo....',
        '.....o.....',
    ],
    'shield': [  # armor
        'ooooooooooo',
        'oLLLLLGGGGo',
        'oLWLLLGGGGo',
        'oLLLLLGGGGo',
        'oLLLLLGGGHo',
        'oLLLLLGGGHo',
        '.oLLLLGGHo.',
        '.oLLLLGGHo.',
        '..oLLLGHo..',
        '...oLLHo...',
        '....oHo....',
        '.....o.....',
    ],
    'orb': [  # magic resist
        '...ooooo...',
        '..oBBBBBo..',
        '.oBWWBBBBo.',
        'oBBWBBBBBPo',
        'oBBBBBBBBPo',
        'oBBBBBBBBPo',
        'oBBBBBBBPPo',
        '.oBBBBBPPo.',
        '..oPPPPPo..',
        '...ooooo...',
        '..oZYYYZo..',
        '..ooooooo..',
    ],
    'dr': [  # damage reduction: shield with a down chevron
        'ooooooooooo',
        'oYYYYYZZZZo',
        'oYoYYYZZoZo',
        'oYYoYYZoZZo',
        'oYYYoYoZZZo',
        'oYYYYoZZZZo',
        '.oYYYYZZZo.',
        '.oYYYYZZZo.',
        '..oYYYZZo..',
        '...oYYZo...',
        '....oZo....',
        '.....o.....',
    ],
    'plus': ['..ooo..', '..oYo..', 'oooYooo', 'oYYYYYo', 'oooYooo', '..oYo..', '..ooo..'],
    'minus': ['.......', '.......', 'ooooooo', 'oYYYYYo', 'ooooooo', '.......', '.......'],
}


def to_image(m, w, h, pal):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for (x, y), k in m.items():
        if 0 <= x < w and 0 <= y < h:
            im.putpixel((x, y), tuple(int(pal[k][i:i + 2], 16) for i in (1, 3, 5)) + (255,))
    return im


def rows(m, w, h):
    return [''.join(m.get((x, y), '.') for x in range(w)) for y in range(h)]


def svg_of(m, w, h, pal):
    rects = []
    for y in range(h):
        x = 0
        while x < w:
            k = m.get((x, y))
            if k is None:
                x += 1
                continue
            x0 = x
            while x < w and m.get((x, y)) == k:
                x += 1
            rects.append(f'<rect x="{x0}" y="{y}" width="{x - x0}" height="1" fill="{pal[k]}"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w * 4}" height="{h * 4}" '
            f'shape-rendering="crispEdges">' + ''.join(rects) + '</svg>\n')


def main():
    os.makedirs(OUT, exist_ok=True)
    sheet = Image.new('RGBA', (FW * len(FRAMES), FH), (0, 0, 0, 0))
    for i, (name, m) in enumerate(FRAMES.items()):
        im = to_image(m, FW, FH, PAL)
        im.save(os.path.join(OUT, f'dummy-{name}.png'))
        sheet.alpha_composite(im, (i * FW, 0))
    sheet.save(os.path.join(OUT, 'dummy-sheet.png'))
    for name, art in ICONS.items():
        m = {(x, y): ch for y, row in enumerate(art) for x, ch in enumerate(row) if ch != '.'}
        to_image(m, len(art[0]), len(art), ICON_PAL).save(os.path.join(OUT, f'icon-{name}.png'))
    with open(os.path.join(OUT, 'dummy-frames.json'), 'w') as fh:
        json.dump({'frameSize': [FW, FH], 'palette': PAL, 'frames': {n: rows(m, FW, FH) for n, m in FRAMES.items()},
                   'iconPalette': ICON_PAL, 'icons': ICONS}, fh, indent=1)
    with open(os.path.join(OUT, 'dummy-idle.svg'), 'w') as fh:
        fh.write(svg_of(FRAMES['idle'], FW, FH, PAL))
    print('wrote', OUT)


if __name__ == '__main__':
    main()
