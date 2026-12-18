"""Original epic-monster sprites: a generic elemental drake (7 recolours) and a purple void serpent.

Generic designs inspired by the idea of "a dragon" / "a giant pit serpent", not traced from any game art.
Both face left. Frame sizes: drake 72x56, serpent 96x80 (1 px = 1 art pixel, same scale as the 32x48 dummy).
"""
from pixelkit import (CREAM, INK, disc, ellipse, flash, line, outline, polygon, shift, tube)

# ---------------------------------------------------------------------------------------------- drake
DRAKE_W, DRAKE_H = 72, 56

# body ramp (light, mid, shadow), membrane (light, dark), belly (light, dark), spikes, horns, eye, motif
DRAKE_PALETTES = {
    'infernal': dict(body=('#ee6f42', '#bf452c', '#7d2620'), mem=('#f7b14a', '#d6762a'), belly=('#f7d874', '#d89a3a'),
                     spike='#f2c94c', horn='#ede8da', eye='#fff4dc', motif=('#f2c94c', '#f08a5d')),
    'ocean': dict(body=('#4fbccc', '#2e819f', '#1d4f6e'), mem=('#9fe6e0', '#55acc0'), belly=('#d8f4ee', '#8fd3c1'),
                  spike='#9fe6e0', horn='#ede8da', eye='#fff4dc', motif=('#d8f4ee', '#4fbccc')),
    'mountain': dict(body=('#a89272', '#77644b', '#4a3e30'), mem=('#cdb98f', '#96825f'), belly=('#ddcca8', '#a6936e'),
                     spike='#c3cbcb', horn='#d9d6ca', eye='#f2c94c', motif=('#c3cbcb', '#7c8a8e')),
    'cloud': dict(body=('#d2e0f2', '#9aaed0', '#6678a2'), mem=('#f2f7ff', '#bccbe9'), belly=('#f6f9ff', '#ccd7ec'),
                  spike='#f2f7ff', horn='#ede8da', eye='#7fb2f0', motif=('#f6f9ff', '#9aaed0')),
    'hextech': dict(body=('#5e94cc', '#3c6698', '#253e66'), mem=('#93e9ff', '#4cb0e0'), belly=('#cbd8e8', '#8aa0bc'),
                    spike='#f2c94c', horn='#f2c94c', eye='#93e9ff', motif=('#93e9ff', '#f2c94c')),
    'chemtech': dict(body=('#62904e', '#406636', '#273f22'), mem=('#bdf25e', '#70b83a'), belly=('#cdd98c', '#90a65a'),
                     spike='#bdf25e', horn='#a4ad92', eye='#dcff6e', motif=('#bdf25e', '#70b83a')),
    'elder': dict(body=('#6a668a', '#454062', '#29263e'), mem=('#93e9ff', '#4a8fc4'), belly=('#a6a4c2', '#706e90'),
                  spike='#c8f4ff', horn='#ede8da', eye='#e8fcff', motif=('#c8f4ff', '#93e9ff')),
}


def _belly(pal):
    def fn(x, y, nx, ny):
        if ny > 0.35:
            return pal['belly'][1] if (x % 4 == 0) else pal['belly'][0]
        return None
    return fn


def _spikes(m, pts, colour, size=3):
    for (x, y) in pts:
        polygon(m, [(x - size / 2 - 0.5, y + 1), (x + 1.5, y - size), (x + size / 2 + 1, y + 1)], colour)


def _wing(m, pal, lift):
    """Raised wing behind the body; `lift` (0..2) raises the tip for the breathing loop."""
    tip = (47, 3 - lift)
    p2 = (57, 7 - lift)
    p3 = (63, 15 - lift // 2)
    pts = [(36, 30), (39, 15 - lift // 2), tip, p2, p3, (55, 20), (49, 24), (44, 30)]
    polygon(m, pts, pal['mem'][0], fn=lambda x, y: pal['mem'][1] if (x + y) % 7 == 0 or y > 22 else None)
    for end in (tip, p2, p3):  # wing bones
        line(m, (37, 28), end, 2 if end is tip else 1, pal['body'][2])
    line(m, (36, 30), (39, 15 - lift // 2), 2, pal['body'][1])


def drake_idle(el, phase):
    pal = DRAKE_PALETTES[el]
    lift = (0, 1, 2, 1)[phase]
    bob = (0, 0, 1, 1)[phase]
    m = {}
    up = {}
    _wing(up, pal, lift)
    # tail (behind body)
    tube(up, [(50, 38), (58, 41), (64, 39), (68, 33), (69, 27)], [5, 4, 3, 2, 1.2], pal['body'], fn=_belly(pal))
    polygon(up, [(66.5, 29), (69.5, 21), (72, 29)], pal['spike'])
    # body + belly
    ellipse(up, 39, 36, 14, 9, pal['body'], fn=_belly(pal))
    _spikes(up, [(31, 28), (37, 27), (43, 27), (49, 29)], pal['spike'], 4 if el == 'mountain' else 3)
    # neck + head
    tube(up, [(30, 33), (25, 26), (20, 20)], [5, 4.2, 3.6], pal['body'], fn=_belly(pal))
    _spikes(up, [(26, 22), (22, 17)], pal['spike'], 3)
    ellipse(up, 16, 17, 6.5, 5, pal['body'])
    ellipse(up, 9, 19.5, 5, 3.2, pal['body'])
    tube(up, [(18, 13), (22, 9), (27, 7)], [1.7, 1.2, 0.7], (pal['horn'], pal['horn'], pal['horn']))
    if el == 'elder':  # second, crown-like horn pair
        tube(up, [(14, 13), (15, 8), (18, 5)], [1.5, 1.0, 0.6], (pal['horn'],) * 3)
    for x in range(5, 13):  # mouth line
        up[(x, 21)] = pal['body'][2]
    up[(5, 18)] = INK  # nostril
    up[(13, 15)] = up[(14, 15)] = pal['eye']
    up[(13, 14)] = up[(14, 14)] = INK  # brow
    # elemental motif on the chest
    disc(up, 28, 38, 1.6, pal['motif'][0])
    up[(29, 39)] = pal['motif'][1]
    if el == 'chemtech':
        for (x, y) in [(41, 25), (42, 24), (46, 25)]:
            up[(x, y)] = pal['motif'][0]
    if el == 'hextech':
        line(up, (34, 41), (46, 41), 1, pal['spike'])
    if el == 'elder':  # glowing star-like markings along the flank and neck
        for (x, y) in [(36, 32), (41, 31), (46, 33), (33, 35), (27, 27), (23, 22), (55, 39), (62, 38)]:
            up[(x, y)] = pal['motif'][1]
    up = shift(up, 0, bob)
    # legs (top follows the bob, feet stay on the ground line y=53)
    for (x0, x1, r) in ((29, 28, 2.6), (46, 47, 3.0)):
        tube(m, [(x0, 40 + bob), (x1, 51)], [r, r - 0.4], pal['body'])
        for dx in (-2, 0, 2):
            m[(x1 + dx, 52)] = CREAM  # claws
    m.update(up)
    return outline(m)


def drake_slain(el):
    pal = DRAKE_PALETTES[el]
    m = {}
    tube(m, [(52, 47), (61, 49), (69, 50)], [4, 2.6, 1.3], pal['body'])
    polygon(m, [(66, 51), (71, 47), (71, 52)], pal['spike'])
    ellipse(m, 40, 46, 15, 6.5, pal['body'])
    # folded wing draped over the body
    polygon(m, [(33, 42), (45, 33), (58, 37), (55, 43), (43, 44)], pal['mem'][0],
            fn=lambda x, y: pal['mem'][1] if (x + y) % 6 == 0 else None)
    line(m, (34, 42), (45, 34), 2, pal['body'][2])
    line(m, (45, 34), (58, 37), 1, pal['body'][2])
    _spikes(m, [(30, 40), (52, 41)], pal['spike'], 2)
    tube(m, [(28, 46), (21, 47), (17, 47)], [4.5, 3.8, 3.4], pal['body'])
    ellipse(m, 14, 47, 6, 4.5, pal['body'])
    ellipse(m, 8, 49, 4.5, 3, pal['body'])
    tube(m, [(17, 44), (22, 42), (26, 42)], [1.5, 1.0, 0.6], (pal['horn'],) * 3)
    for (dx, dy) in [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)]:  # X eye
        m[(13 + dx, 46 + dy)] = INK
    m[(5, 51)] = '#d8463b'  # tongue
    for (x, y) in [(31, 51), (33, 52), (47, 51), (49, 52)]:  # limp claws
        m[(x, y)] = CREAM
    return outline(m)


def drake_frames(el):
    idle = [drake_idle(el, i) for i in range(4)]
    return {'idle': idle, 'hit': [flash(idle[0])], 'slain': [drake_slain(el)]}


# ---------------------------------------------------------------------------------------------- serpent
SERP_W, SERP_H = 96, 80
SP = dict(body=('#a46bd8', '#6e3ca6', '#41206c'), plate=('#d2b0ee', '#9c74c4'), spike='#e6d2ff',
          eye='#ff6ad5', eye_hi='#fff4dc', mouth='#26103a', pit=('#1a0f2a', '#2e1a48', '#5a3a80'), glow='#c39bf0')


def _plates(x, y, nx, ny):
    if nx < -0.42:
        return SP['plate'][1] if y % 3 == 0 else SP['plate'][0]
    if 0.3 < nx < 0.6 and y % 9 in (0, 1):  # glowing void markings along the back
        return SP['glow']
    return None


def _pit(m):
    ellipse(m, 52, 74, 32, 5, (SP['pit'][2], SP['pit'][1], SP['pit'][1]))
    ellipse(m, 52, 74.5, 28, 3.6, (SP['pit'][0],) * 3)


def _pit_front(m):
    """Hide everything that sinks below the pit mouth, then redraw the pit's front lip over it."""
    for p in [p for p in m if p[1] >= 75]:
        del m[p]
    lip = {}
    _pit(lip)
    m.update({p: c for p, c in lip.items() if p[1] >= 75})


def serpent_idle(phase):
    sway = (0, 1, 1, 0)[phase]
    jaw = (1, 2, 3, 2)[phase]
    lift = (0, -1, -1, 0)[phase]
    m = {}
    _pit(m)
    # side tendrils rising from the pit
    tube(m, [(30, 74), (25, 66), (27, 59), (31, 56)], [3.2, 2.6, 1.8, 1.0], SP['body'])
    tube(m, [(76, 74), (83, 66), (82, 58), (78, 55)], [3.2, 2.6, 1.8, 1.0], SP['body'])
    up = {}
    # tail spines behind the head
    tube(up, [(50, 26), (61, 21), (70, 23)], [2.6, 1.6, 0.8], SP['body'])
    tube(up, [(51, 32), (63, 32), (71, 37)], [2.4, 1.5, 0.8], SP['body'])
    # body column
    tube(m, [(58, 74), (62, 64), (62 + sway, 54), (57 + sway, 45), (50 + sway, 38)], [12, 12, 11, 10, 9],
         SP['body'], fn=_plates, mode='column')
    for (x, y) in [(73, 66), (73, 57), (69 + sway, 47), (63 + sway, 39)]:  # back spikes pointing right
        polygon(m, [(x - 1, y - 2), (x + 4, y), (x - 1, y + 2)], SP['spike'])
    _pit_front(m)
    # head (with sway + breathing lift)
    ellipse(up, 38, 26, 15, 10, SP['body'])
    ellipse(up, 23, 29, 8, 5.5, SP['body'])
    for (bx, by, tx, ty) in [(31, 18, 28, 9), (39, 17, 41, 6), (47, 19, 54, 11)]:  # crest
        polygon(up, [(bx - 2.5, by + 1), (tx, ty), (bx + 2.5, by + 1)], SP['spike'])
    # open jaw
    polygon(up, [(15, 32), (37, 32), (37, 33 + jaw), (17, 33 + jaw)], SP['mouth'])
    ellipse(up, 28, 35 + jaw, 12, 3.6, SP['body'], fn=_plates)
    for x in range(17, 36, 3):
        up[(x, 32)] = CREAM
        up[(x + 1, 33 + jaw)] = CREAM
    for (ex, ey) in [(28, 23), (34, 21), (40, 23)]:  # three eyes
        for dx in (0, 1):
            for dy in (0, 1):
                up[(ex + dx, ey + dy)] = SP['eye']
        up[(ex, ey)] = SP['eye_hi']
    for (x, y) in [(18, 27), (20, 27)]:  # nostrils
        up[(x, y)] = INK
    m.update(shift(up, sway, lift))
    # void motes
    for (x, y) in [((36 + phase * 3) % 70 + 14, 70 - phase), (66, 68 - phase), (44, 66 - (phase % 2))]:
        m[(x, y)] = SP['glow']
    return outline(m)


def serpent_slain():
    m = {}
    _pit(m)
    tube(m, [(30, 74), (22, 72), (16, 73)], [3.0, 2.2, 1.2], SP['body'])
    tube(m, [(76, 74), (85, 73), (91, 74)], [3.0, 2.2, 1.2], SP['body'])
    tube(m, [(60, 74), (60, 67), (52, 63), (42, 63), (32, 65)], [11, 10.5, 10, 9.5, 9], SP['body'], fn=_plates,
         mode='column')
    for (x, y) in [(70, 64), (60, 54), (48, 54)]:
        polygon(m, [(x - 2, y + 2), (x + 1, y - 3), (x + 3, y + 2)], SP['spike'])
    _pit_front(m)
    ellipse(m, 22, 66, 13, 8, SP['body'])
    ellipse(m, 11, 70, 7, 4.5, SP['body'])
    for (bx, by, tx, ty) in [(18, 59, 13, 55), (26, 58, 27, 52), (33, 61, 39, 57)]:  # drooping crest
        polygon(m, [(bx - 2, by + 1), (tx, ty), (bx + 2, by + 1)], SP['spike'])
    for x in range(6, 26):
        m[(x, 72)] = SP['body'][2]  # closed mouth
    for x in range(8, 24, 4):
        m[(x, 73)] = CREAM
    for (ex, ey) in [(17, 64), (23, 63)]:
        for (dx, dy) in [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)]:
            m[(ex + dx, ey + dy)] = INK
    return outline(m)


def serpent_frames():
    idle = [serpent_idle(i) for i in range(4)]
    return {'idle': idle, 'hit': [flash(idle[0])], 'slain': [serpent_slain()]}
