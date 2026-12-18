"""Builds the original pixel sprites for the dummy stage / Smite minigame (SPEC-dummy-runes-items-smite.md §3).

Run:  python3 -I docs/research/pixel-dummy/tools/make_pixel_sprites.py
Writes (only) apps/web/public/img/pixel/:
  drakes.png         7 rows (infernal, ocean, mountain, cloud, hextech, chemtech, elder) x 6 frames of 72x56
  serpent.png        6 frames of 96x80 (purple void serpent, the Baron stand-in)
  smite.png          5 frames of 32x64
  rune-fx.png        one row per rune effect, frames 8x8 .. 16x16
  item-fx.png        one row per item-state effect, frames 12x12 / 16x16
  sprites.json       frame map: sheet -> sprite -> animation -> [[x, y, w, h], ...] + ms / loop / anchor
  LICENSE.txt
and the 4x contact sheets on #0c2524 into docs/research/pixel-dummy/previews/20..29-*.png.
"""
import json
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import sprites_fx as fx  # noqa: E402
import sprites_monsters as mon  # noqa: E402
from contact_sheet import sheet  # noqa: E402
from pixelkit import to_image  # noqa: E402

REPO = os.path.normpath(os.path.join(HERE, '..', '..', '..', '..'))
OUT = os.path.join(REPO, 'apps', 'web', 'public', 'img', 'pixel')
PREV = os.path.normpath(os.path.join(HERE, '..', 'previews'))

GEN = 'docs/research/pixel-dummy/tools/make_pixel_sprites.py'


def check_bounds(name, frames, w, h):
    for i, m in enumerate(frames):
        out = [p for p in m if not (0 <= p[0] < w and 0 <= p[1] < h)]
        # outline pixels may legitimately fall off an edge the art touches (e.g. the Smite bolt entering at y=0)
        art_out = [p for p in out if m[p] != '#14181a']
        if art_out:
            raise SystemExit(f'{name} frame {i}: {len(art_out)} art pixels outside {w}x{h}, e.g. {art_out[:3]}')


class Sheet:
    """Row packer: each sprite is one row of equal-size frames, rows stacked top to bottom."""

    def __init__(self, name):
        self.name, self.rows, self.meta = name, [], {}

    def add(self, sprite_id, size, anims, anchor=None, note=None):
        """anims: {anim_name: (frames, ms, loop)} — frames are appended to the row in anim order."""
        w, h = size
        flat = []
        spec = {}
        for an, (frames, ms, loop) in anims.items():
            check_bounds(f'{sprite_id}.{an}', frames, w, h)
            spec[an] = {'start': len(flat), 'count': len(frames), 'ms': ms, 'loop': loop}
            flat += frames
        self.rows.append((sprite_id, size, flat, spec, anchor, note))

    def build(self):
        W = max(s[0] * len(fr) for _, s, fr, *_ in self.rows)
        H = sum(s[1] for _, s, *_ in self.rows)
        im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        sprites = {}
        y = 0
        for sid, (w, h), flat, spec, anchor, note in self.rows:
            for i, m in enumerate(flat):
                im.alpha_composite(to_image(m, w, h), (i * w, y))
            anims = {}
            for an, s in spec.items():
                anims[an] = {'frames': [[(s['start'] + k) * w, y, w, h] for k in range(s['count'])],
                             'ms': s['ms'], 'loop': s['loop']}
            sprites[sid] = {'frameSize': [w, h], 'anchor': anchor or [w // 2, h // 2], 'animations': anims}
            if note:
                sprites[sid]['note'] = note
            y += h
        return im, sprites


def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(PREV, exist_ok=True)
    sheets = {}
    previews = {}

    # ---- drakes ----
    s = Sheet('drakes')
    pv = []
    for el in mon.DRAKE_PALETTES:
        f = mon.drake_frames(el)
        s.add(f'drake.{el}', (mon.DRAKE_W, mon.DRAKE_H),
              {'idle': (f['idle'], 200, True), 'hit': (f['hit'], 90, False), 'slain': (f['slain'], 0, False)},
              anchor=[38, 53], note='anchor = ground point under the body; faces left')
        pv += [(f'{el} idle{i}', to_image(m, mon.DRAKE_W, mon.DRAKE_H)) for i, m in enumerate(f['idle'])]
        pv += [(f'{el} hit', to_image(f['hit'][0], mon.DRAKE_W, mon.DRAKE_H)),
               (f'{el} slain', to_image(f['slain'][0], mon.DRAKE_W, mon.DRAKE_H))]
    sheets['drakes'] = s
    previews['20-drakes'] = (pv, 6, 'Drakes (original) - 72x56 frames: idle x4 (loop), hit flash, slain - 4x')

    # ---- serpent ----
    s = Sheet('serpent')
    f = mon.serpent_frames()
    s.add('serpent', (mon.SERP_W, mon.SERP_H),
          {'idle': (f['idle'], 240, True), 'hit': (f['hit'], 90, False), 'slain': (f['slain'], 0, False)},
          anchor=[52, 74], note='purple void serpent (Baron stand-in); anchor = centre of the pit; faces left')
    sheets['serpent'] = s
    previews['21-serpent'] = ([(f'idle{i}', to_image(m, mon.SERP_W, mon.SERP_H)) for i, m in enumerate(f['idle'])]
                              + [('hit', to_image(f['hit'][0], mon.SERP_W, mon.SERP_H)),
                                 ('slain', to_image(f['slain'][0], mon.SERP_W, mon.SERP_H))],
                              3, 'Void serpent (original) - 96x80 frames - 4x')

    # ---- smite ----
    s = Sheet('smite')
    size, fr = fx.smite()
    s.add('smite', size, {'strike': (fr, 60, False)}, anchor=[16, 58],
          note='anchor = impact point; place it on the monster centre; total ~300 ms')
    sheets['smite'] = s
    previews['22-smite'] = ([(f'strike{i}', to_image(m, *size)) for i, m in enumerate(fr)], 5,
                            'Smite strike (original) - 32x64, 5 frames - 4x')

    # ---- rune fx ----
    s = Sheet('rune-fx')
    pv = []
    runes = [
        ('electrocute', fx.electrocute, {'burst': (None, 70, False)}),
        ('lethal-tempo-pip', fx.lethal_tempo_pip, {'empty': 1, 'pop': 1, 'filled': 1, 'max': 1}),
        ('conqueror-flame', fx.conqueror_flame, {'loop': (None, 120, True)}),
        ('conqueror-pip', fx.conqueror_pip, {'empty': 1, 'filled': 1, 'full': 1}),
        ('press-the-attack', fx.press_the_attack, {'mark1': 1, 'mark2': 1, 'mark3': 1, 'burst': (2, 90, False)}),
        ('first-strike-coin', fx.first_strike_coin, {'spin': (None, 110, True)}),
        ('dark-harvest-soul', fx.dark_harvest_soul, {'float': (None, 140, True)}),
        ('arcane-comet', fx.arcane_comet, {'fall': (3, 70, False), 'impact': (1, 140, False)}),
        ('summon-aery', fx.summon_aery, {'fly': (None, 100, True)}),
        ('grasp-ring', fx.grasp_ring, {'charge0': 1, 'charge1': 1, 'charge2': 1, 'charge3': 1, 'charge4': 1,
                                       'ready': 1}),
        ('phase-rush', fx.phase_rush, {'streak': (None, 80, True)}),
        ('hail-of-blades', fx.hail_of_blades, {'rain': (None, 90, True)}),
    ]
    sheets['rune-fx'] = s
    for sid, fn, layout in runes:
        size, frames = fn()
        anims, k = {}, 0
        for an, spec in layout.items():
            if spec == 1:  # single static state frame
                anims[an] = (frames[k:k + 1], 0, False)
                k += 1
            else:
                cnt, ms, loop = spec
                cnt = cnt or len(frames) - k
                anims[an] = (frames[k:k + cnt], ms, loop)
                k += cnt
        assert k == len(frames), sid
        s.add(f'rune.{sid}', size, anims)
        pv += [(f'{sid} {i}', to_image(m, *size)) for i, m in enumerate(frames)]
    previews['23-rune-fx'] = (pv, 8, 'Rune proc effects (original) - 8..16 px frames - 4x')

    # ---- item fx ----
    s = Sheet('item-fx')
    pv = []
    for sid, fn, an, ms, loop in [('spellblade-ring', fx.spellblade_ring, 'glow', 140, True),
                                  ('energized-spark', fx.energized_spark, 'spark', 70, False),
                                  ('proc-flash', fx.proc_flash, 'flash', 70, False)]:
        size, frames = fn()
        s.add(f'item.{sid}', size, {an: (frames, ms, loop)})
        pv += [(f'{sid} {i}', to_image(m, *size)) for i, m in enumerate(frames)]
    sheets['item-fx'] = s
    previews['24-item-fx'] = (pv, 5, 'Item-state effects (original) - 12/16 px frames - 4x')

    # ---- write sheets + json ----
    manifest = {
        'version': 1,
        'generatedBy': GEN,
        'licence': 'Original work for Gold Value (see LICENSE.txt); no third-party art.',
        'render': 'Draw at an integer scale (3x/4x) with image-rendering: pixelated. Frame rects are '
                  '[x, y, w, h] in sheet pixels. ms = suggested time per frame (0 = hold); loop = repeat.',
        'sheets': {},
    }
    for name, sh in sheets.items():
        im, sprites = sh.build()
        im.save(os.path.join(OUT, f'{name}.png'), optimize=True)
        manifest['sheets'][name] = {'file': f'{name}.png', 'size': list(im.size), 'sprites': sprites}
    with open(os.path.join(OUT, 'sprites.json'), 'w') as fh:
        json.dump(manifest, fh, indent=1)
    with open(os.path.join(OUT, 'LICENSE.txt'), 'w') as fh:
        fh.write('Original pixel art drawn in code for Gold Value (lol.stragas.com), 2026-12-05.\n'
                 f'Generator: {GEN} (+ sprites_monsters.py, sprites_fx.py, pixelkit.py).\n'
                 'No third-party or Riot Games art was used or traced; the monsters and effects are generic designs.\n'
                 'May be licensed under the project licence or dedicated to the public domain (CC0 1.0). '
                 'No attribution required.\n')

    # ---- previews ----
    parts = []
    for key, (items, cols, title) in previews.items():
        p = sheet(os.path.join(PREV, f'{key}.png'), items, scale=4, cols=cols, title=title)
        parts.append(Image.open(p))
    W = max(p.width for p in parts)
    combo = Image.new('RGB', (W, sum(p.height for p in parts)), '#0c2524')
    y = 0
    for p in parts:
        combo.paste(p, (0, y))
        y += p.height
    combo.save(os.path.join(PREV, '29-pixel-sprites-contact.png'))
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)))


if __name__ == '__main__':
    main()
