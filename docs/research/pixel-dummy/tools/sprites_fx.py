"""Original effect sprites: Smite strike, rune procs (8-16 px) and item-state effects.

Every frame gets the same 1 px --ink outline as the dummy so it reads both over the light burlap and on the
dark teal stage. Colours follow the rune-path families: Precision gold, Domination red, Sorcery blue/violet,
Resolve green, plus the shared cream/gold tokens.
"""
import math

from pixelkit import (CREAM, DIM, FLASH, GOLD, GOLD_D, disc, ellipse, line, outline, polygon, ring)

RED, RED_D, RED_L = '#e8434f', '#9e2c27', '#ff9aa2'
ORANGE = '#f08a5d'
BLUE, BLUE_L, VIOLET = '#7fb2f0', '#93e9ff', '#9b8cf0'
GREEN, GREEN_D = '#7fd18b', '#3f8a52'
WHITE = FLASH


def _ol(frames):
    return [outline(f) for f in frames]


def _zig(m, cx, cy, ang, r0, r1, colour, amp=1):
    """Jagged lightning ray from radius r0 to r1 at angle `ang` (deg, 0 = up)."""
    a = math.radians(ang)
    ux, uy = math.sin(a), -math.cos(a)
    px, py = -uy, ux
    pts = []
    n = max(2, int((r1 - r0) / 2) + 1)
    for i in range(n + 1):
        r = r0 + (r1 - r0) * i / n
        o = 0 if i in (0, n) else (amp if i % 2 else -amp)
        pts.append((cx + ux * r + px * o, cy + uy * r + py * o))
    for a_, b_ in zip(pts[:-1], pts[1:]):
        line(m, a_, b_, 1, colour)


# ------------------------------------------------------------------------------------------ Smite
def smite():
    """32x64: pre-flash, full bolt, bolt + impact, fading bolt + ring, embers."""
    W, H = 32, 64
    path = [(17, 0), (13, 9), (19, 17), (12, 27), (18, 36), (13, 46), (16, 57)]

    def bolt(m, w_out, w_mid, w_core, cut=None):
        for i, (a, b) in enumerate(zip(path[:-1], path[1:])):
            if cut and i in cut:
                continue
            if w_out:
                line(m, a, b, w_out, ORANGE)
            if w_mid:
                line(m, a, b, w_mid, GOLD)
            if w_core:
                line(m, a, b, w_core, WHITE)

    f0 = {}
    for a, b in zip(path[:3], path[1:4]):
        line(f0, a, b, 1, WHITE)
    f1 = {}
    bolt(f1, 5, 3, 1)
    line(f1, (19, 17), (25, 22), 1, GOLD)  # branch
    line(f1, (12, 27), (6, 31), 1, GOLD)
    f2 = {}
    ellipse(f2, 16, 58, 12, 4.5, (WHITE, GOLD, ORANGE))
    bolt(f2, 5, 3, 1)
    for ang in (240, 270, 300, 60, 90, 120):
        _zig(f2, 16, 57, ang, 8, 14, GOLD)
    f3 = {}
    for y in range(50, 64):  # flattened shock ring on the ground
        for x in range(32):
            d = math.hypot(x + 0.5 - 16, (y + 0.5 - 58) * 2.4)
            if 9 < d <= 14:
                f3[(x, y)] = GOLD if d <= 12 else ORANGE
    bolt(f3, 0, 2, 0, cut={1, 3})
    for (x, y) in [(5, 50), (27, 48), (9, 44), (24, 53)]:
        f3[(x, y)] = GOLD
    f4 = {}
    for (x, y) in [(4, 54), (28, 55), (7, 47), (25, 45), (15, 50), (11, 58), (21, 59), (17, 40)]:
        f4[(x, y)] = GOLD if (x + y) % 2 else ORANGE
    disc(f4, 16, 58, 2, GOLD)
    clip = [{p: c for p, c in f.items() if 0 <= p[0] < W and 0 <= p[1] < H} for f in (f0, f1, f2, f3, f4)]
    return (W, H), _ol(clip)  # the bolt enters through the top edge


# ------------------------------------------------------------------------------------------ runes
def electrocute():
    """16x16 Domination burst: spark, star, jagged rays, fading sparks."""
    c = 7.5
    f0 = {}
    disc(f0, 8, 8, 1.6, WHITE)
    for ang in (0, 90, 180, 270):
        _zig(f0, 8, 8, ang, 2, 4, RED, 0)
    f1 = {}
    for ang in range(0, 360, 45):
        _zig(f1, 8, 8, ang, 2, 6 if ang % 90 == 0 else 4, RED, 0)
    disc(f1, 8, 8, 2.4, RED_L)
    disc(f1, 8, 8, 1.4, WHITE)
    f2 = {}
    for ang in range(22, 360, 45):
        _zig(f2, 8, 8, ang, 3, 7, RED, 1)
    ring(f2, 8, 8, 2.2, 3.4, RED_L)
    f3 = {}
    for ang in range(0, 360, 60):
        a = math.radians(ang + 15)
        f3[(int(8 + math.sin(a) * 6), int(8 - math.cos(a) * 6))] = RED_L
    f3[(int(c), int(c))] = RED
    return (16, 16), _ol([f0, f1, f2, f3])


def _diamond(m, cx, cy, r, colour):
    for y in range(int(cy - r - 1), int(cy + r + 2)):
        for x in range(int(cx - r - 1), int(cx + r + 2)):
            if abs(x + 0.5 - cx) + abs(y + 0.5 - cy) <= r:
                m[(x, y)] = colour


def lethal_tempo_pip():
    """8x8 stack pip: empty, pop, filled, max-stacks glow."""
    e = {}
    _diamond(e, 4, 4, 3, DIM)
    p = {}
    _diamond(p, 4, 4, 3.5, WHITE)
    _diamond(p, 4, 4, 2, GOLD)
    f = {}
    _diamond(f, 4, 4, 3, GOLD)
    f[(3, 2)] = f[(3, 3)] = WHITE
    f[(4, 5)] = f[(5, 4)] = GOLD_D
    mx = dict(f)
    _diamond(mx, 4, 4, 1.2, WHITE)
    return (8, 8), _ol([e, p, f, mx])


def conqueror_flame():
    """16x16 three-frame flame loop (full stacks)."""
    frames = []
    for sway in (-1, 0, 1):
        m = {}
        polygon(m, [(3.5, 11), (8 + sway * 1.5, 1), (12.5, 11)], ORANGE)
        ellipse(m, 8, 11, 4.8, 3.8, (ORANGE, ORANGE, RED_D))
        polygon(m, [(5.5, 11), (8 + sway, 4), (10.5, 11)], GOLD)
        ellipse(m, 8, 11.5, 3, 2.4, (GOLD, GOLD, GOLD))
        ellipse(m, 8, 12, 1.5, 1.4, (WHITE, WHITE, WHITE))
        m[(int(4 - sway), 4)] = GOLD  # ember
        frames.append(m)
    return (16, 16), _ol(frames)


def conqueror_pip():
    """8x8 round stack pip: empty, filled, full (max stacks)."""
    e = {}
    disc(e, 4, 4, 2.6, DIM)
    f = {}
    disc(f, 4, 4, 2.6, ORANGE)
    f[(3, 3)] = GOLD
    full = {}
    disc(full, 4, 4, 2.6, GOLD)
    full[(3, 3)] = WHITE
    full[(4, 4)] = WHITE
    return (8, 8), _ol([e, f, full])


def press_the_attack():
    """16x16: 3-segment mark (1/3, 2/3, 3/3) then a two-frame burst."""
    frames = []
    for lit in (1, 2, 3):
        m = {}
        for i in range(3):
            ring(m, 8, 8, 4.2, 6.6, GOLD if i < lit else DIM, i * 120 + 8, i * 120 + 112)
        disc(m, 8, 8, 1.6, GOLD if lit == 3 else DIM)
        frames.append(m)
    b1 = {}
    ring(b1, 8, 8, 4, 7.4, WHITE)
    ring(b1, 8, 8, 5, 6.4, GOLD)
    disc(b1, 8, 8, 2.4, WHITE)
    b2 = {}
    for ang in range(0, 360, 45):
        a = math.radians(ang)
        line(b2, (8 + math.sin(a) * 4, 8 - math.cos(a) * 4), (8 + math.sin(a) * 6.5, 8 - math.cos(a) * 6.5), 1, GOLD)
    return (16, 16), _ol(frames + [b1, b2])


def first_strike_coin():
    """12x12 spinning gold coin (4 frames)."""
    frames = []
    for i, rx in enumerate((4.8, 3.2, 1.2, 3.2)):
        m = {}
        ellipse(m, 6, 6, rx, 4.8, (WHITE, GOLD, GOLD_D))
        if rx > 3:
            ellipse(m, 6, 6, rx - 1.6, 3.2, (GOLD, GOLD, GOLD))
            for y in (5, 6):  # embossed mark
                m[(5 if i == 0 else 6, y)] = GOLD_D
        frames.append(m)
    return (12, 12), _ol(frames)


def dark_harvest_soul():
    """12x16 rising soul wisp (4 frames)."""
    frames = []
    for i, w in enumerate((0, 1, 0, -1)):
        m = {}
        tail = [(6, 6 - i % 2), (6 + w, 10), (6 - w, 13), (6 + w, 15)]
        for (a, b, r) in zip(tail[:-1], tail[1:], (2.6, 1.8, 1.0)):
            line(m, a, b, r * 2, RED_D)
        disc(m, 6, 5 - i % 2, 3.4, RED)
        disc(m, 5.5, 4.5 - i % 2, 1.8, RED_L)
        m[(4, 5 - i % 2)] = m[(7, 5 - i % 2)] = '#3a0f14'  # eyes
        frames.append(m)
    return (12, 16), _ol(frames)


def arcane_comet():
    """16x16: comet falls from top-right with a tail, then impacts (4 frames)."""
    frames = []
    for (hx, hy, tl) in ((11, 4, 3), (9, 7, 5), (6, 11, 7)):
        m = {}
        line(m, (hx, hy), (hx + tl, hy - tl), 3, VIOLET)
        line(m, (hx, hy), (hx + tl - 1, hy - tl + 1), 1, BLUE_L)
        disc(m, hx, hy, 2.2, BLUE_L)
        disc(m, hx - 0.5, hy + 0.5, 1.1, WHITE)
        frames.append(m)
    imp = {}
    ellipse(imp, 6, 12, 5.5, 2.8, (WHITE, BLUE_L, VIOLET))
    for ang in (300, 330, 30, 60):
        _zig(imp, 6, 11, ang, 3, 6, VIOLET, 0)
    frames.append(imp)
    return (16, 16), _ol(frames)


def summon_aery():
    """16x12 little spirit with flapping wings (3 frames)."""
    frames = []
    for wy in (-3, 0, 3):
        m = {}
        polygon(m, [(8, 6), (2, 6 + wy - 1), (4, 6 + wy + 2)], BLUE_L)
        polygon(m, [(8, 6), (14, 6 + wy - 1), (12, 6 + wy + 2)], BLUE_L)
        disc(m, 8, 6, 2.3, WHITE)
        m[(8, 9)] = BLUE
        m[(7, 6)] = m[(9, 6)] = '#3c6698'
        frames.append(m)
    return (16, 12), _ol(frames)


def grasp_ring():
    """16x16 charge ring: 0/4 .. 4/4 quarters lit, then ready (6 frames)."""
    frames = []
    for lit in range(5):
        m = {}
        for i in range(4):
            ring(m, 8, 8, 4.6, 6.8, GREEN if i < lit else DIM, i * 90 + 6, i * 90 + 84)
        frames.append(m)
    rd = {}
    ring(rd, 8, 8, 4.4, 7.2, GREEN)
    disc(rd, 8, 8, 3.2, GREEN_D)
    disc(rd, 8, 8, 1.6, WHITE)
    for (x, y) in [(2, 2), (13, 2), (2, 13), (13, 13)]:
        rd[(x, y)] = WHITE
    frames.append(rd)
    return (16, 16), _ol(frames)


def phase_rush():
    """16x8 speed streaks (3 frames)."""
    frames = []
    for i in range(3):
        m = {}
        for (y, ln, off) in ((1, 9, 0), (4, 12, 3), (6, 7, 6)):
            x0 = (off + i * 3) % 6
            line(m, (x0, y), (x0 + ln, y), 1, VIOLET)
            line(m, (x0 + ln - 3, y), (x0 + ln, y), 1, WHITE)
        frames.append(m)
    return (16, 8), _ol(frames)


def hail_of_blades():
    """16x16 three small blades raining down-left (3 frames)."""
    frames = []
    for i in range(3):
        m = {}
        for (bx, by) in ((10, 5), (4, 8), (11, 10)):
            x, y = bx - i * 2, by + i * 2
            line(m, (x, y), (x + 3, y - 3), 1, CREAM)  # edge
            line(m, (x + 1, y), (x + 3, y - 2), 1, RED)
            m[(x + 4, y - 4)] = RED_D  # hilt
            m[(x + 3, y - 4)] = m[(x + 4, y - 3)] = GOLD_D
        frames.append(m)
    return (16, 16), _ol(frames)


# ------------------------------------------------------------------------------------------ items
def spellblade_ring():
    """16x16 charged-glow ring around an item icon (3-frame pulse with orbiting sparkle)."""
    frames = []
    for i, (r0, r1) in enumerate(((5.6, 7.0), (5.2, 7.6), (5.6, 7.0))):
        m = {}
        ring(m, 8, 8, r0, r1, BLUE_L)
        ring(m, 8, 8, r0 + 0.4, r1 - 0.5, WHITE)
        a = math.radians(i * 120 + 30)
        m[(int(8 + math.sin(a) * 6.3), int(8 - math.cos(a) * 6.3))] = GOLD
        frames.append(m)
    return (16, 16), _ol(frames)


def energized_spark():
    """12x12 crackle that grows and fades (4 frames)."""
    frames = []
    for (r, cols) in ((2, (WHITE,)), (4, (GOLD, WHITE)), (5, (GOLD,)), (5, None)):
        m = {}
        if r == 2:  # first frame: a tiny white spark
            disc(m, 6, 6, 1.3, WHITE)
            for (x, y) in [(6, 3), (6, 8), (3, 6), (8, 6)]:
                m[(x, y)] = GOLD
        elif cols:
            _zig(m, 6, 6, 30, 0, r, cols[0], 1)
            _zig(m, 6, 6, 210, 0, r, cols[0], 1)
            if len(cols) > 1:
                _zig(m, 6, 6, 120, 0, r - 1, cols[1], 0)
                disc(m, 6, 6, 1.2, WHITE)
        else:
            for (x, y) in [(2, 3), (9, 2), (3, 9), (10, 9)]:
                m[(x, y)] = GOLD
        frames.append(m)
    return (12, 12), _ol(frames)


def proc_flash():
    """16x16 generic proc flash: star, star + ring, fading dots."""
    f0 = {}
    polygon(f0, [(8, 3), (9, 7), (13, 8), (9, 9), (8, 13), (7, 9), (3, 8), (7, 7)], WHITE)
    f1 = {}
    ring(f1, 8, 8, 4.6, 6.0, GOLD)
    polygon(f1, [(8, 1), (9.5, 6.5), (15, 8), (9.5, 9.5), (8, 15), (6.5, 9.5), (1, 8), (6.5, 6.5)], WHITE)
    f2 = {}
    for ang in range(0, 360, 45):
        a = math.radians(ang)
        f2[(int(8 + math.sin(a) * 6), int(8 - math.cos(a) * 6))] = GOLD
    return (16, 16), _ol([f0, f1, f2])
