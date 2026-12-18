# UI reference brief — itemize.lol as a design reference for our gold-efficiency tool

Status: research only. Captured 2026-12-04 against the live site (patch shown on site: 26.23).
Audience: the frontend engineer building our tool. You should not need to visit the reference site.

## 0. Ground rules (read first)

- This brief is for **design inspiration only**: layout, information architecture, interaction patterns, visual tone.
- **Do not download, copy or reuse** the reference site's source code (HTML/CSS/JS), logo, wordmark, brand name, font files, sprite sheets, splash crops, icon set, illustration (the "receipt" and "target dummy" drawings) or microcopy. Nothing from their servers ships in our product. The recon scripts only took screenshots and read computed styles; no assets or source files were saved.
- Our build is an **original implementation**. All game art (item, champion, ability, stat icons) comes from **Riot's Data Dragon**, with the usual "not endorsed by Riot Games" legal line.
- The measured hex values and font names in section 5 describe *their* look so we can match the tone. Section 10 proposes our own token set in the same family. Do not ship their exact palette plus their yellow/pink A/B identity plus their wordmark treatment: that combination is their brand.
- The two typefaces they use (Archivo, IBM Plex Mono) are open-source (SIL OFL). If we use them, fetch them from the upstream distribution (Google Fonts / Fontsource), never from the reference site.

### How this was produced, and what could not be explored

- Scripts: `scripts/recon-ui/` (`run.sh <script>` runs one; `lib.js` holds helpers). Desktop = 1440×900 @2x. Mobile = Playwright's `iPhone 14` descriptor (390×664 viewport @3x).
- Screenshots: `docs/research/screens/` (index in section 11). Full-page mobile captures show the fixed tab bar and the sticky totals strip stamped in the middle of the image; that is a capture artefact, not the real layout.
- No bot protection, login wall or errors on itemize.lol. Everything visible was reachable.
- Not explored / caveats:
  - A **"Timeline" tab** appears in the pre-hydration HTML shell (see `desktop-c0-loading-early.png`, 5 tabs) but is hidden once the app loads (4 tabs). The pane exists in the DOM and is not reachable by click or key `5`. Its content is unknown.
  - **Drag-to-reorder** of item slots: tried mouse drag within a build and across builds; nothing moved. Treated as "not supported".
  - **Mobile item detail on first tap**: the footer says "Tap an item for its details, and again to pick it". In emulation the first tap only outlined the tile; no detail text appeared. Could be an emulation artefact or a bug. Second tap did pick the item.
  - Rename/delete of saved builds, the target champion's own item slots, and the ARAM/Arena shops were seen but not exercised in depth.
  - **Wiki on mobile**: the iPhone-emulated request to wiki.leagueoflegends.com stayed on an anti-bot interstitial ("Just a moment…") for 18 s. Desktop loaded fine. The 390 px capture of the wiki uses a desktop user agent and still shows the desktop sidebar, so treat it as indicative only.
  - Playwright was not resolvable via `require('playwright')` from the project directory. Nothing was installed; `run.sh` points `NODE_PATH` at an existing local copy (1.64.1, matching the preinstalled Chromium build).

---

## 1. What the reference site is

A single-page **damage simulator**: pick one champion, a level, and one or two six-item builds; it computes combo damage, DPS and time-to-kill against a configurable target and shows where the damage comes from. It is not a gold-efficiency tool. Gold appears only as a per-build cost total.

The whole product is one "workbench" screen with overlays. Its strengths are density, live feedback and explicit assumptions, which is exactly the tone we want.

## 2. Site map and information architecture

| Route | What it is |
|---|---|
| `/` | The workbench, "Tabs" layout (default). Starts pre-filled: Kai'Sa, level 13, build A "On-hit" (4 items) vs build B "AP burst" (4 items), target dummy. Never an empty first screen. |
| `/receipt` | Same workbench, alternative "Receipt" layout: everything on one screen, the damage table drawn as a paper receipt. Chosen from the gear menu. |
| `/<champion-slug>` e.g. `/garen`, `/aurelion-sol` | Workbench preloaded with that champion (173 of these in the sitemap). Page title and meta description change per champion (SEO landing pages). The default item builds do **not** change with the champion: `/garen` still opens with the Kai'Sa-flavoured on-hit items. |
| `/b/<7-char id>` e.g. `/b/HGJHRcj` | Shared build. Created by "Copy build link"; the address bar is replaced with this URL and the tab title becomes "Kai'Sa · Build comparison". Loading it restores champion, level, both builds and target. After any edit the URL silently reverts to `/`. |
| anything else | Bare text "404 Not Found" (no styled page). |

Navigation model:

- **No multi-page navigation.** The top-left nav has one static label ("Workbench") and one dropdown ("Saved builds"). Everything else is a mode switch or an overlay on the same page.
- **State is not in the URL** during editing. Persistence is (a) the short share link, minted on demand, and (b) "Saved builds" in localStorage (cap 50, named, timestamped).
- **Four tabs** below the totals: Build (1), Target (2), Breakdown (3), More stats (4). Tabs do not change the URL. Number keys switch tabs.
- **Global modes** in the top bar: One build | Compare A vs B; patch selector (26.24 preview / 26.23 live / 26.22).
- **Overlays**: champion picker (modal), item picker (docked panel), auto-build (docked panel), item settings (popover), combo editor and fight editor (popovers), saved builds / patch / contact / settings (dropdown menus), feedback (popover), welcome + tour (modal + spotlight coach marks).

Hierarchy in one line: *top bar (global) → hero band (inputs that change the question + headline answers) → tab strip (four views of the same computation) → pane*.

## 3. Screen-by-screen layout (desktop 1440×900)

The desktop app is a **fixed 100vh grid with no page scroll** (`body` overflow hidden). Rows at 1440×900: top bar 46 px (5%) · hero 200 px (22%) · tab strip 54 px (6%) · pane 565 px (63%) · legal footer 34 px (4%). Page gutter 22 px left/right. Long side columns scroll internally. Everything is sized in `rem` off a viewport-scaled root font (section 5), so the whole UI zooms with the window.

### 3.1 Top bar — all screens

Three-column grid (566 / 233 / 566 px): left = wordmark, "Workbench", "Saved builds ▾"; centre = segmented control "One build | Compare A vs B"; right = "Patch 26.23 ▾" (mono), "Copy build link" button, three 30 px square icon buttons (help "?", contact, settings gear). Background is the darkest surface with a 1 px bottom rule.

### 3.2 Hero band — all tabs (`desktop-01-landing.png`)

Slightly lighter band with a subtle vertical gradient. Two rows:

- Row 1 (34 px controls): left = segmented "Combo | Fight 6 s", then a strip of 26 px chips showing the combo sequence (sword icon › ability icon › …) with a tiny "AUTO ORDER" tag and a pencil button; right = label "CRITS" + segmented "Average | Never | Always", label "DAMAGE" + segmented "Raw output | Target dummy | Enemy champion".
- Row 2: left 72% = two **headline totals** (build tag + editable name, a 69 px/800 number, a 6 px progress bar in the build's colour, caption "53% of the target's 2,400 HP"), followed by an **at-a-glance stat strip**: seven stat icons as column heads and one mono row per build (health, mana, AD, AP, armor, MR, crit). Right 25% = two metric rows, "DPS" and "TIME TO KILL", each with A and B values.
- The winning number is cream and bold; the losing one is the dim sage colour. In the glance strip, the higher value of a differing pair takes the build's identity colour.

### 3.3 Tab strip

Four tabs, about 240 px wide each, left-aligned. Each tab has a bold title, a **live one-line summary** in dim text ("Kai'Sa, level 13, 4 and 4 items"; "Dummy, 2,400 HP, 80 armor, 50 MR"; "Damage by source, crits split out"; "All 18, 7 differ; where each is ahead") and a small boxed key hint (1–4). Active tab: 2 px cream underline plus a faint upward gradient.

### 3.4 Build tab (`desktop-10-tab-build.png`, `desktop-59-build-six-items.png`, `desktop-58-build-a-empty.png`)

- Top section, two columns (449 px card | 901 px, gap 45 px):
  - **Champion card** 449×195: splash art background, small-caps label "CHAMPION", name at 33 px/800, title line, and a "Change [C]" button bottom-right. The whole card is the button.
  - Right column: **Level ruler** (label "LEVEL 13" then 18 numbered ticks on a baseline; passed levels cream, future levels dim, current level is a cream pill; R1/R2/R3 markers under 6/11/16). Below: **Ability ranks** (P Q W E R at 52 px icons with a key badge, rank number, and a row of 5 pips each; a link toggle that shares or splits ranks between A and B; "MAX ORDER" native select; "13 of 13 points spent").
- 1 px rule, then **Items** section: label "ITEMS" + a "Summoner's Rift items" chip (shop source). Two equal columns (698 px each) with a vertical divider:
  - Each build: 20 px colour tag (A yellow / B pink), inline-editable name, "10,000 gold" in mono, small actions on the right ("✦ Auto-build" with a tilted "beta" sticker, "Clear"; for B also "Copy A", "Remove").
  - Six **slots**, 72 px squares, 9 px gap. Filled = item icon with a 1 px border; empty = dashed border with a "+". A 3 px underline in the build colour marks items that **differ** between A and B. Items with configurable effects carry a 20 px round sliders badge at the bottom-right.
- The lower 40% of the pane is empty at 1440×900.

One-build mode (`desktop-70-one-build-mode.png`): tags disappear from the hero, the total and stat strip get more room, and build B's column becomes a dashed "Add a second build to compare — Same champion and level" call-to-action.

### 3.5 Target tab (`desktop-11-tab-target.png`, `desktop-38-target-tab-enemy-champion.png`, `desktop-36-target-tab-raw-output.png`)

Two columns (494 px | 848 px, gap 52 px):

- Left, the **target editor**: icon tile + "Target dummy" heading + preset chips (Squishy / Bruiser / Tank). Then three rows (Health, Armor, Magic resist): stat icon, label, a large mono number that is an editable field (dashed underline), a range slider, and a consequence line under it ("1,000 base + 1,400 bonus" left; "effective 4,320 physical · 3,600 magic" or "blocks 44% physical" right). In "Enemy champion" mode the header becomes portrait + name + level stepper + "Change", with six small item slots for the enemy.
- Right, **"Against your builds"**: a small comparison table with A/B column heads; two emphasised rows (Effective HP, Time to kill at 24 px mono), then lighter rows (Armor blocks %, Magic resist blocks % with a "27 pen" annotation, Lost). Under it "Where the damage goes": one horizontal stacked bar per build — solid orange physical, solid blue magic, then **diagonally hatched** segments for the blocked part, a vertical marker at the target's HP, and "1,126 left" on the right. Legend sits in the section header row.
- "Raw output" mode empties this tab into a dashed "No target" card with one-click preset cards (Target dummy, Squishy, Bruiser, Tank, last enemy champion), each showing its three numbers.

### 3.6 Breakdown tab (`desktop-12-tab-breakdown.png`, `desktop-12b-tab-breakdown-six-items.png`)

Two columns (938 px | 404 px, gap 52 px):

- Left, a **ledger table**. Columns: QTY (39) · SOURCE (210) · TYPE (72) · bar area (333) · A (69) · B (69) · GAP (66). Rows are 37 px with hairline rules. A row = editable quantity ("3×", dotted underline), a boxed key badge (AA/Q/W/E/R/P/+), name, damage type in its colour ("physical" orange, "magic" blue, "mixed" cream), **paired horizontal bars** (yellow over pink, 6 px each), the two numbers (winner bold cream, loser dim), and a signed gap in the winner's colour ("+125" yellow, "+63" pink). A sub-row under auto attacks splits one hit into "no crit / crit 200% / avg at 0%". Abilities with no damage are dimmed with "no damage" and dashes. A "Total" row closes the table.
- Right, a stack of small **explanatory cards** separated by rules: champion options (checkbox), "CRITS" (chance and multiplier per build plus a one-sentence rule), "TO THE KILL" (plain-language sequence: "Kills in 3.7 s: 7 autos, Q, W"), "DAMAGE MIX" (two-colour mini bar + "56% physical, 44% magic"), "BLOCKED BY THE TARGET", then (scrolling) "WHERE EACH BUILD WINS" one-liners and **"WHAT THESE NUMBERS ASSUME"**, a bullet list of every modelling assumption in play for the current items.
- In one-build mode the A/B/GAP columns become DAMAGE and SHARE (%).

### 3.7 More stats tab (`desktop-13-tab-morestats.png`, `desktop-73-one-build-morestats.png`)

Three equal columns (430 px, gap 52 px): "OFFENSE", "PENETRATION AND TEMPO", "HEALTH AND SUSTAIN", six stats each, 28 px rows: stat icon, name, A, B, GAP. Rows where both builds match are dimmed and say "same". Below: "WHERE EACH BUILD IS AHEAD", two lists of signed deltas with icons, and a sentence listing everything that is identical. In one-build mode the third column of each row becomes a **provenance note** ("87 base + 75", "0.644 base, +165%", "13% shorter cooldowns", "base at level 13").

### 3.8 Champion picker (`desktop-20-champion-picker-open.png`, `-21` search, `-22` filter, `-23` empty, `-25` keyboard focus)

Centred modal 929×569 (64% of width) over a 74%-opaque dark veil; the page behind stays visible. Header row: "Choose a champion" (17 px/800), a wide search input (autofocused, placeholder "Type a name"), an "Esc" key-cap button. Chip row: All / Fighter / Tank / Mage / Assassin / Marksman / Support (single-select, the active chip is filled cream). Scrollable grid, 12 columns of 68 px square portraits with the name underneath (11 px, dim), gaps 7 px × 10 px. Hover = 2 px cream outline and name turns cream. No-match state is the single line "No champion matches".

### 3.9 Item picker / shop (`desktop-40-item-picker-open.png`, `-41` hover, `-42` all, `-43` chip, `-44` nickname, `-45` stat, `-46` empty, `-47` ARAM, `-48` after add)

Not a modal. A **docked panel** (full content width 1395 px × 277 px) drops in directly under the hero, covering the tab strip and the top of the pane, so the totals above and the item slots below stay visible while shopping. The slot being filled gets a 2 px cream outline.

- Left column (389 px, 28%): header "A · Slot 5" + "Esc"; search input (placeholder "Name, nickname or stat"); a hint line of example queries ("Try LDR · bork · lethality · anti heal · ap pen") that turns into "Reading as [bork = Blade of The Ruined King]" once you type; ten stat filter chips (Attack damage, Ability power, Attack speed, Crit, On-hit, Penetration, Haste, Defense, Anti-heal, Boots); a "SHOP" row (Summoner's Rift locked on, "+ ARAM", "+ Arena").
- Right (1004 px): class tabs "All · Fighter · Marksman • · Assassin · Mage · Tank · Support" (the dot marks the current champion's class, which is preselected; with a query, each tab shows a result count and empty ones dim). Below, an icon grid of 43 px tiles (6 px gap) under small-caps group heads "FINISHED ITEMS" and "COMPONENTS" (plus an "ARAM" group when enabled). The grid scrolls inside the panel.
- Footer strip (31 px): idle "Hover an item for details. Enter picks the first result."; on hover, "**Infinity Edge** 3,500 g · In 7% of Kai'Sa builds. Massively enhances critical strikes". Hover also raises a 225 px tooltip card next to the tile.
- A query with exactly one match collapses the grid to a single wide result row (icon, name, "Nickname "bork" · 3,200 gold", an "Enter" key cap).

### 3.10 Item tooltip and item settings (`desktop-50-slot-hover-tooltip.png`, `-52`, `-52b`, `-53`, `-54`)

- **Tooltip** (hover a slot or shop tile): 225–240 px card; 31 px icon, bold name, "3,000 gold" in mono, then a two-column list of stat icon + label left and "+45" right-aligned in mono. Stats only. Passive text is not shown here.
- **Item settings popover** (click the round badge on a slot): 314 px card anchored above the slot. Tooltip content, then per-effect blocks: effect name ("Bring It Down"), damage type in colour, the dealt number plus dim "140 raw", a thin solid/hatched bar (dealt vs mitigated), and stepper rows ("Procs − 1 +", "Attacks toward Bring It Down − 0 + / 2", "Seething Strike stacks − 0 + / 4"). A "› Details" disclosure adds plain-language notes: "Each time it fires, after armor and magic resist. Once in the combo, 105 in all. Procs counted from the combo." and the modelling assumption for that effect. Items with effects but nothing to configure get the same card labelled "Effects" (badge shows on hover only).

### 3.11 Combo and fight editors (`desktop-30-combo-editor-open.png`, `-33`, `-34`, `-31`, `-32`)

Popover under the combo chips (742×276; the fight editor is 412×450). Top: segmented "Auto order | My order", "Presets ▾" (Abilities first, Autos first, Autos only, Abilities only, Clear), "Reset", "Esc". Body: one **step card** per action (number, drag grip, ×, icon, name, A and B damage for that step, tiny remaining-HP bars), chevrons between cards, a running "COMBO" total on the right, and a palette row "+ AA · + Q · + W · E · R" (non-damaging abilities disabled). "Fight" mode swaps this for a narrower popover: "LENGTH" slider 2–20 s with 3/6/10/20 chips; "USED" checklist (auto attacks and each ability, with a cooldown per build and ↑/↓ priority buttons; non-damaging abilities greyed out); "RULES" checkboxes (Ready at the start, Weave autos, Open with the combo); Reset and Esc.

### 3.12 Auto-build (`desktop-92-auto-build-open.png`)

Docked panel like the shop (1395×292), three columns: controls (19%) — "BEST AT" Burst | DPS | Tankiness, "WITHIN" Items | Gold with a stepper, "FROM" champion's builds | Any item; middle (13%) — "KEEP FROM A" (click to pin current items) and "NEVER USE"; results (67%) — "Best builds" ranked 1–3 as rows: rank, three item icons, score in mono with "damage · +89%", cost "9,800 g", and two buttons "Put in A" (yellow) / "Put in B" (pink). Footer: "22 in Kai'Sa builds → 21 tried → 1,316 builds scored" and an "Exact · <0.1 s" chip.

### 3.13 Menus (`desktop-60` … `desktop-66`)

- Settings (gear): one group, "LAYOUT" with two radio items (Tabs / Receipt), each a bold title plus a one-line description. **No theme, units or language settings.**
- Patch: three entries with "PREVIEW Dec 9" and "LIVE" badges.
- Saved builds (`desktop-62` empty, `desktop-63` one saved): 479 px dropdown; name input prefilled with a generated name + "Save"; a status line; a list of rows with champion face, name, an "ON SCREEN" badge, "Level 13 · just now", and two mini rows of item icons for A and B; counter "1 of 50". Empty state: "Nothing saved yet. Save this setup and it waits here, a click away."
- Copy build link: button text flips to "Link copied" and gets a cream border (`desktop-65`).
- Feedback: a cream pill button fixed bottom-right opens a small form that composes an email and can attach the build link.

### 3.14 Welcome and tour (`desktop-80-tour-step1.png`, `desktop-81-tour-step-spotlight.png`)

First visit shows only a small coach chip under the "?" button ("New here? Take the tour ×"). The welcome modal (about 806×575, centred over the veil) has a headline with one phrase on a yellow highlighter block, a three-step strip (Pick a champion › Fill a build › Read the damage), a yellow primary button "Show me around [Enter]" and a text button "I'll explore on my own [Esc]". The tour dims the page, outlines the target region in yellow, and shows a card with "1 / 5", a segmented progress bar, title, 2–3 sentences and "Next [→]" (plus "Back" from step 2). The five steps are: Your champion · Two builds, A and B · Who you're hitting · Who hits harder · Every number, explained (ends with "Start building"). Each step names the relevant shortcut or control in its text.

### 3.15 Receipt layout (`desktop-a0-receipt-layout.png`)

Three columns plus a bottom ledger: left 38% = champion name in huge condensed caps over a faded splash, level ruler, ability ranks, both builds as rows; centre 31% = a cream **paper receipt** with torn edge, mono type, a rubber-stamp "AFTER MITIGATION / VS DUMMY", the same QTY/SOURCE/A/B table with highlighter marks on the winning number, total, DPS, time to kill, a barcode and "6 assumptions, hover to read"; right 25% = damage mode, a line drawing of a training dummy with the two totals floating beside it, HP bars with tick marks, target stats, target items. Bottom: a 99 px "STATS" ledger of 12 cells with A and B values and deltas. It is charming and on-theme for them; it is a novelty layout, not something we need.

### 3.16 Loading (`desktop-c0-loading-early.png`, `desktop-c1-loading-mid.png`)

The page ships a static HTML shell of the full layout. Before data and web fonts arrive you see the real chrome with en-dash placeholders for numbers, empty bordered squares for ability icons, no item slots, and a fallback sans font. No spinner and no skeleton shimmer. There is a visible font swap.

## 4. Component inventory and behaviour

| Component | Behaviour observed |
|---|---|
| **Segmented control** | Cream filled thumb on a dark well, 2 px inner padding, 3–4 px radii. `role=radiogroup`. Used for every 2–3 way choice (build count, combo/fight, crits, damage mode, auto order, auto-build goals). |
| **Chip (toggle)** | 23 px tall outline pill-ish rectangle; pressed = filled cream with dark text (`aria-pressed`). Role chips in the champion picker are single-select; stat chips in the shop are **multi-select and AND together** (Anti-heal + Ability power → Morellonomicon, Oblivion Orb). |
| **Champion picker** | Opens by clicking the champion card or pressing `C`. Search is focused on open and filters as you type (substring: "gar" → Garen, Rengar, Veigar). Click a portrait to select and close. `Esc` or the Esc button closes. Tab order reaches chips then tiles; focus ring is 2 px yellow, offset 2 px. No recents, no favourites, no keyboard arrow navigation in the grid. |
| **Item slot** | Click an empty slot → shop opens for that slot. Click a filled slot → shop opens to **replace** it. Hover a filled slot → tooltip + a 18 px "×" at the top-right corner removes it. Round badge bottom-right → settings popover. Removing leaves a **gap** (slots do not compact). **No drag-and-drop, no reorder, no Delete/Backspace key, no undo** (Ctrl+Z does nothing). `role=button`, `tabindex=0`, descriptive `aria-label` ("Build A, slot 1, Kraken Slayer"). |
| **Item picker** | Typing filters by name, **nickname** ("bork", "LDR") or **stat keyword** ("lethality", "anti heal", "ap pen"), and echoes how it interpreted the query ("Reading as …"). `Enter` picks the first result. After a pick the panel **stays open and advances to the next empty slot**, with the query text selected for overtyping; it closes itself when the sixth slot is filled. Duplicates of unique items are allowed without warning. Grouping: Finished items / Components, pre-filtered to the champion's class. |
| **Tooltip** | Hover only, appears next to the source, stats only, no delay worth noticing. Ability icons have a richer tooltip: name, rank pips, damage types, a tiny A/B table (dealt, mitigated bar, raw), cooldown per build and "combo ×1" (`desktop-93-ability-tooltip.png`). |
| **Item settings popover** | Steppers (− value +, with "/ max") for stacks and proc counts, an auto-counted value shown dim until overridden, a "Details" disclosure for the assumptions. `role=dialog`, closes on `Esc`. |
| **Level ruler** | 18 buttons on a baseline, not a slider. Click a number to set the level; ability ranks re-derive from the chosen max order. Clear at a glance, but no keyboard arrows and no drag. |
| **Ability rank pips** | Click a pip to set a rank by hand; the max-order select flips to "Set by hand" and the points counter updates. |
| **Number field + slider pair** | Target stats: a big mono number (typeable, dashed underline) bound to a range slider (HP 500–8000 step 50; armor 0–400 step 5). The line below restates the consequence in words. |
| **Stepper** | 22 px square − / + buttons around a mono value. Used for small integers (procs, stacks, enemy level, item count). |
| **Stat sheet** | Grouped three-column list with icons; unchanged rows dim, differing rows bold on the winner with a signed gap. |
| **Charts** | Only bars, all hand-built from divs: progress bar under the headline number; paired A/B bars per breakdown row; stacked dealt/blocked bar with hatching and an HP marker; two-colour damage-mix bar. No axes, no chart library, no line charts. Bar widths animate over 0.2 s. |
| **Tabs** | Click or keys `1`–`4`. Each tab carries a live summary of its content. |
| **Menus / dropdowns** | Anchored under their button, 1 px sage border, 4 px radius, deep shadow. Close on `Esc` and outside click. |
| **Key hints** | Tiny mono key caps inside the UI ("C", "1"–"4", "Esc", "Enter", "→") teach the shortcuts in place. |
| **Coach marks** | Dismissible hint chip, welcome modal, 5-step spotlight tour reachable again from "?". |

Keyboard map: `1`–`4` tabs · `C` champion picker · `?` help · `Esc` closes the top overlay · `Enter` picks the first shop result / advances the tour · arrow keys in the tour.

Accessibility notes: roles are used properly (radiogroup, tablist/tab/tabpanel, dialog, menu, checkbox, tooltip, status), icon-only buttons have labels, and there is a consistent visible focus ring. Measured contrast on the page background: primary text 13.0:1, dim sage 8.1:1, faint sage 4.8:1. The faint colour is used at 10–11 px, which is small for that ratio.

## 5. Visual language (measured from computed styles at 1440×900)

### 5.1 Colour

| Role | Hex | Where |
|---|---|---|
| Page background | `#0c2524` | body, `theme-color` |
| Well / deepest surface | `#081c1b` | top bar, cards, slots, popovers, menus, inputs |
| Band | `#123534` → `#0e2c2b` (vertical gradient) | hero band |
| Chip surface | `#0f2c2a` | combo chips |
| Rule / border | `#25504d` | hairlines, default borders (also at 60% alpha for row rules) |
| Strong border | `#6f948d` | popover, modal and tooltip outlines; dashed empty slots; pip outlines |
| Text | `#ece7d8` (warm cream) | primary text; also the fill of selected controls |
| Text dim | `#a3beb7` (sage) | labels, secondary values, losing numbers |
| Text faint | `#6f948d` | notes, group heads, future levels |
| Ink | `#141714` | text on cream, yellow or pink fills |
| Build A identity | `#eef035` (highlighter yellow) | tag, bars, gaps, underline, primary button, focus ring |
| Build B identity | `#ff7fb2` (pink) | tag, bars, gaps, underline |
| Physical damage | `#f29a4a` | type label, bar segment |
| Magic damage | `#6fb6f2` | type label, bar segment |
| True damage | `#ece7d8` | same as text |
| Warn | `#ffb05c` | defined; not seen in the states captured |
| Veil | `rgba(4,16,15,0.74)` | behind the champion modal and tour |
| Track | cream at 6–12% alpha | bar tracks, search field fill |

Observations:

- A monochrome dark-teal ground, one warm neutral for text, two saturated identity colours, two semantic damage colours. Nothing else. Item and champion art supply all other colour.
- **There is no red/green gain/loss colouring.** "Better" is shown by weight and brightness (winner bold cream, loser dim sage) and the signed gap takes the *winner's identity colour*. Equal values say "same" and dim the whole row.
- Mitigated or "not real" quantities are drawn as **45° hatching** of the same hue at 45% alpha. This solid-vs-hatched idiom is the most reusable chart idea on the site.
- **Dark only.** `color-scheme: dark`; with `prefers-color-scheme: light` emulated the page is identical (`desktop-b2-prefers-light.png`). No theme toggle.

### 5.2 Type

- UI: **Archivo** (variable, weights 400–900 in use), fallback `system-ui, "Segoe UI", sans-serif`.
- Numbers, key caps, patch, gold, selects: **IBM Plex Mono** (400/500/600/700). All figures use `tabular-nums`.
- The root font is **fluid**: `html` font-size ≈ 1.04 vw, clamped to 11.5 px–21 px (measured: 1024 → 11.5, 1280 → 13.31, 1440 → 14.98, 1920 → 19.97, 2560 → 21). Body is 0.9 rem. Mobile uses a fixed 16 px root. Everything below is in rem of that root; px values are at 1440.

| Use | rem | px @1440 | Weight / notes |
|---|---|---|---|
| Headline total | 4.6 | 68.9 | Archivo 800, letter-spacing −0.02em, line-height 0.86 |
| Champion name | 2.2 | 32.9 | 800, −0.015em |
| Big editable number / pane heading | 1.45 | 21.7 | Plex Mono 600 / Archivo 800 |
| Emphasised table value | 1.6 | 24.0 | Plex Mono 600–700 |
| Metric value (DPS) | 1.3 | 19.5 | Plex Mono 500–600 |
| Wordmark | 1.2 | 18.0 | 900 |
| Modal title | 1.15 | 17.2 | 800 |
| Glance / table value | 1.05 | 15.7 | Plex Mono 500 (700 when leading) |
| Tab title, build name | 1.0–1.02 | 15.0–15.3 | 700 |
| Row value | 0.95 | 14.2 | 400 / 700 |
| Body | 0.9 | 13.5 | 400; row names 600 |
| Buttons, segmented, captions | 0.8–0.82 | 12.0–12.3 | 600 |
| Tab summary, chips, small actions | 0.72–0.78 | 10.8–11.7 | 400–600 |
| Section label | 0.72 | 10.8 | 600, UPPERCASE, letter-spacing 0.07em, sage |
| Key cap, tiny tag | 0.6–0.68 | 9.0–10.2 | Plex Mono |

Hierarchy comes from three moves: one enormous number, small-caps sage section labels, and mono for anything numeric.

### 5.3 Spacing, radii, borders, shadows, icons

- Spacing rhythm (rem → px @1440): 0.3 (4.5) · 0.4 (6) · 0.5 (7.5) · 0.6 (9) · 0.8 (12) · 0.9 (13.5) · 1 (15) · 1.1 (16.5) · 1.5 (22.5, page gutter) · 2.5–3.5 (37–52, column gaps). Roughly a 1.5 px-granular scale centred on 6/9/12/15/22.
- Row heights: 28 px (stat rows), 35–37 px (table rows), 46 px (emphasised rows). Controls: 23–24 px (chips, small actions), 28–34 px (buttons, segmented, inputs).
- **Radii are small and square-ish**: 2 px (tags, key caps, chips of icons), 3 px (buttons, chips, slots, inputs), 4 px (cards, segmented wells, popovers), 5 px (modal). Only the feedback pill (99 px) and the round config badge are fully rounded.
- Borders do the work that shadows do elsewhere: 1 px `#25504d` everywhere; dashed `#6f948d` for empty/placeholder; 2 px outlines for hover/selection.
- Shadows only on floating layers: tooltip/popover `0 12px 24px rgba(0,0,0,.55)`, panels/menus `0 15px 30px rgba(0,0,0,.5)`, modal `0 30px 60px rgba(0,0,0,.6)`, feedback pill `0 7px 21px rgba(0,0,0,.5)`. No shadows on in-flow cards.
- Icon sizes: stat icons 15 px; combo chips 26 px; tooltip item icon 31 px; shop tiles 43 px; ability icons 52 px; champion tiles 68 px; build slots 72 px; saved-build minis about 18 px. Build tags 16 px (xs) and 20 px (sm) squares with a single bold letter.
- Interaction states: hover = border or outline turns cream (no fill change); keyboard focus = 2 px `#eef035` outline, 2 px offset; selected slot = 2 px cream outline, 2 px offset; disabled = lower opacity and dashed border.
- Motion is minimal: bar widths 0.2 s ease; image fade-in 0.18 s; hint chip 0.3 s; chevron rotate 0.15 s. Numbers snap; they do not count up.

### 5.4 Density

High. At 1440×900 the default screen shows about 60 numbers without scrolling. It stays readable because of consistent alignment (right-aligned tabular numbers), hairline rules instead of boxes, dimming of anything unchanged, and generous column gaps (52 px) between dense blocks.

## 6. Responsive behaviour

Desktop/tablet widths:

- The layout does not reflow between about 1100 and 2560 px; it **scales** via the fluid root font (slot 55 px at 1024, 72 px at 1440, 96 px at 1920). See `desktop-b0-wide-1920.png`.
- At 1024×768 the root font hits its 11.5 px floor and the page **overflows horizontally** (document 1098 px wide in a 1024 px viewport; the right edge of the hero and build B's actions are clipped, `desktop-b1-narrow-1024.png`). There is no tablet layout.

Mobile (`mobile-*.png`, iPhone 14 emulation, 390 px):

- Root font fixed at 16 px; the page becomes a normal **vertically scrolling single column** with 12 px gutters.
- **Top bar wraps to two rows** (87 px): wordmark + Copy build link + ? + gear; then Workbench, Saved builds, Patch. The **One build / Compare toggle is hidden** on mobile; comparing is controlled only by build B's "Remove" button and an add-B card.
- The two headline totals become a **sticky strip** pinned to the top while scrolling (two 195 px halves; number about 2.6 rem). The glance stat strip, DPS/TTK and the mode controls move *below* the builds.
- The four tabs become a **fixed bottom tab bar** (56 px, four equal buttons, titles only; summaries and key hints dropped). Tapping a tab scrolls to that pane.
- Order on the Build tab: totals → champion card → level ruler → items A → items B → DPS/TTK → Combo/Fight → combo strip → Crits → Damage → glance strip → ability ranks (pips become long horizontal bars, one row per ability) → footer with Contact and Feedback.
- Slots: still six in one row (about 55 px each).
- Tables keep their columns but tighten: the breakdown row stacks type + bars under the name; stat rows wrap long labels to two lines (`mobile-13-tab-morestats.png`).
- **Overlays become bottom sheets** with a rounded top edge and a dimmed page: item picker (64% of viewport height), item settings, auto-build, combo editor, saved builds. Key-cap "Esc" buttons become "Close". The champion picker becomes a near-full-screen sheet with a 5-column grid and horizontally scrolling role chips.
- Shop chips collapse to one horizontally scrolling row; class tabs scroll horizontally; shop tiles grow to 55 px; picking is **two taps** (peek, then pick).
- Tap targets are generally 40–46 px high. The round item-config badge and the "×" stay small (about 20 px).

## 7. Feature inventory

Inputs the user can configure:

1. Champion (173), level 1–18, ability ranks (auto from a max order, or by hand), shared or separate ranks for A and B.
2. One or two builds of six item slots; build names; item source (Summoner's Rift, + ARAM, + Arena).
3. Per-item settings: stacks at start, proc counts, attacks toward a threshold.
4. What is being measured: a combo (auto-ordered, preset, or hand-built sequence with per-step counts) or a timed fight (2–20 s, which abilities are used, priority, three rules).
5. Crit handling: average / never / always.
6. Target: none (raw), dummy (HP, armor, MR; presets Squishy/Bruiser/Tank), or an enemy champion at a level with its own six items.
7. Champion-specific toggles (e.g. "Supercharge attack speed active").
8. Auto-build: goal (burst/DPS/tankiness), budget (N items or gold), item pool, pinned and banned items.
9. Patch; layout (Tabs/Receipt).
10. Save/load named setups (local, 50 max); copy a share link; send feedback with the build attached.

Outputs:

- Combo or fight damage per build, as a number and as % of target HP ("Kills the target" when lethal).
- DPS and time to kill per build, with the kill sequence in words.
- Seven headline stats per build; the full 18-stat sheet with gaps and provenance.
- Damage by source (autos, each ability, passive, item effects) with type, share and A-vs-B gap; per-hit crit split.
- Mitigation: effective HP against each build, % blocked by armor and MR, penetration applied, damage lost, dealt-vs-blocked bar, HP left.
- Damage mix (physical/magic %), "where each build wins" sentences, and the list of modelling assumptions.
- Gold cost per build (sum only).
- Auto-build: top three builds with score, % improvement over the current build and cost.

Overlap with what we are building:

| Reference feature | Our tool | Notes |
|---|---|---|
| Champion picker (search + role chips + portrait grid) | **Yes, same pattern** | Add recents. |
| Level control | **Yes** | Ruler pattern works; add keyboard arrows. |
| Six item slots, click-to-fill, shop stays open and advances | **Yes** | Add reorder, undo, and compaction. |
| Item shop with name/nickname/stat search and stat chips | **Yes** | Ours should also show efficiency in the shop. |
| Item tooltip with stats | **Yes** | Ours adds gold value per stat and the passive value. |
| Per-item settings popover with steppers + "Details" assumptions | **Yes, central** | Becomes our passive-valuation controls (sliders). |
| Target presets (Squishy/Bruiser/Tank) | **Yes, as scenario presets** | Feeds passive valuation and champion adjustment. |
| Hero band with one huge number + supporting metrics | **Yes** | Ours: gold value vs gold spent, efficiency %. |
| Breakdown ledger with bars and gap column | **Yes** | Ours: per-item and per-stat gold breakdowns. |
| Stat sheet grouped in three columns | **Yes** | Ours adds value per stat and over/under-valuation. |
| "What these numbers assume" list | **Yes** | Also the seed of our methodology page. |
| Auto-build ranked results | **Partly** | Ours is "best next item" (one slot), same row design. |
| Share link, saved builds | **Yes** | Prefer state in the URL over server-minted IDs. |
| Patch selector | Maybe | Only if we keep historical data. |
| A-vs-B comparison of two builds | Optional later | Not in the stated scope; our identity colours are free for other use. |
| Combo/fight sequencing, crit modes, ability ranks, max order, enemy champion with items, DPS/TTK, mitigation maths | **No** | Damage simulation is their product, not ours. |
| Receipt layout, tour illustration | **No** | Their brand flourish. |
| **Gold efficiency table of all items** | **Ours only** | Reference has nothing like it. |
| **Passive valued in gold, with adjustable assumptions** | **Ours only** | |
| **Champion-adjusted stat weights / efficiency** | **Ours only** | |
| **Methodology page** | **Ours only** | Reference has no long-form explanation, only inline notes. |

## 8. What is good, and what is weak

Worth emulating:

1. **Never empty.** First paint is a complete, sensible example. Users learn by changing things.
2. **Answer first.** One oversized number per build, pinned above everything, updated on every input. The details are tabs under it.
3. **Tabs that summarise themselves.** The dim subtitle tells you what is inside and what it is currently set to, so you rarely need to open a tab to check state.
4. **The shop stays docked, not modal.** Totals above and slots below remain visible, numbers update as you add, and the panel auto-advances to the next slot. Filling six items is six "type, Enter" strokes.
5. **Forgiving search with visible interpretation** ("Reading as bork = Blade of The Ruined King"), example queries as clickable hints, per-class result counts.
6. **Assumptions are first-class.** Every modelled item effect has a "Details" note and the Breakdown tab lists all assumptions in play. This builds trust and is the direct ancestor of our passive-valuation view.
7. **Solid vs hatched bars** to separate what counts from what is discounted. Reads instantly, no legend needed after the first time.
8. **Restraint.** Two fonts, one neutral, two accents, hairlines instead of boxes, tiny radii. Art provides the colour. Unchanged rows are dimmed so differences pop.
9. **Mono tabular numbers, right-aligned**, with small dim units ("g", "s", "raw").
10. **Shortcuts taught in place** with key caps; consistent `Esc`; a visible focus ring.
11. **Consequence lines under inputs** ("blocks 44% physical") so every slider explains itself.
12. **Mobile**: sticky answer strip, bottom tab bar, bottom sheets.

Weak or confusing (we should do better):

1. **Results are hidden while you build.** On the Build tab the lower 40% of the screen is empty, while Breakdown and More stats live on other tabs. You edit on one tab and read on another.
2. **No reorder, no undo, gaps on remove.** Slots cannot be dragged or compacted; a mis-click on "Clear" loses a build with no undo.
3. **State is not in the URL.** Reload-safe only via Saved builds; the share link needs a server round-trip and is dropped from the address bar after the next edit, which makes "is this link current?" unclear.
4. **Champion URLs do not adapt the default build.** `/garen` opens with marksman on-hit items.
5. **Duplicate unique items** can be added with no warning.
6. **Small, low-contrast secondary text** (10–11 px faint sage) and tiny hit targets for × and the config badge, especially on touch.
7. **Identity colours double as "who is ahead" colours.** With no neutral better/worse cue, a yellow "+75" means "A leads", which takes a moment to learn. For a single-build tool this scheme does not transfer; we need an explicit over/under encoding.
8. **No tablet layout**; horizontal clipping at 1024 px. Fluid root font means text gets genuinely small on small laptops and cannot be relied on alone.
9. **Mobile hides the One build/Compare switch** and pushes the mode controls far down the page; item details on touch are unreliable.
10. **Discoverability of item settings.** The round badge is the only door to stacks/procs, and for "Effects"-only items it appears only on hover.
11. **Dark only**, no density or theme options, bare 404, visible font swap on load.
12. **Passive text is nowhere.** Tooltips list stats only, so you must already know what an item's passive does.
13. Level ruler has no keyboard arrows; champion grid has no arrow-key navigation or recents.

## 9. Baseline to beat: the wiki "Gold efficiency" page

Screens: `wiki-01-gold-efficiency-top-desktop.png`, `wiki-02-gold-efficiency-table-desktop.png`, `wiki-03-gold-efficiency-table-midscroll-desktop.png`, `wiki-06-amount-hover-desktop.png`, `wiki-07-sorted-by-efficiency-desktop.png`, `wiki-05-gold-efficiency-table-390px-desktop-ua.png` (indicative only), `wiki-04-mobile-blocked-by-bot-check.png`.

How it presents the data:

- A long article (about 11,100 px tall at 1440 wide): definition and formula, two small reference tables (stat → base item → cost → amount → gold per stat point), a tabbed set of per-stat mini tables, then **one table of all items**.
- The main table has **222 item rows and four columns: Item (icon + linked name), Cost (gold number + coin icon), Amount (the efficiency %, e.g. "97.48%"), Availability (a comma list of game modes)**. It is about 7,450 px tall with 33 px rows, 16 px serif-ish game font, gold links on near-black navy, 1 px grey cell borders, centred text.
- Sortable by clicking a header (a tiny double-arrow glyph). Default order is alphabetical.
- Hovering the efficiency number shows a native browser tooltip with the gold delta only ("-66.67g"). The dotted underline is the only hint that it exists.

Where it falls short (our targets):

1. **No filtering or search.** Finding "all lethality items" or "boots" means scrolling 7,000 px.
2. **Header is not sticky.** After one screen you lose the column names and the sort controls.
3. **The key number is undifferentiated.** 54% and 264% look the same: no colour, no bar, no marker at 100%. The page says under-100% items usually have unvalued passives, but the table cannot show which.
4. **Passives are ignored** (the central limitation; by their own text, "items with less than 100% … have passive or active effects that are not taken into account").
5. **No stat breakdown per item.** You cannot see which stats make up the value without leaving for the item's article.
6. **Mode noise.** The widest column is "Availability", repeated text that pushes the useful columns apart. Arena/ARAM-only items are mixed in with no way to hide them. Sorting by efficiency puts six identical 264.58% support quest items first.
7. **No tiers or grouping** (starter / component / legendary / boots), so a 400 g Doran's item sits next to a 3,400 g legendary.
8. **No champion context**, no build context.
9. **Numbers are centre-aligned and not tabular**, with a typographic trick (smaller decimals) that hurts scanning.
10. **Mobile**: could not be verified (bot check). At 390 px with a desktop UA the table is squeezed beside the sidebar into a 174 px column with one item per 160 px of height.

What it does well and we should keep: item icon next to every name, cost in a gold colour, one-click sort, and an upfront plain-language definition with the formula and the reference stat prices.

---

## 10. Proposal for our tool

Working title in wireframes: **[OurName]** (needs its own name and wordmark; do not echo the reference's highlighter-block wordmark).

### 10.1 Principles carried over, and deliberate differences

Keep: dark teal-leaning ground with warm text; two fonts (grotesque + mono, tabular figures); hairlines and 2–4 px radii; one oversized answer number; self-summarising tabs; docked shop that stays open; forgiving search; solid-vs-hatched bars; assumptions visible everywhere; key-cap hints; bottom sheets and a sticky answer strip on mobile; never-empty default state.

Change:

- **Results beside inputs**, not behind tabs. The build tester is two columns: setup left, results right.
- **State lives in the URL** (query string), so every view is shareable and reload-safe with no backend. "Copy link" just copies the address.
- **Real pages** for the table, the tester, item detail and methodology, with a normal scrolling document (sticky regions instead of a locked 100vh grid).
- **Explicit value encoding** for a single-build tool (section 10.2), not A/B identity colours.
- Proper breakpoints (≥1200, 768–1199, <768) on top of a *mildly* fluid root font (clamp 14–17 px), minimum 12 px text, 40 px touch targets.
- Drag to reorder, undo toast, slot compaction, duplicate-unique warning.
- Passive text and passive value shown in every item tooltip.

### 10.2 Suggested tokens (ours, in the same family)

| Token | Value | Use |
|---|---|---|
| `--bg` | `#0b2226` | page |
| `--well` | `#071a1d` | cards, inputs, popovers, top bar |
| `--band` | `#11313a` → `#0d282f` | hero / summary band |
| `--rule` | `#234a52` | hairlines, default borders |
| `--rule-strong` | `#6b9199` | floating-layer outlines, dashed placeholders |
| `--text` | `#ede8da` | primary text, selected control fill |
| `--dim` | `#a6bec0` | labels, secondary values |
| `--faint` | `#7c9aa0` | notes (never below 12 px) |
| `--ink` | `#14181a` | text on light fills |
| `--gold` | `#f2c94c` | brand accent, primary button, focus ring, cost figures, "raw stat value" bars |
| `--passive` | `#8fd3c1` | passive-value portion (drawn hatched when assumption-dependent) |
| `--over` | `#7fd18b` | above par: efficiency >100%, stat over-valued for this champion |
| `--under` | `#f08a5d` | below par |
| `--par` | `--text` at 60% | the 100% reference line |

Contrast on `--bg` (computed): text 13.5:1, dim 8.5:1, faint 5.5:1, gold 10.4:1, passive 9.6:1, over 9.0:1, under 6.7:1; ink on gold 11.3:1. `--over` and `--under` have similar luminance (1.3:1 against each other), so colour alone cannot carry the distinction.

Rules: gain/loss is always encoded three ways — sign ("+12%"), colour (`--over`/`--under`), and bar direction from a 100% par line — so it survives colour-blindness and greyscale. Neutral band 97–103% stays cream. Type: Archivo + IBM Plex Mono from upstream, or Inter Tight + JetBrains Mono if we want distance. Type scale, radii, spacing, shadows as in section 5 (they are generic values, not brand assets). Item icons 24 px in table rows, 40 px in the shop, 64 px in slots, 80 px on the detail header; champion portraits 64 px in the picker, 40 px in the context chip.

### 10.3 Screen list and routes

| # | Screen | Route | Notes |
|---|---|---|---|
| A | Item efficiency table | `/` (alias `/items`) | Landing page. Query: `?champ=Garen&lvl=13&scn=bruiser&sort=adj&dir=desc&q=&tags=ad,haste&tier=legendary&map=sr` |
| B | Build tester | `/build?champ=Garen&lvl=13&items=6631,3047,3071&scn=bruiser` | Six slots; results beside inputs. |
| C | Item detail | `/items/<id-or-slug>?champ=…&lvl=…&scn=…&a.uptime=60&a.targets=2` | Also opens as a right-hand drawer from A and B (same component), deep-linkable. |
| D | Methodology | `/methodology#passives` | Long-form, anchored sections. |
| – | Champion picker | overlay | Modal on desktop, full-height sheet on mobile. |
| – | Item picker / shop | docked panel on B | Bottom sheet on mobile. |
| – | Not found | `*` | Styled, with links to A and B. |

A **global context bar** (champion, level, scenario preset) sits in the top bar on A, B and C and is shared through the URL. With no champion chosen, champion-adjusted columns show "—" and a one-line prompt "Pick a champion to see adjusted values".

Top bar, all screens, desktop:

```
+----------------------------------------------------------------------------------------------+
| [OurName]   Items   Build tester   Methodology        [(o) Garen v] [Lv 13 v] [vs Bruiser v]  |
|                                                        Patch 26.23      [Copy link]  [?]      |
+----------------------------------------------------------------------------------------------+
```

### 10.4 (a) Item efficiency table

Desktop ≥1200 (content max-width 1440, gutters 24):

```
+----------------------------------------------------------------------------------------------+
| top bar                                                                                      |
+----------------------------------------------------------------------------------------------+
| ITEMS  212 shown of 222                    (summary band, scrolls away)                       |
| Gold efficiency of every item, passives included.   Median 104%  |  Best for Garen: Item X    |
+----------------------------------------------------------------------------------------------+
| [ Search: name, nickname or stat ...........]  Tier: [All|Starter|Component|Legendary|Boots]  |
| Stats: [AD][AP][AS][Crit][Haste][Health][Armor][MR][Pen][Sustain][MS]   Map: [SR|+ARAM|+Arena]|
| Show: [x] passive value  [ ] only items with a passive      Reading as: "lethality"   [Reset] |
+--- sticky from here: filter bar (52px) + table header (36px) --------------------------------+
| ITEM                     | COST ^v | RAW STATS | PASSIVE  | TOTAL   | EFFICIENCY     | FOR GAREN |
|--------------------------+---------+-----------+----------+---------+----------------+-----------|
| [ic] Black Cleaver       | 3,000 g |  2,890 g  | +  750 g | 3,640 g | 121% ====|==>  | 133% (+12)|
|      Legendary - AD HP AH|         |           |  ~hatched|         |                |    ^ over |
| [ic] Infinity Edge       | 3,500 g |  3,420 g  | +  400 g | 3,820 g | 109% ====|=>   |  61% (-48)|
| [ic] Kindlegem           |   800 g |    700 g  |     -    |   700 g |  88% ===<|     |  94% (+6) |
| ...                                                                                          |
+----------------------------------------------------------------------------------------------+
```

Column plan (1392 px content): Item 30% (icon 24 + name, tier and stat tags as a dim second line) · Cost 9% · Raw stat value 11% · Passive value 11% · Total value 11% · Efficiency 16% · Champion-adjusted 12%. All numeric columns right-aligned mono, tabular. Rows 44 px (two-line item cell), hairline rules, zebra off.

Behaviour:

- **Sticky**: the top bar scrolls away; the filter bar and the table header stick together at the top. On horizontal overflow the Item column is sticky-left.
- **Sort**: click a header to sort; second click reverses; the active header shows a caret and is cream, others sage. Default: efficiency descending. Sort and filters write to the URL.
- **Efficiency cell**: the percentage plus a 96 px bullet bar centred on a **100% par tick** — gold fill for the raw-stat part, hatched `--passive` for the passive part, so "88% from stats, 121% with passive" is visible in one glance. Text colour follows `--over` / `--under` / neutral.
- **Passive cell**: "+750 g" with a small "~" when the value depends on adjustable assumptions; "—" when the item has no passive; "not valued" (dim) when it has one we do not model. Hover shows the passive's name and the one-line assumption.
- **Adjusted cell**: adjusted % plus the signed delta from the generic figure, coloured over/under. Column header reads "FOR GAREN"; when no champion is set it reads "ADJUSTED" and cells show "—".
- **Row click** opens the item detail drawer (480 px, right side; the table stays scrollable behind it). Middle-click or the name link opens `/items/<id>` as a page. A small "+" at the row end adds the item to the build tester.
- **Search** uses the same "Reading as …" echo and nickname/stat parsing as the reference pattern. Stat chips are multi-select AND.
- Keyboard: `/` focuses search, `↑/↓` move the row cursor, `Enter` opens the drawer, `Esc` closes it.
- Empty result: "No items match "xyz". Clear filters".
- Loading: skeleton rows with fixed column widths; no layout shift.

Tablet 768–1199: drop "Raw stats" and "Passive" as separate columns and fold them into a second line under Total ("2,890 + 750~"). Stat chips collapse behind a "Filters (2)" button.

Mobile <768 (cards, not a table):

```
+--------------------------------------+
| [OurName]                 [=] [link] |
| (o) Garen  Lv 13  vs Bruiser      v  |   <- context row, tap to edit (sheet)
+--------------------------------------+
| [ Search items ...........] [Filter2]|   <- sticky
| Sort: Efficiency v    212 items      |
+--------------------------------------+
| [ic] Black Cleaver          121%     |
|      3,000 g  -> 3,640 g   ====|==>  |
|      stats 2,890 + passive 750~      |
|      For Garen 133%  (+12)           |
+--------------------------------------+
| [ic] Infinity Edge          109%     |
|      3,500 g  -> 3,820 g   ====|=>   |
|      stats 3,420 + passive 400~      |
|      For Garen 61%   (-48)           |
+--------------------------------------+
|  Items   |   Build   |   Method      |   <- fixed bottom nav (56px)
+--------------------------------------+
```

Sort is a select; filters open as a bottom sheet with the chips; tapping a card opens item detail as a full-height sheet.

### 10.5 (b) Build tester

Desktop ≥1200:

```
+----------------------------------------------------------------------------------------------+
| top bar                                                                                      |
+----------------------------------------------------------------------------------------------+
| HERO BAND (sticky, 160px)                                                                    |
|  GOLD VALUE FOR GAREN        GOLD SPENT        EFFICIENCY            vs generic              |
|  14,230 g                    10,950 g          130%  (+3,280 g)      118%  (+12 for Garen)   |
|  [======== raw stats 11,900 ========|//// passives 2,330 ////]  | <- spent marker at 10,950  |
+------------------------------------+---------------------------------------------------------+
| SETUP (left, 36%, sticky)          | RESULTS (right, 64%)                                    |
|                                    | [1 Per item      ] [2 Per stat        ] [3 Next item   ] |
| +--------------------------------+ |   6 items, 2 below par  4 over, 3 under    best: +9 pts  |
| | CHAMPION            [Change C] | +---------------------------------------------------------+
| | Garen                          | | PER ITEM                                                |
| | The Might of Demacia           | | ITEM            COST    STATS   PASSIVE  VALUE   EFF.   |
| +--------------------------------+ | [ic] Item A     3,000   2,890   +750~    3,640   121% > |
| LEVEL 13                           | [ic] Item B     1,100     950    -         950    86% < |
| 1 2 3 ... [13] ... 18              | [ic] Item C     3,300   3,100   +400~    3,500   106% > |
|                                    | ...                                                     |
| SCENARIO                           | TOTAL          10,950  11,900   2,330   14,230   130%   |
| [Laning][Skirmish][Teamfight]      |                                                         |
| vs [Squishy][Bruiser][Tank]        | ASSUMPTIONS IN PLAY (3)                                 |
|                                    | - Item A: passive at 60% uptime vs 2 targets    [edit]  |
| ITEMS            10,950 g  [Clear] | - Item C: 3 procs per fight                     [edit]  |
| [it][it][it][it][ + ][ + ]         |                                                         |
|  drag to reorder - x to remove     |                                                         |
| [Copy link]                        |                                                         |
+------------------------------------+---------------------------------------------------------+
```

- **Hero band** (sticky under the top bar): the big number is the build's gold value for the chosen champion; next to it gold spent, efficiency %, and the generic (unadjusted) efficiency with the champion delta. One full-width bar: solid gold = raw stat value, hatched = passive value, a vertical marker at gold spent. Bar right of the marker = value gained.
- **Setup column** (36%, sticky): champion card (portrait/splash, name, "Change [C]"), level ruler (click, drag, or `←/→`), scenario preset as two segmented controls (fight type; opponent archetype), six 64 px slots with cost total. Slots: click to fill/replace, drag to reorder, × on hover/focus, `Delete` removes, removal compacts left, **undo toast** for remove and clear, warning chip on duplicate unique items.
- **Item picker**: a docked panel that replaces the *results column* while open (setup and hero stay visible). Same pattern as the reference shop — search with interpretation echo, stat chips, tier tabs, stays open and advances to the next empty slot, `Enter` picks the first result — but each result is a **row**, not a bare tile: icon, name, cost, and "+value for this build / marginal efficiency". A grid/list toggle keeps the icon grid available.
- **Results column** has three self-summarising tabs (keys `1`–`3`); on screens ≥1600 px wide tabs 1 and 2 can sit side by side.

Tab 2, per stat:

```
| PER STAT                                   generic value   weight for Garen   adjusted value   |
| [ic] Attack damage      +120      35 g/pt     4,200 g         x1.10  over        4,620 g  >>   |
| [ic] Health           +1,150    2.67 g/pt     3,070 g         x1.25  over        3,840 g  >>>  |
| [ic] Ability haste       +45      50 g/pt     2,250 g         x1.00  par         2,250 g  |    |
| [ic] Crit chance         +25%     40 g/pt     1,000 g         x0.40  under         400 g  <<<  |
| [ic] Ability power       +30      20 g/pt       600 g         x0.05  under          30 g  <<<  |
|------------------------------------------------------------------------------------------------|
| WASTED ON GAREN: 1,170 g (crit chance, ability power)     MOST VALUABLE: health (+770 g)        |
```

Each row: stat icon, name, amount in the build, gold per point, generic value, the champion weight as a multiplier with an over/par/under word, adjusted value, and a **diverging bar from a centre par line** (right = worth more on this champion, left = worth less). Rows sorted by absolute deviation; par rows dimmed. A one-sentence summary under the table names the wasted gold and the best-valued stat. Hovering a weight shows why ("Garen has no AP ratios that matter in this scenario"), linking to methodology.

Tab 3, best next item:

```
| BEST NEXT ITEM   for slot 5 of 6     Budget [ any v ]   Pool [All | Legendary | Components]      |
| #  ITEM              COST     ADDS (for Garen)   MARGINAL EFF.   BUILD AFTER      WHY           |
| 1  [ic] Item X       3,000 g  +4,100 g           137%  ====|==>  130% -> 132%     health, AH [+]|
| 2  [ic] Item Y       2,900 g  +3,700 g           128%  ====|=>   130% -> 130%     armor, HP  [+]|
| 3  [ic] Item Z       3,200 g  +3,900 g           122%  ====|=>   130% -> 129%     AD, passive[+]|
| ... show 10 more                                                                                |
```

Ranked rows in the style of the reference's auto-build results: rank, item, cost, value added for this champion in this build (so stat caps, overlaps and unique passives are respected), marginal efficiency with the bullet bar, the build's efficiency before → after, a two-word reason, and a "+" button that puts it in the next free slot. With six items the tab title becomes "Best swap" and each row names the slot it would replace.

Empty and edge states: zero items → hero shows "0 g" with the prompt "Add an item to see its value" and tab 3 already ranks first-item options; no champion → adjusted figures show "—" with a "Pick a champion" link; the default landing state of `/build` is a pre-filled example build.

Tablet 768–1199: setup becomes a horizontal strip under the hero (champion chip, level, scenario, slots in one or two rows); results full width below.

Mobile <768:

```
+--------------------------------------+
| [OurName]                 [=] [link] |
+--------------------------------------+
| 14,230 g value      130%  (+3,280)   |  <- sticky strip (72px)
| [====== stats ======|/// pas ///] |  |
+--------------------------------------+
| (o) Garen   Lv 13   vs Bruiser    v  |  <- one-row context, tap -> sheet
| [it][it][it][it][ + ][ + ]  10,950 g |  <- six 48px slots in one row
+--------------------------------------+
| [ Per item ][ Per stat ][ Next item ]|  <- segmented, sticky under strip
+--------------------------------------+
| [ic] Item A              121%  >     |
|      3,000 g -> 3,640 g (750~ passive)|
| [ic] Item B               86%  <     |
|      1,100 g ->   950 g              |
| ...                                  |
| Assumptions in play (3)           v  |
+--------------------------------------+
|  Items   |   Build   |   Method      |
+--------------------------------------+
```

Tapping a slot opens the item picker as a bottom sheet (search on top, list rows, one tap picks, sheet stays open for the next slot, "Done" closes). Long-press or the row's "i" opens item detail. Champion picker: full-height sheet, 5-column portrait grid, recents first.

### 10.6 (c) Item detail

Desktop page (the drawer is the same content in one 480 px column):

```
+----------------------------------------------------------------------------------------------+
| top bar                                                         < Items / Black Cleaver       |
+----------------------------------------------------------------------------------------------+
| [icon 80]  BLACK CLEAVER                       COST      VALUE      EFFICIENCY    FOR GAREN   |
|            Legendary - AD, Health, Haste       3,000 g   3,640 g    121%          133% (+12)  |
|            [=========== stats 2,890 ===========|//// passive 750 ////]  | cost marker         |
|            [Add to build]  [Copy link]                                                        |
+-----------------------------------------------+----------------------------------------------+
| STATS (left 44%)                              | PASSIVES (right 56%)                          |
| STAT            AMOUNT  GOLD/PT  VALUE  GAREN | +------------------------------------------+ |
| [ic] Attack dmg   +40     35     1,400  x1.10 | | CARVE                          750 g  ~  | |
| [ic] Health      +400    2.67    1,068  x1.25 | | "Dealing physical damage shreds armor..." | |
| [ic] Abil. haste  +20     50     1,000  x1.00 | |                                          | |
| ---------------------------------------------- | | HOW WE VALUED IT                         | |
| Raw stat value                    2,890 g     | | 24% armor shred at full stacks            | |
|                                               | |  = 19 armor removed from a 80-armor target| |
| BUILDS FROM                                   | |  = +8.4% physical damage for you and allies| |
| [ic]+[ic]+[ic] + 700 g combine                | |  ~ equivalent to 21 AD x 35 g  = 750 g    | |
| Components are 96% efficient; the combine     | |                                          | |
| cost buys the passive.                        | | ASSUMPTIONS                     [Reset]   | |
|                                               | | Stacks applied   [====o-----]   4 / 5     | |
| NOTES                                         | |   time-weighted over a 6 s fight          | |
| - Not valued: movement speed on hit (small)   | | Target armor     [===o------]  80         | |
|                                               | |   preset: Bruiser                         | |
|                                               | | Allies benefiting[=o--------]   1         | |
|                                               | | Physical share   [=======o--]  80%        | |
|                                               | |                                          | |
|                                               | | SENSITIVITY  value vs target armor        | |
|                                               | |  1.2k|        ____----                    | |
|                                               | |  0.6k|   __--                            | |
|                                               | |      +----o-----------  40   120   200   | |
|                                               | +------------------------------------------+ |
|                                               | | (next passive card ...)                  | |
+-----------------------------------------------+----------------------------------------------+
| See the method: how passives are converted to gold ->                                         |
+----------------------------------------------------------------------------------------------+
```

- **Header band**: icon, name, tier and tags; four figures (cost, total value, efficiency, champion-adjusted) and the same solid/hatched bar with the cost marker. It updates live while sliders move.
- **Stats table**: every stat with amount, the reference gold per point, value, and the champion weight. Total = raw stat value.
- **One card per passive/active**: name, value in gold with "~" when assumption-dependent, the in-game description, then **"How we valued it"** as a short chain of plain-language steps ending in gold (each step one line, numbers in mono), then **"Assumptions"**: one slider row per parameter with a paired typeable number, a consequence line under it (reference pattern), the active scenario preset named where it supplied the default, and a "Reset" link. Changed sliders show a dot and the default as a tick on the track. Values write to the URL (`a.<param>=`), so a link reproduces the exact valuation.
- **Sensitivity mini-chart**: value in gold against the most influential assumption, with the current setting marked. Use the dataviz skill's rules when building it; one series, direct-labelled, no legend.
- Unvalued effects are listed under "Notes" with the reason, never silently dropped.
- Slider overrides made here apply to this item wherever it appears (table drawer, tester) for the session, and are flagged there with "custom assumptions".

Mobile: single column in this order — header figures and bar (sticky, compact) → passives (cards, sliders full-width with 44 px thumbs, "How we valued it" collapsed to its last line with "Show steps") → stats table → builds from → notes. Opened from a list it is a full-height sheet with a close button; opened by URL it is a page.

```
+--------------------------------------+
| <  Black Cleaver            [+ build]|
| 3,000 g -> 3,640 g   121%  Garen 133%|  <- sticky
| [==== stats ====|// passive //] |    |
+--------------------------------------+
| CARVE                       750 g ~  |
| ~ 21 AD-equivalent at 4/5 stacks     |
| Show steps v                         |
| Stacks applied        4 / 5          |
| [=========o------]                   |
| Target armor          80  (Bruiser)  |
| [=====o----------]                   |
| ... [Reset]                          |
+--------------------------------------+
| STATS                                |
| Attack damage   +40   1,400 g  x1.10 |
| ...                                  |
+--------------------------------------+
```

### 10.7 (d) Methodology

Desktop:

```
+----------------------------------------------------------------------------------------------+
| top bar                                                                                      |
+-----------------------+----------------------------------------------------------------------+
| ON THIS PAGE (sticky) |  HOW WE VALUE ITEMS                                 Patch 26.23       |
|  1 The idea           |  One paragraph: what gold efficiency is, what is new here.            |
|  2 Stat prices        |                                                                      |
|  3 Passives           |  2  STAT PRICES                                                       |
|  4 Champion adjustment|  STAT            REFERENCE ITEM     COST   AMOUNT   GOLD / POINT      |
|  5 Scenarios          |  Attack damage   Long Sword          350     10        35             |
|  6 Worked example     |  ...                                                                  |
|  7 Limits             |                                                                      |
|  8 Changelog          |  3  PASSIVES                                                          |
|                       |  Method per passive family (damage procs, shred, sustain, mobility...)|
|                       |  [live example card: the same passive card as item detail, embedded]  |
|                       |                                                                      |
|                       |  4  CHAMPION ADJUSTMENT   weights table, how they are derived         |
|                       |  5  SCENARIOS             preset table: fight length, target stats    |
|                       |  6  WORKED EXAMPLE        one item, cost to final %, step by step     |
|                       |  7  LIMITS                what the number cannot tell you             |
+-----------------------+----------------------------------------------------------------------+
```

- Reading column 68–72 characters wide, body 16 px, the same hairline tables as the app, numbers in mono. Left table of contents 220 px, sticky, highlights the current section. Every "~", weight tooltip and "How we valued it" link in the app deep-links to an anchor here.
- Embed one interactive passive card as the worked example so the page demonstrates the sliders instead of describing them.
- A "Limits" section stated plainly (gold efficiency is a heuristic; passives depend on assumptions; champion weights are a model).
- Mobile: the table of contents becomes a "Contents" disclosure at the top and a floating "↑ Contents" button; wide tables scroll horizontally inside their own container with the first column sticky.

### 10.8 Shared components to build (mapped to the reference patterns)

| Component | Based on | Our additions |
|---|---|---|
| TopBar + ContextBar | 3.1 | Real nav links; champion/level/scenario context shared via URL. |
| SegmentedControl, Chip, Stepper, KeyCap | 4 | — |
| ChampionPicker | 3.8 | Recents row, arrow-key grid navigation. |
| ItemSlot ×6 | 3.4 | Drag reorder, compaction, undo, keyboard delete, duplicate warning. |
| ItemPicker (docked panel / sheet) | 3.9 | List rows with marginal value; grid toggle. |
| ItemTooltip | 3.10 | Passive text, raw and passive gold value, efficiency chip. |
| AssumptionRow (slider + number + consequence line) | 3.5 target rows, 3.10 steppers | Default tick, changed dot, reset, URL sync. |
| ValueBar (solid + hatched + marker) | 3.5 "where the damage goes" | Par / cost marker; used in hero, table, detail. |
| BulletBar (centre par line) | — | Efficiency cells. |
| DivergingBar | — | Per-stat over/under. |
| LedgerTable | 3.6 | Sticky header, sortable, row cursor. |
| SelfSummarisingTabs | 3.3 | — |
| AssumptionsList | 3.6 right column | Each entry links to its sliders. |
| BottomSheet, StickyAnswerStrip, BottomNav | section 6 | — |
| UndoToast, EmptyState, Skeleton | — | The reference has none of these. |

---

## 11. Screenshot index

All in `docs/research/screens/`. `-fullpage` variants exist for several; on desktop they equal the viewport (no page scroll).

Desktop, workbench:

| File | Shows |
|---|---|
| `desktop-01-landing.png` | Default state: top bar, hero totals, tab strip, Build tab. |
| `desktop-10-tab-build.png` | Build tab (same as landing with hint dismissed). |
| `desktop-11-tab-target.png` | Target tab, dummy mode: sliders left, comparison + stacked bars right. |
| `desktop-12-tab-breakdown.png` | Breakdown ledger with paired bars, explanatory cards on the right. |
| `desktop-12b-tab-breakdown-six-items.png` | Breakdown with a six-item build A. |
| `desktop-13-tab-morestats.png` | 18-stat sheet in three columns, "where each build is ahead". |
| `desktop-20-champion-picker-open.png` | Champion modal, 12-column grid. |
| `desktop-21-champion-picker-search.png` | Search "gar" → three results. |
| `desktop-22-champion-picker-filter-tank.png` | Role chip "Tank" active. |
| `desktop-23-champion-picker-empty.png` | "No champion matches". |
| `desktop-24-after-pick-garen.png` | After picking Garen; totals and ability icons updated. |
| `desktop-25-champion-picker-keyboard-focus.png` | Yellow keyboard focus ring on a chip. |
| `desktop-30-combo-editor-open.png` | Combo editor popover with step cards. |
| `desktop-31-fight-mode.png` | Fight mode: "Kills at 3.7 s", DPS over 6 s. |
| `desktop-32-fight-menu-open.png` | Fight editor popover: length slider, used/order checklist with cooldowns, rules. |
| `desktop-33-combo-presets.png` | Combo editor with the Presets dropdown open. |
| `desktop-34-combo-my-order-added.png` | "My order" after adding a second Q. |
| `desktop-35-damage-raw-output.png` | Damage mode "Raw output": no % of HP, no time to kill. |
| `desktop-36-target-tab-raw-output.png` | Target tab empty state with preset cards. |
| `desktop-37-damage-enemy-champion.png` | Damage mode "Enemy champion" (Ornn). |
| `desktop-38-target-tab-enemy-champion.png` | Target tab with enemy portrait, level stepper, enemy item slots. |
| `desktop-40-item-picker-open.png` | Docked item picker, class tab preselected. |
| `desktop-41-item-picker-hover-detail.png` | Hover tooltip + footer detail line. |
| `desktop-42-item-picker-role-all.png` | "All" class tab (198 tiles, grid scrolls). |
| `desktop-43-item-picker-chip-antiheal.png` | Stat chip filter. |
| `desktop-44-item-picker-search-nickname.png` | "bork" → single result row, "Reading as". |
| `desktop-45-item-picker-search-stat.png` | "lethality" → 16 results, counts per class tab. |
| `desktop-46-item-picker-search-empty.png` | "NO ITEMS MATCH". |
| `desktop-47-item-picker-shop-aram.png` | "+ ARAM" adds a third group. |
| `desktop-48-after-add-item.png` | After Enter: item added, picker advanced to slot 6, totals updated. |
| `desktop-49-item-picker-duplicate-*.png` | Adding a second Kraken Slayer / Infinity Edge (no warning). |
| `desktop-50-slot-hover-tooltip.png`, `-51-…-passive.png` | Slot tooltips (stats only). |
| `desktop-52-item-settings-popover.png`, `-52b-…-details.png` | Item settings with steppers; with Details open. |
| `desktop-53-item-settings-popover-stacks.png` | Stack and proc steppers (Rageblade). |
| `desktop-54-item-effects-popover.png` | Read-only "Effects" card. |
| `desktop-55-filled-slot-clicked.png` | Clicking a filled slot opens the picker to replace it. |
| `desktop-56-slot-dragging.png` | Mid-drag attempt (nothing moves). |
| `desktop-57-slot-hover-remove-x.png` | Crop: × remove button on hover. |
| `desktop-58-build-a-empty.png` | Build A cleared: six dashed slots, "0 gold". |
| `desktop-59-build-six-items.png` | Build A full. |
| `desktop-60-settings-menu.png` | Gear menu: Layout Tabs / Receipt. |
| `desktop-61-patch-menu.png` | Patch dropdown. |
| `desktop-62-saved-builds-empty.png`, `-63-…-one.png` | Saved builds empty / with one entry. |
| `desktop-64-contact-menu.png` | Contact dropdown. |
| `desktop-65-copy-link-feedback.png` | "Link copied" state. |
| `desktop-66-feedback-popover.png` | Feedback form. |
| `desktop-70-one-build-mode.png` … `-73-…-morestats.png` | One-build mode across the four tabs. |
| `desktop-80-tour-step1.png` | Welcome modal. |
| `desktop-81-tour-step-spotlight.png`, `-82-tour-step-3.png`, `-83-tour-step-5.png` | Spotlight tour steps 1, 3 and 5. |
| `desktop-90-level-18.png`, `-91-ranks-set-by-hand.png` | Level ruler at 18; ranks. |
| `desktop-92-auto-build-open.png` | Auto-build panel with ranked results. |
| `desktop-93-ability-tooltip.png` | Rich ability tooltip. |
| `desktop-a0-receipt-layout.png` | `/receipt` layout. |
| `desktop-a1-champion-url-garen.png` | `/garen` landing. |
| `desktop-a2-shared-build-link.png` | `/b/<id>` shared link. |
| `desktop-a3-not-found.png` | Bare 404. |
| `desktop-b0-wide-1920.png`, `-b1-narrow-1024.png`, `-b2-prefers-light.png` | Scaling at 1920; clipping at 1024; light preference ignored. |
| `desktop-c0-loading-early.png`, `-c1-loading-mid.png` | Pre-hydration shell on a throttled connection. |

Mobile (iPhone 14 emulation):

| File | Shows |
|---|---|
| `mobile-01-landing.png`, `-with-tour-hint.png`, `-fullpage.png` | Default state; two-row header, totals, champion card, ruler, items, bottom tabs. |
| `mobile-02-scrolled-sticky.png` | Scrolled: totals strip pinned; DPS/TTK and mode controls. |
| `mobile-10…13-tab-*.png` | The four tabs (viewport and full-page). |
| `mobile-20-champion-picker-open.png`, `-21-…-search.png` | Champion sheet, 5 columns. |
| `mobile-30-item-picker-open.png` | Item picker bottom sheet. |
| `mobile-31-item-picker-after-first-tap.png` | First tap: tile outlined ("peek"), no detail shown. |
| `mobile-34-item-picker-after-second-tap.png` | Second tap: item added, sheet advanced. |
| `mobile-32-item-settings.png` | Item settings sheet with large steppers. |
| `mobile-33-filled-slot-tapped.png` | Tapping a filled slot. |
| `mobile-40-settings-menu.png`, `-41-saved-builds.png`, `-42-patch-menu.png` | Menus / sheets (saved builds is the empty state). |
| `mobile-43-auto-build.png` | Auto-build sheet. |
| `mobile-44-combo-editor.png` | Combo editor sheet (steps become list rows). |
| `mobile-45-tour-welcome.png` | Welcome modal. |
| `mobile-50-receipt-layout.png` | `/receipt` on mobile (stacked, 3,270 px tall). |

Wiki baseline: `wiki-01` (page top), `wiki-02` (all-items table), `wiki-03` (mid-scroll, header gone), `wiki-06` (hover on the efficiency cell), `wiki-07` (sorted by efficiency), `wiki-05` (390 px, desktop UA, indicative only), `wiki-04` (mobile request blocked by bot check).
