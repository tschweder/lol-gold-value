# Release fix list — findings on the calibrated engine seen through the real UI

Collected by the orchestrator from the web integration report (2026-12-04). The audit report will be appended.

## Engine

1. **Builds undervalue multiplicative stats (highest priority).** A core Jinx build (Kraken Slayer, Berserker's
   Greaves, Infinity Edge, Phantom Dancer) reads 85 % in the auto-selected late preset; a six-item version is
   111 % for Jinx vs 134 % generic, with AD at ×0.63 and life steal ×0.54. Suspected cause: in build mode the
   per-stat gains are secants rescaled so they sum to the joint gain (the fix for the earlier 265 % double
   count), but the *reference* they are divided by is still an unscaled tangent at the reference users'
   standard loadout. For f = (1+a)(1+s)(1+c) the rescale is ~0.58 — exactly the fits observed. The same
   attribution rule must be applied to numerator and reference (secant + synergy rescale over the reference
   users' own standard loadouts), so a champion in a standard-like build for its archetype gets fit ≈ 1.
   This is the first thing a visitor to /build sees.
2. **Yun Tal Wildarrows is the best swap for almost every slot**, including on Garen (+6,641 g replacing Plated
   Steelcaps). Absurd; find the cause (passive-granted crit feeding the stat sheet and the secant?).
3. `rankNextItems` returns non-rankable quest upgrades (the UI filters them; the engine should).
4. Suppression reasons expose internal group ids (`{8b55a7b3}`, `LastWhisper`) — give human-readable reasons.
5. Actualizer on Karthus: +1,845 g amp and −1,845 g mana cost cancel exactly (cost capped at benefits). Either
   present it as "net 0 — the active is not worth using for this champion" in the steps, or reconsider.
6. Karthus ability-haste fit ×0.13 — plausible (1 s Q cooldown, cast-time bound) but confirm it is not an artefact.
7. Support-quest upgrades are worth least to enchanters (Bloodsong worth most to Skarner, Cho'Gath, Akali) — check.
8. Malignance: Anivia (3,581 g) > Karthus (3,398 g) in total. The ultimate-haste line is right (128 g vs 0 g);
   Anivia wins on the burn zone, which her toggle procs constantly. That is arguably correct in game terms, so
   the UI story should point at the ultimate-haste line, not the item total. Confirm the burn's per-target 3 s
   cooldown is respected for a toggle.

## Pipeline / data

9. **`plaintext` is mismatched** — Malignance shows "Partner with an ally to protect each other" (belongs to
   another item). Check every item's plaintext against Data Dragon by id; fix the join.
10. **Passive display texts contain raw formulas** ("60 + 0.05 x abilityPower:total", "resource(mana):bonus").
    Render them in player language ("60 + 5 % AP", "bonus mana").

## Web

11. e2e check (a) must assert on the ultimate-haste line (Karthus ≫ Anivia), not the item total.
12. `public/img` icons: confirm they are the pipeline's set.

---

# Audit verdict and orchestrator decisions (fix round 2)

The independent audit (full text: docs/audit-report.md) found: the generic table is publishable; **champion mode
and the build tester are not** — the same item gets different numbers on the item page and in a build (B1),
wrong-role builds are not penalised and `next` suggests items no player would buy (B2), popular champions have
rows a player rejects on sight (B3), and healing is priced at three different rates (B4). Decisions:

## D1. One valuation path (fixes B1 and the Jinx build problem)
`valueItem(item, champion)` must equal `valueBuild([item], champion)` for that item. One code path: the item sits
in a loadout of `baselineGold − item cost` of standard filler, and its stats are attributed with the same rule
(secant + synergy rescale) in both. The **reference** a fit is divided by must be computed with the *same*
attribution rule on the reference users' own standard loadouts. Acceptance: for every champion, a build made of
its own standard-loadout stats has stat fits ≈ 1 on the stats in its template; item page and one-item build agree
to the gold; a core marksman crit build on Jinx no longer shows AD ×0.63.

## D2. Fit 1 means the typical user, not the elite
Reference for a stat = **median over its users** (champions whose elasticity is at least 20 % of the 90th
percentile), not the mean of the top quartile. A typical buyer then reads ≈ 100 % of generic, the best users go
above (clamp stays 2.5). Reference users of enchanter items = all enchanters (13), not four.

## D3. Role weighting, visible and adjustable (fixes B2)
Add `EvalContext.offenseShare?: number` (0..1): how much of this champion's job is dealing damage vs staying
alive. Default from archetype (documented table; e.g. marksman/assassin/mage high, fighter middle, tank low,
enchanter: output channel high). Offense-channel gold is multiplied by `offenseShare ÷ refOff` and
defense-channel gold by `(1 − offenseShare) ÷ refDef`, where refOff / refDef are the mean shares of the
reference users of that stat/effect — so own-role items are unchanged (≈1) and off-role items drop. Generic mode
has no role weighting. The UI exposes it as a "playstyle" slider with the archetype default and a neutral
setting that reproduces role-agnostic numbers. Acceptance: for the audit's six champions the deliberately wrong
builds score clearly below every realistic build; `next` for Jinx (Kraken + Berserker's) ranks IE/Runaan's/PD
class items above Trinity Force/Black Cleaver; for Darius (Trinity + Steelcaps) Sterak's-class items appear in
the top ten; `next` never returns non-rankable items; it is labelled "gold added for this champion".

## D4. Exchange rates anchored on what gold is actually spent on
GPO = anchored on attack damage and ability power (the stats damage passives compete with), not the unweighted
median of nine stats. GPE = anchored on health, so an own shield or heal is priced at the health rate (not 31 %
to 95 % above it). Acceptance: at every preset a passive that adds X damage for typical buyers is within ±15 %
of the wiki-price gold of the AD/AP that adds the same damage; report the table per preset.

## D5. One price for healing (fixes B4)
A point of health restored or shielded on an ally is worth the same gold whether it comes from an item heal, a
kit heal or heal-and-shield power: the health rate (D4), with the scenario's usefulness factors. Kit heals stay
part of a champion's output for elasticities, but are converted at that rate, are not inflated against tanky
targets, and heal-and-shield power is priced through what it adds at that rate. Moonstone is re-encoded as an
amplifier of healing/shielding given to *allies* (self excluded, as its text says). Acceptance: the three
routes agree within ±15 % on Soraka; enchanter builds no longer sit at 173–185 % while other roles are 85–120 %.

## D6. Rotation realism (B3) — needs new kit data, defined here
- `ChampionKit.buildStyle?: 'crit' | 'onhit' | 'lethality' | 'bruiser' | 'ap-bruiser' | 'mage' | 'tank' | 'enchanter'`
  — selects the standard-loadout template; falls back to the archetype default. Fixes Akali (AP), Kayle
  (AP/on-hit), Mordekaiser, Irelia, and crit melee champions on a 0 %-crit fighter template (Tryndamere,
  Yasuo, Yone, Master Yi, Nilah, Gangplank).
- `AbilityKit.attackModifier?: { attacks: number }` — the ability's parts are delivered by the next N basic
  attacks; its hits are limited by the attacks the champion actually lands and add no attacks (Cho'Gath E,
  Skarner Q, and every other "next attack(s)" ability).
- `ChampionKit.resourcePool?: { max: number; regenPerSecond: number }` for energy users — the rotation limits
  energy casts exactly as it limits mana (no out-of-fight floor).
- Damage to secondary targets counts at a weight below 1 (`SECONDARY_TARGET_WEIGHT`, start 0.5) so single-target
  mages are not ranked below area mages purely by the ×1.5.
- Kit fixes named by the audit: Jinx Q unmodelled (W cast 3× carries 37 % of her damage); Master Yi E
  contributes 0; Aatrox has no self-heal; Twisted Fate E modelled as 7 casts; Karthus Q 10.5 casts each on 1.5
  targets; armor/MR fit display should include both channels.

## D7. Remaining audit "should fix" items — do all
Stat grants in generic mode at wiki price for grade A (Sterak's base AD etc.); negative Giant Slayer under a
level override (engine clamp for non-cost effects); item cooldowns counted by the same rule as ability
cooldowns; the five rationale/help texts quoting the old availability rule; the "fit 99"/"fit 18" display for
requirement-gated lines; duplicate non-stackable items in a build (stats of unownable duplicates must not
count; a seventh item is rejected); Zhonya's + Seeker's Armguard share the stasis; Terminus magic penetration
for champions who cannot stack it; reference-user hints for flagship items (Muramana/Manamune → Ezreal-type
users, Nashor's, Frozen Heart, Liandry's, Trinity Force); judgment calls 1 (Ardent/Staff: holder + one ally),
4 (stack defaults: Dark Seal 3, Heartsteel 7.5, Mosstomper grown share), 5 (Black Cleaver shred ramps with hit
count) and 6 (Actualizer cost capped at a share of the benefit) — adopt the auditor's alternatives.
All model.md corrections listed in the audit report §"Corrections needed in model.md", plus rewrite the
sections that D1–D6 change.

## Pipeline (from the web findings)
Item `plaintext` join is wrong (Malignance shows another item's tagline) — verify all 216 against Data Dragon by
id. Passive display texts must be in player language ("60 + 5 % AP", "bonus mana"), no raw
`abilityPower:total` tokens. Suppression reasons must be human-readable.
