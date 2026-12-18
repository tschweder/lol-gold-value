# LoL Gold Value — project plan

Target: a static web app at `lol.stragas.com` that answers "how much gold is this
item / this build actually worth, for this champion?" — the wiki gold-efficiency
table, extended with valued passives and champion-specific weighting, in an
itemize.lol-style interface.

Status: **draft v1** — sections marked _(after recon)_ are finalised once the
wave-1 research reports under `docs/research/` are in.

---

## 1. What "better than the wiki" means

The wiki table values only the raw stat block: `Σ stat × gold-per-point ÷ cost`.
It ignores passives and actives entirely and is the same for every champion.
We keep that number (reproduced exactly, as a regression baseline) and add
three layers on top:

| Layer | Question it answers | Output |
|---|---|---|
| 1. Raw stats | What are the listed stats worth at basic-item prices? | wiki-identical gold value |
| 2. Passives & actives | What is the effect worth in a defined fight? | gold value + confidence grade + visible assumptions |
| 3. Champion fit | How much of that value can *this* champion use? | per-stat and per-passive multipliers |

Every number in the UI can be expanded to show how it was derived. Nothing is
a black box, and estimated values are labelled as estimates.

## 2. Valuation model

### 2.1 Layer 1 — stat gold values
Gold per point comes from the cheapest basic item granting only that stat
(Long Sword → AD, Amplifying Tome → AP, …), computed from live data and checked
against the wiki's table. Stats with no pure basic item are derived by
subtraction from a composite item, as the wiki does. Stored in
`data/model/stat-values.json` with the derivation for each.

### 2.2 Layer 2 — passive valuation
Each passive is encoded as one or more typed **effects** (not free text), and
each effect type has one valuation rule. All rules resolve to gold through a
small number of exchange rates, so the system stays consistent:

| Effect family | Converted via |
|---|---|
| Conditional / stacking stats, stat amplifiers | stat gold value × uptime (or × average stacks) |
| Damage (on-hit, spellblade proc, burn, %-health, execute, damage amp) | **damage equivalence**: expected post-mitigation damage per fight ÷ damage that 1 gold of the champion's best offensive stat adds in the same fight |
| Penetration, shred | evaluated inside the damage model against the scenario target, then damage equivalence |
| Shields, heals, sustain, damage reduction | **effective-HP equivalence**: amount × uptime → health gold value (resist-weighted where relevant) |
| Haste variants (ability, ultimate, summoner, item) | ability-haste gold value × the share of the kit that haste actually speeds up |
| Mana / resource effects | mana and regen gold values; zero for champions that don't use mana |
| Utility (slow, movement, CC, stasis, revive, spell shield, vision, anti-heal, gold income) | curated estimate with an explicit rationale; graded **C**; user-adjustable |

**Scenario.** Damage and EHP rules need a fight to be evaluated in. A scenario
is: champion level / game minute, target preset (squishy, bruiser, tank — HP,
armor, MR), fight length, number of targets, attacks landed and ability casts
(derived from the champion's kit and haste). Presets are provided; everything
is adjustable in the UI.

**Confidence grades.** A = pure arithmetic (conditional stats).
B = modelled in a scenario (damage, shields). C = judgment call (utility).
The table can be filtered to "A+B only" for people who want no opinion in the
numbers.

### 2.3 Layer 3 — champion fit
A champion **profile** is generated from structured ability data (cooldowns,
costs, base damage, ratios per rank) plus base stats, then corrected by a small
hand-curated override file for mechanics data can't express.

From the profile the engine computes the champion's marginal return on each
stat in the scenario (finite differences on a simple rotation model: autos +
ability casts gated by cooldown and resource). A stat's **fit multiplier** is
that marginal return relative to a reference archetype, so:

- AP on a champion with no AP ratios → ~0
- mana on a manaless champion → 0
- attack speed / crit on an ability-bound mage → low
- **ultimate haste** = (ultimate's share of the champion's output over a full
  ult cycle) × (how cooldown-bound the ult is). Karthus: 200 s-class cooldown,
  large multi-target damage share → high. Anivia: a toggle with a
  few-second cooldown → near zero.

Passives go through the same lens: an on-hit passive is scaled by the
champion's real attack rate, a spellblade by how often they cast, and so on.

### 2.4 Build-level effects
Evaluating a whole build is not the sum of its items, and the engine handles:
unique-passive exclusivity and item group limits, stat amplifiers that scale
with the rest of the build (percent AP, percent HP), caps and diminishing
returns (crit, cooldown-bound haste, penetration vs low-resist targets),
and slot efficiency (six slots — value per slot, not only value per gold).

## 3. Architecture

Static single-page app; all computation in the browser; no backend.

```
data/raw/            source snapshots (Data Dragon, CommunityDragon, Meraki, wiki)
data/reference/      wiki numbers used as test oracles
data/model/          hand-curated model inputs (stat values, passive encodings,
                     champion overrides, scenarios) — reviewed, versioned
packages/engine/     pure TypeScript valuation engine + tests (no DOM)
packages/pipeline/   Node scripts: fetch → normalise → validate → emit app data
apps/web/            Vite + React + TypeScript + Tailwind front end
deploy/              nginx vhost, Dockerfile, deploy script
```

- **Patch updates**: `npm run data:update` refetches sources, regenerates app
  data, and fails loudly listing items whose passive text changed or that have
  no encoding yet — so a new patch is a review of a short diff, not a rewrite.
- **Engine is UI-independent** and unit-tested against the wiki oracle (layer 1)
  and hand-worked examples (layers 2–3).
- **Icons** are hot-linked from Data Dragon; Riot "Legal Jibber Jabber"
  attribution in the footer.

## 4. Screens

1. **Efficiency table** — all Summoner's Rift items; columns: cost, raw stat
   value, passive value, total, efficiency %, champion-adjusted efficiency;
   sort, filter by class/stat, search, confidence filter, champion selector.
2. **Build tester** — champion, level, six slots, scenario preset. Shows gold
   spent vs value received, per-item and per-stat breakdown, which stats this
   champion wastes, and a ranked "best next item" list.
3. **Item detail** — every effect with its formula, inputs, grade, and sliders
   for the assumptions.
4. **Champion profile** — the derived stat weights and why (kit breakdown).
5. **Methodology** — the model, its limits, data sources.

Shareable state in the URL (champion, items, scenario). Visual direction taken
from the itemize.lol study in `docs/research/ui-reference.md` — original
implementation, no copied assets. _(after recon)_

## 5. Work breakdown

**Wave 1 — recon (parallel, running)**
- A. Data sources, raw snapshot, SR item list, passive taxonomy, champion-data assessment
- B. Wiki methodology, stat gold values, per-item oracle, passive-valuation survey
- C. itemize.lol UI study, design tokens, proposed screens

**Gate 1 — orchestrator:** freeze the contracts in `docs/SPEC.md`: stat-key
vocabulary, effect-type schema, scenario schema, champion-profile schema,
engine API, app-data file formats.

**Wave 2 — build (parallel)**
- D. Repo scaffold + pipeline + layer-1 engine, tested against the wiki oracle
- E1–E4. Passive encodings, split by item class (AD/crit/on-hit · AP/mana ·
  tank/bruiser · support/boots/lethality/starter), each with worked examples
- F. Champion profile generator + rotation model + overrides
- G. Front end against the frozen engine API (mock data until D lands)

**Gate 2 — orchestrator:** integration; reconcile encodings with the engine.

**Wave 3 — verification (parallel)**
- H. Independent audit of passive values: outliers, double counting, a sample
  recomputed by hand
- I. Champion sanity suite (Karthus vs Anivia ultimate haste; manaless
  champions; AP vs AD carries; tanks) and end-to-end browser tests
- J. Deploy packaging: production build, nginx vhost, Dockerfile, runbook

**Gate 3:** production build verified in a real browser, then deploy.

## 6. Deployment — `lol.stragas.com`

All `*.stragas.com` sites run on one Hetzner host (`<your-server>`) behind a
single nginx, one vhost and one certbot certificate per subdomain (same pattern
as the other subdomains). DNS for `lol` is live and
the deploy machine reaches the server over SSH.

The app is static files, so the deployment is:

1. Build locally, `rsync` `dist/` to `/var/www/lol.stragas.com/`
2. Add `/etc/nginx/sites-available/lol.stragas.com` (HTTP-only block first),
   symlink into `sites-enabled/`, `nginx -t`, reload
3. `certbot --nginx -d lol.stragas.com --redirect`
4. Replace with the final vhost (SPA fallback, long-lived cache for hashed
   assets, security headers), `nginx -t`, reload
5. Verify from outside; confirm the other sites on the host still
   answer as before

Only files for this subdomain are added. Existing vhosts are not edited, and
nothing else is started on ports 80/443.

## 7. Risks and how they're handled

| Risk | Mitigation |
|---|---|
| Passive values are partly subjective | grades, visible formulas, user-adjustable assumptions, "A+B only" filter |
| ~100+ passives to hand-encode, error-prone | typed schema, schema validation, independent audit agent, wiki text diffing |
| Champion ability data is messy | generated profile + override file + sanity suite; unparsed champions fall back to class archetype and are flagged in the UI |
| Patch churn | pipeline detects changed/unencoded passives and fails loudly |
| Source data lagging the live patch | per-source patch recorded in a manifest and shown in the footer |
| False precision | values shown as ranges across scenario presets where they swing widely |
