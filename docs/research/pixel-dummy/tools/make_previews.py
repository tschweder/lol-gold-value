"""Builds the Pillow contact sheets in ../previews from the files in ../assets (4x, on #0c2524).

Run:  python3 -I docs/research/pixel-dummy/tools/make_previews.py
(make_original_dummy.py must have been run first; the browser-rendered sheets come from render_browser_previews.cjs)
"""
import math
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from contact_sheet import sheet  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..'))
A = os.path.join(ROOT, 'assets')
P = os.path.join(ROOT, 'previews')


def img(*parts):
    return Image.open(os.path.join(A, *parts)).convert('RGBA')


def flash(im, colour=(255, 244, 220, 255)):
    """Hit-flash we would generate in code: every opaque pixel -> cream, outline kept if near-black."""
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a > 0 and r + g + b > 120:
                px[x, y] = colour
    return out


def lean(im, max_shift=2, pivot=None):
    """Rows above `pivot` shift right proportionally (a 'rock back' pose without re-drawing)."""
    bbox = im.getbbox()
    pivot = pivot or bbox[3]
    out = Image.new('RGBA', (im.width + max_shift + 1, im.height))
    for y in range(im.height):
        s = round(max_shift * max(0, pivot - y) / max(1, pivot - bbox[1]))
        out.paste(im.crop((0, y, im.width, y + 1)), (s, y))
    return out


def knocked_over(im):
    """Destroyed state by a lossless 90-degree turn, settled on the bottom edge."""
    r = im.crop(im.getbbox()).rotate(-90, expand=True)
    out = Image.new('RGBA', (max(im.width, r.width) + 4, im.height))
    out.alpha_composite(r, (2, im.height - r.height - 1))
    return out


def tint(im, hexcol):
    c = tuple(int(hexcol[i:i + 2], 16) for i in (1, 3, 5))
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            if px[x, y][3]:
                px[x, y] = c + (px[x, y][3],)
    return out


def hstack(ims, gap=0):
    w = sum(i.width for i in ims) + gap * (len(ims) - 1)
    h = max(i.height for i in ims)
    out = Image.new('RGBA', (w, h))
    x = 0
    for i in ims:
        out.alpha_composite(i, (x, h - i.height))
        x += i.width + gap
    return out


def main():
    os.makedirs(P, exist_ok=True)

    # 00 original (ours)
    fr = ['idle', 'hit-flash', 'hit-lean', 'worn', 'destroyed']
    sheet(os.path.join(P, '00-original-dummy.png'),
          [(f, img('original-dummy', f'dummy-{f}.png')) for f in fr],
          cols=5, title='ORIGINAL (drawn in code, no licence question) - 64x52 frames, 4x on #0c2524')
    icons = ['heart', 'heart-broken', 'shield', 'orb', 'dr', 'plus', 'minus']
    sheet(os.path.join(P, '00-original-icons.png'),
          [(i, img('original-dummy', f'icon-{i}.png')) for i in icons], cols=7,
          title='ORIGINAL panel icons - 11x10 / 11x12 / 7x7 px, 4x')

    # 01 ArlanTR (CC0) + what we would derive from it in code
    d = img('oga-arlantr-dummy', 'dummy.png')
    sheet(os.path.join(P, '01-oga-arlantr-dummy.png'),
          [('idle (original file)', d), ('hit-flash (derived)', flash(d)), ('lean (derived)', lean(d)),
           ('knocked over (derived)', knocked_over(d))],
          cols=4, title='ArlanTR "Dummy Pixel art" - CC0 - 64x64 canvas, sprite 24x64, 13 colours - 4x')

    # 02 CazBee (CC0): 64x64 sheet, 32x32 cells: idle (0,0), hurt (0,32) + (32,32)
    s = img('itch-cazbee-dummy', 'dummy.png')
    cells = [('idle', s.crop((0, 0, 32, 32))), ('hurt 1', s.crop((0, 32, 32, 64))), ('hurt 2', s.crop((32, 32, 64, 64))),
             ('knocked over (derived)', knocked_over(s.crop((0, 0, 32, 32))))]
    sheet(os.path.join(P, '02-itch-cazbee-dummy.png'), cells, cols=4,
          title='CazBee "Dummy" - CC0 - 32x32 cells, 12 colours - 4x')

    # 03 Lil Pie (CC-BY 3.0)
    t = img('oga-lilpie-target-dummy', 'target-dummy.png')
    sheet(os.path.join(P, '03-oga-lilpie-target-dummy.png'),
          [('idle (original file)', t), ('hit-flash (derived)', flash(t)), ('lean (derived)', lean(t)),
           ('knocked over (derived)', knocked_over(t))],
          cols=4, title='Lil Pie "Target Dummy" - CC-BY 3.0 (attribution required) - 64x64 canvas, sprite 33x34 - 4x')

    # 04 Kenney 1-bit icons: original colours + mono tinted to the site's tokens
    names = ['heart', 'heart-outline', 'heart-broken', 'shield-steel', 'shield-wood', 'shield-banded', 'magic-burst',
             'potion-blue', 'ring-gem-blue', 'skull', 'plus', 'minus']
    items = [(n, img('kenney-1bit-pack', 'icons', f'{n}.png')) for n in names]
    toks = [('--under', 'heart', '#f08a5d'), ('--under', 'heart-broken', '#f08a5d'),
            ('--dim', 'shield-steel', '#a6bec0'), ('--gold', 'shield-banded', '#f2c94c'),
            ('--passive', 'magic-burst', '#8fd3c1'), ('--gold', 'plus', '#f2c94c')]
    items += [(lbl, tint(img('kenney-1bit-pack', 'icons', f'{n}-mono.png'), c)) for lbl, n, c in toks]
    sheet(os.path.join(P, '04-kenney-1bit-icons.png'), items, cols=6,
          title='Kenney 1-Bit Pack - CC0 - 16x16 tiles; row 3 = monochrome tiles tinted to Gold Value tokens - 4x')

    # 05 Kenney Pixel UI: steppers, bars, panels
    pc = lambda n: img('kenney-pixel-ui-pack', 'pieces', f'{n}.png')  # noqa: E731
    hp = hstack([pc('bar-green-left')] + [pc('bar-green-mid')] * 3 + [pc('bar-green-right')])
    gold = hstack([pc('bar-yellow-left')] + [pc('bar-yellow-mid')] * 3 + [pc('bar-yellow-right')])
    stepper = hstack([pc('arrow-left-yellow'), pc('arrow-right-yellow')], gap=2)
    sheet(os.path.join(P, '05-kenney-pixel-ui.png'),
          [('stepper arrows', stepper), ('big arrows', hstack([pc('arrow-left-yellow-big'), pc('arrow-right-yellow-big')], 2)),
           ('bar (green, 5 tiles)', hp), ('bar (yellow)', gold), ('panel ancient brown 48px', pc('panel-ancient-brown')),
           ('panel grey inlay 44px', pc('panel-ancient-grey-inlay'))],
          cols=3, title='Kenney Pixel UI pack - CC0 - 16x16 pieces + 48x48 9-slice panels - 4x')

    # 06 496 RPG icons (CC0)
    sheet(os.path.join(P, '06-oga-496-rpg-icons.png'),
          [(n, img('oga-496-rpg-icons', f'{n}.png')) for n in
           ['S_Holy01', 'S_Holy09', 'A_Armor04', 'S_Water07', 'S_Ice06', 'S_Magic04', 'S_Light03']],
          cols=7, title='"496 pixel art icons" (H. Lazarini / 7Soul1, repack gnola14) - CC0 - 34x34 - 4x')

    # 10 side by side: the three dummies + ours at the same 3x scale
    sheet(os.path.join(P, '10-dummies-side-by-side.png'),
          [('ours (64x52)', img('original-dummy', 'dummy-idle.png')), ('ArlanTR CC0', d),
           ('CazBee CC0', s.crop((0, 0, 32, 32))), ('Lil Pie CC-BY', t)],
          scale=3, cols=4, title='All dummy candidates at the same 3x scale on #0c2524')
    print('previews written to', P)


if __name__ == '__main__':
    main()
