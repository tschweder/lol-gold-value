"""Contact-sheet helper: lays out labelled sprites on the site's dark teal at an integer scale.

Usage from other scripts:  sheet(out_path, [(label, PIL.Image), ...], scale=4, cols=6, title='...')
"""
from PIL import Image, ImageDraw

BG = '#0c2524'
LABEL = '#a6bec0'
TITLE = '#f2c94c'


def sheet(out, items, scale=4, cols=6, title=None, pad=12):
    cw = max(im.width for _, im in items) * scale + pad * 2
    ch = max(im.height for _, im in items) * scale + pad * 2 + 14
    rows = (len(items) + cols - 1) // cols
    top = 24 if title else 0
    c = Image.new('RGBA', (max(1, min(cols, len(items))) * cw, rows * ch + top), BG)
    d = ImageDraw.Draw(c)
    if title:
        d.text((pad, 6), title, fill=TITLE)
    for n, (label, im) in enumerate(items):
        x, y = (n % cols) * cw, (n // cols) * ch + top
        big = im.convert('RGBA').resize((im.width * scale, im.height * scale), Image.NEAREST)
        c.alpha_composite(big, (x + (cw - big.width) // 2, y + pad + 14 + (ch - pad * 2 - 14 - big.height)))
        d.text((x + pad // 2, y + pad // 2), label, fill=LABEL)
    c.convert('RGB').save(out)
    return out
