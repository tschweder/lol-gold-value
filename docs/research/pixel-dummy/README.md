# Pixel-art training dummy + settings panel: asset research

Research for replacing the DPS damage-over-time chart with an animated pixel-art training dummy (hit flash/shake,
floating numbers, HP bar, knocked-over state) and a pixel-styled settings panel (max HP, current HP %, armor, MR,
damage reduction, presets). Retrieved 2026-12-05. Nothing in `apps/web` was changed.

Constraints applied: licence must allow a public website (CC0 preferred; CC-BY only with exact attribution
recorded; no NC, no unclear terms, nothing ripped from games, no Riot assets); files must be downloadable so they
can be self-hosted (strict CSP, no third-party loads); must read on the dark teal UI at 2-4x integer scale.

**Recommendation: draw our own dummy (candidate 0).** For the icons, use our own too, or Kenney 1-Bit (CC0) if
we want a bigger set. Font: **Silkscreen** (`@fontsource/silkscreen`, OFL-1.1). No attribution text is needed
for this combination.

## Layout

```
assets/<candidate>/           only the files we would need + LICENSE.txt / SOURCE.txt (+ original License.txt for Kenney)
assets/original-dummy/        our own sprite: frames, sheet, icons, frames JSON, SVG sample
previews/NN-*.png             contact sheets, 4x (10-* is 3x) on #0c2524
tools/make_original_dummy.py  draws the original dummy + icons in code (Pillow)
tools/make_previews.py        Pillow contact sheets from assets/
tools/render_browser_previews.cjs   Chromium sheets: fonts (08), mock panel (09), game-icons (07)
```

Regenerate: `python3 -I tools/make_original_dummy.py && python3 -I tools/make_previews.py`, then
`SCRATCH=<tmp> NODE_PATH=<playwright path from scripts/recon-ui/run.sh> node tools/render_browser_previews.cjs <dir with unpacked @fontsource tarballs> [game-icons svg dir]`.

## Summary table

| # | Candidate | Source | Licence (verified on page) | Hit / destroyed frames | Size | Verdict |
|---|---|---|---|---|---|---|
| 0 | **Original dummy (ours)** | `tools/make_original_dummy.py` | ours (can be CC0 / project licence) | yes: idle, hit-flash, hit-lean, worn, destroyed | 64x52 frames (art 32x48) | **Recommended** |
| 1 | ArlanTR "Dummy Pixel art" | opengameart.org/content/dummy-pixel-art | CC0 | no (1 frame); flash/lean/fall can be generated | 64x64 canvas, sprite 24x64 | Best third-party dummy. Fallback if we don't want ours |
| 2 | CazBee "Dummy" | caz-bee.itch.io/dummy | CC0 (itch "Asset license" field) | hurt x2 (red tint); no destroyed frame | 32x32 cells | Too small/plain, reads like a chess pawn. Reject |
| 3 | Lil Pie "Target Dummy" | opengameart.org/content/target-dummy-training-dummy | CC-BY 3.0, attribution required | no | 64x64 canvas, sprite 33x34 | Masked top-down figure, dark parts get lost on teal, needs credit. Reject |
| 4 | Kenney "1-Bit Pack" (icons) | kenney.nl/assets/1-bit-pack (OGA mirror) | CC0 | n/a: has heart, **broken heart**, shields, skull, +/− | 16x16 | Good icon source, easy to recolour. Use if ours aren't enough |
| 5 | Kenney "Pixel UI pack" | kenney.nl/assets/pixel-ui-pack (OGA mirror) | CC0 | n/a: arrows, bar caps, 9-slice panels | 16x16 pieces, 48x48 panels | Panels are light/beige, wrong for dark UI. Arrows only. Optional |
| 6 | "496 pixel art icons" (7Soul1) | opengameart.org/content/496-pixel-art-icons-for-medievalfantasy-rpg | CC0 (repack; see provenance note) | n/a: heart, orbs, winged shield | 34x34 | Pretty but painterly, no plain shield, provenance caveat. Reject |
| - | game-icons.net | game-icons.net | CC BY 3.0 (credit each author) | n/a | vector | Not pixel art; forced onto 16 px it turns to mush (preview 07). Reject |

Rejected without download (licence): Elthen "2d Pixel Art Training Dummy" (terms live on a Patreon post that returned
403, so we can't check them); Otsoga "Training Dummy" and WarsVault "Straw Training Dummy" (no licence stated; WarsVault
does have Hit x9 / Death x16 frames, but we can't use it); SilentShadow "Dummy Sprite" (informal home-made terms,
32x32, 5 colours); AntumDeluge "Training Dummy" (CC BY-SA 3.0 share-alike, four authors, derived from Stendhal).

---

## 0. Original dummy, drawn in code (recommended)

- Files: `assets/original-dummy/` holds `dummy-sheet.png` (5 frames x 64x52, 2.5 KB) and `dummy-<frame>.png`. `dummy-frames.json`
  has the palette plus every frame as rows of palette keys, ready to port to TS. `dummy-idle.svg` is a `<rect>`-run proof
  (17 KB: PNG/canvas is lighter). `icon-{heart,heart-broken,shield,orb,dr,plus,minus}.png` are 7x7 to 11x12 px.
- Previews: `previews/00-original-dummy.png`, `00-original-icons.png`, and `09-mock-panel-original-dummy.png` (the
  dummy in a stage with an HP bar, floating numbers and the settings panel in Silkscreen).
- Licence: none needed. We wrote it, so the "ripped from a game" and attribution questions don't come up.

**Spec (what the implementation needs):**
- Grid: 32x48 art plus a 1 px outline, in a 64x52 frame. The extra width gives the fallen body room on the right. Show it
  at 3x (192x156) or 4x. Use only integer scales with `image-rendering: pixelated`.
- Palette: 13 colours. Outline `#14181a` (= `--ink`, keeps the sprite separate from the teal). Burlap `#efd4a0 / #c9a26b / #94703f`.
  Straw `#f2c94c` (= `--gold`) / `#b8862a`. Wood `#8a5530 / #5a341d`. Target `#d8463b / #9e2c27` + cream `#ede8da` (= `--text`).
  Stitches `#3a2a1c`. Flash `#fff4dc`. Warm burlap on cool teal gives strong contrast without new accent colours.
- Frames:
  - `idle`.
  - `hit-flash`: every pixel inside the outline turns cream, shown 1-2 frames (~60 ms). It can also be done at runtime
    with a CSS filter or a 2nd sprite.
  - `hit-lean`: head +2 px, body +1 px, plus 3 straw specks. Alternate with idle for the shake. Add a ±1-2 px
    `translateX` keyframe on the wrapper for heavy hits.
  - `worn`: torn burlap with straw poking out, for HP < ~35 %.
  - `destroyed`: splintered stump, body rotated 90° lying on the ground, snapped arm stick, scattered straw.
- Runtime effects that need no extra art: floating numbers (absolutely positioned spans in the pixel font with a
  3 px hard `text-shadow` in `--ink`, rising and fading 600-800 ms, crits larger in `--under`). HP bar (CSS divs with
  3 px hard box-shadow borders, plus a "recent damage" segment that drains after a delay). On destroy: switch the frame,
  then reset/"respawn" after ~1.5 s.
- Rendering options: (a) self-host `dummy-sheet.png` as a CSS sprite (`background-position` steps): simplest, CSP `'self'`.
  (b) Draw `dummy-frames.json` onto a `<canvas>` at the chosen scale: no image files, easy recolour (e.g. the flash).
  (c) Inline SVG `<rect>` runs: fine for one frame, too heavy for 5. Avoid `data:` URIs unless the CSP allows them.
- Cost: the sprite already exists here. Refining the art (more shading on the post, a 2nd hit pose) is roughly an hour of
  editing the generator.

## 1. ArlanTR "Dummy Pixel art" (CC0)

- Source: https://opengameart.org/content/dummy-pixel-art (file `dummy_2.png`; `dummy_3.png` is pixel-identical).
  Author: ArlanTR (https://opengameart.org/users/arlantr). Posted 2024-08-25.
- Licence: page field "License(s): **CC0**". Page text: "Dummy for a plataforming game". No attribution needed.
- Contents: one frame. 64x64 canvas, sprite bbox 24x64 (x 20-44), 13 colours, no outline. It has burlap sack body and head,
  stitched X eyes, a red/white target, rope belts, straw collar and skirt, and a small post.
- On #0c2524 (`previews/01-oga-arlantr-dummy.png`, `10-dummies-side-by-side.png`): reads well. The light burlap and red
  target pop. Only the dark-brown post and rope edges fade a bit, since there is no outline (we could add a 1 px `--ink` outline in code).
- Frames: no hit/destroyed. The preview shows generated versions: a hit-flash (silhouette fill), a lean (row shear) and a
  knocked-over pose (lossless 90° rotation). All are acceptable, and CC0 allows modification. It has no arms and is tall and
  narrow (1:2.7), so it fills a wide stage less well than ours.
- Verdict: best third-party option, with zero licence risk. Use it if we prefer a found sprite to our own.

## 2. CazBee "Dummy" (CC0)

- Source: https://caz-bee.itch.io/dummy (free download: `dummy.png` 683 B, `dummy.aseprite`). Author: CazBee.
- Licence: itch "Asset license" field = "**Creative Commons Zero v1.0 Universal**". The description says: "These assets can be
  used in free and commercial projects. You can modify the assets as you need. Credit is not necessary but always
  appreciated." Page also states "No generative AI was used".
- Contents: 64x64 sheet with 32x32 cells: idle (grey/white with a black-and-white double outline), hurt 1 and hurt 2 (red tint,
  slight squash). 12 colours.
- On #0c2524 (`previews/02-itch-cazbee-dummy.png`): high contrast thanks to the white outline, but it's tiny and abstract.
  It looks like a pawn or a punching bag, not a training dummy. It also clashes with the warm gold UI.
- Frames: has hurt frames, no destroyed frame. Verdict: reject.

## 3. Lil Pie "Target Dummy / Training Dummy" (CC-BY 3.0)

- Source: https://opengameart.org/content/target-dummy-training-dummy (file `sprite_targetdummy04_0.png`). Author: Lil Pie
  (https://opengameart.org/users/lil-pie). Posted 2020-10-06.
- Licence: page field "License(s): **CC-BY 3.0**". The attribution notice says, verbatim:
  **"Target Dummy by Lil Pie, usable under Creative Commons Attribution 3.0 license."** If we used it, this string would have
  to appear on the site with a link to the source page and https://creativecommons.org/licenses/by/3.0/, plus a note
  that we modified it.
- Contents: one frame, 64x64 canvas, sprite 33x34, top-down 3/4 view, ~68 colours. It has a bucket/mask head with red eyes,
  arms with straw hands and a target on the belly.
- On #0c2524 (`previews/03-oga-lilpie-target-dummy.png`): no outline, so the dark head and legs sink into the teal. The masked,
  red-eyed figure reads more like an enemy than a dummy.
- Frames: none. Verdict: reject. It is weaker than #1 and needs attribution.

## 4. Kenney "1-Bit Pack" v1.1 (CC0): panel icons

- Source: https://kenney.nl/assets/1-bit-pack. The page says "CC0 License", tile size 16 x 16, 1,078 assets. We downloaded it from
  Kenney's own OGA mirror https://opengameart.org/content/1-bit-pack (kenney.nl blocks scripted downloads).
- Licence (from the bundled `License.txt`): "License: (Creative Commons Zero, CC0) ... This content is free to use in personal,
  educational and commercial projects. Support us by crediting Kenney or www.kenney.nl (this is not mandatory)".
- Kept: the colour and monochrome transparent packed tilesheets (768x352 = 48x22 tiles), plus cropped `icons/` (each has a
  `-mono` white variant): heart, heart-outline, **heart-broken** (good for "destroyed"), heart-cracked, 4 shields, skull,
  magic-burst, sparkle-seal, potion/flask (blue), ring-gem, coin, plus, minus. The sheet also has 0-9 / A-Z glyph tiles. Tile
  coordinates are in `SOURCE.txt`.
- On #0c2524 (`previews/04-kenney-1bit-icons.png`): crisp, flat, single-colour. The mono tiles tinted to our tokens
  (`--under`, `--dim`, `--gold`, `--passive`) blend with the UI. That suits a "pixel" panel that still looks like Gold Value.
  Gap: no real "magic orb". The closest are the blue potion, ring-gem or magic-burst, so draw the orb ourselves (ours exists) or
  use a potion.
- Verdict: good, no-attribution icon set if we need more icons than ours.

## 5. Kenney "Pixel UI pack" (CC0): panels, buttons, bars

- Source: https://kenney.nl/assets/pixel-ui-pack. Downloaded from https://opengameart.org/content/pixel-ui-pack-750-assets
  (field "License(s): CC0"). Authors: Kenney Vleugels, with help by Lynn Evers.
- Licence (bundled `License.txt`): "License (Creative Commons Zero, CC0) ... You may use these graphics in personal and
  commercial projects. Credit (Kenney or www.kenney.nl) would be nice but is not mandatory."
- Kept: `UIpackSheet_transparent.png` (16x16 tiles, 2 px margin) and `pieces/`: yellow stepper arrows (small and big), 3-piece bars
  (yellow/green/orange), knob, and the 9-slice "Ancient" brown and grey-inlay panels.
- On #0c2524 (`previews/05-kenney-pixel-ui.png`): the yellow arrows suit our gold accent. The bars and panels are bright
  (light grey/beige/saturated green) and would need recolouring to fit the dark teal. CSS gets the same "pixel plaque" look with
  3 px hard `box-shadow` borders (see the mock in preview 09) and no images.
- Verdict: optional. Possibly the stepper arrows, otherwise not needed.

## 6. "496 pixel art icons for medieval/fantasy RPG" (CC0, with a provenance caveat)

- Source: https://opengameart.org/content/496-pixel-art-icons-for-medievalfantasy-rpg (zip `496_RPG_icons.zip`). Uploader:
  gnola14 (2015-03-24, repack). Original artist: Henrique Lazarini ("7Soul1").
- Licence: page field "License(s): **CC0**". Caveat, quoted from the page: "I had to remove some icons that were not compatible
  with the Public Domain license, since they were derivative works from copyrighted games." The original 420-icon OGA page
  returned 403, so we couldn't re-check the original terms.
- Kept: 7 icons, 34x34. S_Holy01 (pink heart), S_Holy09 (winged shield), A_Armor04 (helmet), S_Water07 / S_Ice06 /
  S_Magic04 / S_Light03 (orbs).
- On #0c2524 (`previews/06-oga-496-rpg-icons.png`): rich and well outlined. The orbs are the best "magic resist" icons in
  this research. But the soft, painterly shading and 34 px size don't match a 16 px panel, and there is no plain shield.
- Verdict: reject. If we wanted a fancier MR orb, S_Water07 is the one.

## game-icons.net (CC BY 3.0), evaluated only

- https://game-icons.net/about.html, quoted: "They are provided provided under the terms of the Creative Commons 3.0 BY license."
  The site's suggested credit: "Icons made by {author}. Available on https://game-icons.net". Every author used must be named
  (e.g. Lorc, Delapouite, sbed, Skoll, Zeromancer).
- `previews/07-game-icons-net.png` shows 8 SVGs (checked-shield, crystal-ball, heart-organ, magic-swirl, shield-reflect by Lorc;
  shield by sbed; hearts by Skoll; heart-plus by Zeromancer) as vectors and forced onto a 16x16 grid. Simple silhouettes
  (heart, sbed shield) survive. Detailed ones (crystal ball, swirl) turn to noise. Not pixel art, and it needs per-author credit.
  The SVGs weren't kept in `assets/`.

## Palette

Pixel-art palettes aren't copyrightable. Lospec palettes (e.g. "Resurrect 64", "Endesga 32") can be used freely for
reference. We didn't adopt one: the original sprite takes its key colours straight from our tokens
(`--ink`, `--gold`, `--text`) plus warm burlap/wood/red, so it matches the site without a foreign palette.

## Font recommendation

Specimens: `previews/08-pixel-fonts.png`. All candidates are OFL-1.1 on npm as `@fontsource/<name>` v5.3.x, so they self-host
like the existing `@fontsource/ibm-plex-mono`. Digit widths at 16px are in `previews/08-pixel-fonts-digit-widths.json`.

**Pick: Silkscreen** (`@fontsource/silkscreen`, weights 400 and 700).
- Designed on an 8 px grid: crisp at 8 / **16** / 24 / 32 px. Use 16 px for labels and values (the site minimum is 12 px)
  and 24-32 px for floating damage numbers.
- Wide, all-caps pixel letters that read as "game UI" without being as heavy as Press Start 2P. It has a 700 weight for emphasis.
- Caveat: digits are proportional ("1" is narrower than "0"). Put stepper values in fixed-width centred boxes so they don't
  jitter. Use ASCII "-" for minus signs.
- Alternatives: **Press Start 2P** (monospaced digits, classic look, but very wide, so 8/16 px only); **VT323** (monospaced
  and compact, terminal look, good for a live HP counter); **Tiny5** (equal-width digits, but uneven at 16 px). Pixelify Sans,
  Jersey 10 and Micro 5 are condensed and a bit soft at small sizes.

## Attribution needed

- Recommended set (original dummy + original icons + Silkscreen): **none**. Silkscreen is OFL, which only requires
  keeping the licence with the font files. `@fontsource` ships it in the package.
- If Kenney (#4/#5), ArlanTR (#1), CazBee (#2) or the 496 icons (#6) are used: none required (CC0). Optional courtesy credit:
  "Icons by Kenney (kenney.nl), CC0".
- Only if Lil Pie (#3) were used: "Target Dummy by Lil Pie, usable under Creative Commons Attribution 3.0 license." with links.
- Only if game-icons.net were used: "Icons made by Lorc, sbed, Skoll, Zeromancer. Available on https://game-icons.net (CC BY 3.0)."

---

## Follow-up (2026-12-05): monsters, Smite and proc effects (SPEC-dummy-runes-items-smite.md §3)

Original sprites in the dummy's style (1 px `--ink` outline, top-left 3-tone shading, cream `#fff4dc` hit flash,
1 art px = 1 px, shown at integer scale). Generator: `tools/make_pixel_sprites.py` (uses `pixelkit.py`,
`sprites_monsters.py`, `sprites_fx.py`). Output only in `apps/web/public/img/pixel/`: `drakes.png`, `serpent.png`,
`smite.png`, `rune-fx.png`, `item-fx.png`, frame map `sprites.json` (sheet → sprite → animation → `[x,y,w,h]` frames,
`ms`, `loop`, `anchor`), `LICENSE.txt`. Contact sheets (4x, #0c2524): `previews/20-drakes.png` … `24-item-fx.png`,
all in one: `previews/29-pixel-sprites-contact.png`.

Drake variants: CommunityDragon `16.23/game/data/characters/` has `sru_dragon_fire`, `_water`, `_earth`, `_air`,
`_hextech`, `_chemtech` and `_elder` (plus event-only `_party` and `_ruined`, which we didn't draw), so the
recolours are infernal, ocean, mountain, cloud, hextech, chemtech and elder. The latest Data Dragon version is 16.23.1.
