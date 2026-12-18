# Match analysis — feature contract (2026-12-05)

User request: "like op.gg, analyse games: take the game's stats and say exactly how much the items brought, with
values like magic damage, damage mitigated, damage healed". Research: `docs/research/riot-api.md`, fixtures in
`data/fixtures/riot/` (two games on 16.16, one on 15.14 — real players' data: never copy fixtures into
`apps/web/public` or any deployed path).

## 0. What is measured and what is modelled (must be visible in the UI)

Riot's API gives per-player **totals** (damage to champions by type, damage taken by type, `damageSelfMitigated`,
`totalHeal`, heals and shields on teammates, CC time), **per-minute** cumulative damage dealt/taken by type and
the champion's actual stats, and **item purchase events**. It attributes damage to items only for eight item
actives, and only inside death-recap windows. Therefore:

- **Measured** (Riot's numbers): every total, per-minute curve, item ownership times, item-active damage seen in
  kill breakdowns (a lower bound, labelled as such).
- **Estimated** (our model): each item's share of those totals. The estimate distributes the *measured* totals —
  it never invents damage the player did not deal. Every estimated number carries the label "estimate" and its
  method is one click away.

## 1. Backend — `apps/api` (new, Node 26, no framework, no runtime dependencies unless justified)

- Holds the Riot API key (`RIOT_API_KEY` from `/etc/lol-gold-value/riot.env`, never logged, never sent to the
  browser). Listens on `127.0.0.1:3300`; nginx proxies `/api/` to it on lol.stragas.com.
- Endpoints (JSON):
  - `GET /api/account/:platform/:gameName/:tagLine` → `{ puuid, gameName, tagLine, platform }`
  - `GET /api/matches/:platform/:puuid?start&count&queue` → `{ ids: string[] }` (Summoner's Rift queues only:
    400, 420, 430, 440, 480, 490; never custom games)
  - `GET /api/match/:matchId` → `{ match, timeline, fetchedAt }` (routing host derived from the id prefix)
  - `GET /api/health` → `{ ok, keyConfigured, keyType, rateLimit }` (no secrets)
  - Additive extensions (implemented in `apps/api`; the four endpoints above are unchanged):
    - `GET /api/match/:matchId/summary` → `{ matchId, gameVersion, queueId, gameCreation, gameDuration,
      participants: [{ participantId, puuid, riotIdGameName, riotIdTagline, championName, championId, teamId,
      win, kills, deaths, assists, totalMinionsKilled, neutralMinionsKilled, item0..item6,
      totalDamageDealtToChampions, totalDamageTaken, goldEarned }] }` — for the games list (~2 kB gzipped instead
      of ~120 kB). Built from the cached match detail only: never fetches the timeline; the timeline is fetched
      lazily by the full `/api/match/:matchId`. Missing numbers are 0, missing strings "". Same validation,
      caching (match detail on disk, `Cache-Control: private, max-age=2592000, immutable`), auth and rate limits.
    - `GET /api/match/:matchId?timeline=0` → same shape with `timeline: null` (match detail only).
    - `GET /api/login` → `{ ok: true, accessMode }`. In private mode the data endpoints answer 401 with
      `WWW-Authenticate: X-Basic …` (browsers show no login dialog, so the page can render its "private beta"
      state); `/api/login` sends the real `Basic` challenge, so linking or navigating to it signs the owner in
      and the browser then sends the credentials to every `/api/` URL.
    - `/api/health` also returns `keyStatus` (`missing | unknown | ok | rejected`) and `accessMode`; it is
      public in both access modes.
    - Responses carry `X-Cache: hit | miss | shared` on data endpoints.
    - Error codes: 400 `bad_request`; 401 `unauthorized`; 404 `not_found` / `account_not_found` /
      `match_not_found`; 405 `method_not_allowed`; 422 `unsupported_queue` (match is not one of the Summoner's
      Rift queues above; never stored); 429 `riot_busy` / `client_rate_limited` (with `Retry-After` seconds);
      502 `upstream_error`; 503 `key_missing` / `key_rejected` (from nginx when the service is down:
      `api_unavailable`); 504 `upstream_timeout`.
    - `platform` in responses is the lowercase platform id (`euw1`); requests accept any case.
- Caching: match + timeline are immutable → stored gzipped on disk (`/var/lib/lol-gold-value/matches/`),
  served from cache forever after the first fetch, with a purge command and a configurable retention (default
  30 days) so data can be deleted on request or when API access ends. Account and match-id lists: short in-memory
  TTL (account 1 h, ids 2 min).
- Rate limiting: a token bucket per regional host honouring the key's limits (configurable; defaults for a
  development key are conservative), queueing with a timeout, correct handling of 429 (`Retry-After`,
  `X-Rate-Limit-Type`), plus a per-client-IP limit so one visitor cannot exhaust the key.
- Errors as `{ error: { code, message } }` with sensible statuses (404 unknown Riot ID, 429 busy, 503 key missing
  or expired — a development key expires every 24 h).
- **Access gate**: while the key is a development key, Riot forbids public use. `ACCESS_MODE=private` (default)
  requires HTTP basic auth on `/api/` (credentials from the env file); `ACCESS_MODE=public` only once a production
  key is approved. The static site stays public; the match pages show a friendly "private beta" state when the
  API answers 401.
- Deliverables: systemd unit, nginx `location /api/` snippet for the existing vhost, env-file template, a
  `deploy/api.md` runbook; tests with a mocked Riot API (no network in tests).

## 2. Engine — `analyzeMatch` (packages/engine, browser-safe, pure)

```ts
analyzeMatch(input: { match: RiotMatch; timeline: RiotTimeline; participantId: number }, opts?: { tunables? }): MatchAnalysis
```
- Item ownership from timeline events: purchases, sells, undos, destroys (incl. components consumed by a combine),
  transforms; reconcile with the end-of-game `item0..6` and report discrepancies. Output intervals per item
  (`from`, `to` in ms; an item can be owned more than once).
- Per minute (frames are 60 s): the player's actual `championStats` (AP, AD, armor, MR, haste, pens, vamp …),
  level, owned items, and the enemy team's average armor/MR and pens from their own `championStats` (the real
  "dummy").
- **Damage attribution** per minute and damage type: the measured delta of damage to champions is split between
  "base & kit", each owned item's stats, and each owned item's passives, using the engine's existing attribution
  (secant + synergy rescale over the build actually owned at that minute, rotation at the actual level and stats,
  target = the real enemy average). Shares sum to the measured delta exactly. Item-active damage seen in kill
  breakdowns is reported separately as measured.
- **Mitigation**: prevented damage from armor and MR per minute = taken × (resist-based factor) using the
  player's actual resists and the enemies' pens; attributed to items by their share of the resist (stat block +
  passive grants), the rest to base/level/runes. Shields, damage reduction and lifeline effects from item models
  are added as estimates. Riot's `damageSelfMitigated` total is shown alongside with the difference explained
  (its exact definition is undocumented).
- **Healing**: `totalHeal` (total only) is split into item vamp (life steal / omnivamp × attributed damage
  while owned), item heal effects, and "kit, runes, potions, other" (the remainder, never negative; if the model
  exceeds the measured total, scale down and warn). Heals and shields on teammates likewise for support items.
- **Patch**: if the match's `gameVersion` differs from the site's data patch, use current item data, warn, and
  mark items that no longer exist or changed (by text hash) as "not modelled for this patch".
- Output: per item `{ itemId, name, owned: {from,to}[], cost, damage: {physical, magic, true}, mitigated:
  {armor, mr, other}, healing, shielding, measuredActiveDamage?, goldValue (the item's valuation over the time
  owned, for comparison), confidence, steps }`, per-minute series for charts, the measured totals and a
  reconciliation block ("measured magic damage 18,240 = items 9,120 + base & kit 9,120"), warnings.
- Tests on the fixtures: shares sum to measured totals exactly; ownership intervals match purchase events;
  mitigation non-negative; an item never gets damage before it is bought or after it is sold; patch-mismatch
  warnings; performance < 200 ms per analysis.

### 2.1 As shipped in the engine (2026-12-05)

Types: `packages/engine/src/match-types.ts`, exported from the engine's index (`import type { MatchAnalysis, RiotMatch,
RiotTimeline, … } from '…/packages/engine/src/index.ts'`). `RiotMatch` / `RiotTimeline` are the subset of Riot's DTOs the
engine reads; every number is optional (Riot omits zeros). Signature as written:
`engine.analyzeMatch({ match, timeline, participantId }, opts?: { tunables?, patchItems? })`. Implementation:
`packages/engine/src/match.ts` (browser-safe, no Node APIs).

Additions to the contract (all additive):
- `MatchItemContribution.ownedMs`; `confidence` is `'estimate' | 'stats-only' | 'not-modelled'` (`notModelled` says why).
- `MatchAnalysis`: `gamePatch`, `dataPatch`, `patchMismatch`, `durationMs`, `baseAndKit`, `measured` (the totals,
  incl. `healFromMapSources` and `itemActiveDamage`), `modelMitigation`, `reconciliation[]` (`quantity`, `measured`,
  `items`, `baseAndKit`, `text`), `perMinute[]` (per frame window: level, items, actual and model stats, enemy
  average, measured dealt/taken by type, `itemDamage`, `base`, `itemMitigated`, `baseMitigated`), `statCheck[]` (actual
  championStats vs the engine's sheet over the game), `inventoryCheck` (replay vs end-of-game slots), `warnings`.
- `opts.patchItems`: the match patch's item list `{ id, textHash }[]`, if a caller has it; items whose text hash differs
  from the site's data are marked not modelled. Without it only items missing from the site's data are detected.

Method:
- **Pieces.** The game is cut at every frame (60 s), item change, level-up and skill point. A frame window's measured
  delta (damage to champions by type, damage taken by type) is spread over its pieces by duration.
- **Stat sheet: actual stats, our attribution.** Riot's `championStats` are totals that cannot be split by item, so the
  fight model runs on the engine's sheet of the items owned (stat blocks + passive grants, the valuation's code)
  **plus a residual bag** = Riot's totals − the engine's sheet at the nearest frame of the same state (runes, stat
  shards, champion passives, stacking items beyond the model's average, buffs). The rotation therefore sees the
  player's actual AD, AP, resistances, health, bonus attack speed, penetration and vamp; the residual is credited to
  base & kit. Riot's `attackSpeed` is 100 + bonus attack speed %. Riot reported `abilityHaste` as 0 for every player in
  every fixture; when that is so, the engine's own haste is used (with a warning). Crit chance is not reported: the
  engine's sheet decides it. Level and ability ranks are the player's actual ones (LEVEL_UP / SKILL_LEVEL_UP events;
  levels above 18 are read as 18).
- **Target**: the enemy team's average armor, magic resist and maximum health from their `championStats` (average of
  the window's two frames).
- **Damage**: each stat's claim = what the piece's model damage of each type loses without all of that stat (secant),
  scaled per type so the stats claim exactly the joint gain over the bare champion (the build rule, D1). An item gets
  its stat block's and passive grants' part of each stat's claim, plus its passives' own modelled damage (procs,
  amplifiers, penetration, cooldown refunds: `evaluateEffect`'s ΔO, typed by the effect). The item fractions of each
  damage type are applied to the piece's measured damage (scaled down to 100% if they ever exceed it, with a warning);
  base & kit is the rest, so every piece, minute and the game sum to Riot's numbers exactly.
- **Mitigation**: armor: physical damage taken × max(0, effective armor) ÷ 100, effective armor = the player's actual
  armor after the enemies' average flat and percent penetration (magic resist likewise); shared by each item's part of
  the actual resistance (stat block + grants). `other`: the item models' own shields (absorbed health per fight) and
  damage reduction (taken × q ÷ (1 − q)), one fight every `fightInterval` (90 s), at most the damage taken.
  `damageSelfMitigated` is shown next to it with the definition caveat.
- **Healing**: the items' life steal × the player's physical damage to every unit × the attack share of physical damage
  in the model, + omnivamp × all damage dealt, + physical vamp × physical damage, + heal effects per fight; heals and
  shields on teammates from item effects (Moonstone through the kit's healing). Riot's `HealFromMapSources` is taken off
  first. Where the model exceeds a measured total it is scaled down to fit (warning); remainders are never negative.
- **Inventory**: purchases, sells, destroys (components consumed at a combine stop then), undos (an undone purchase is
  erased and the components it consumed come back; an undone sale restores the item), transforms (a destroyed item with a
  transformation, or the free upgrade it ends the game as, continues as that item when nothing is bought at the same
  moment; an item destroyed without a purchase that has such a successor - the support quest item - was owned from the
  start). End-of-game `item0..6` are compared; a free upgrade without an event (tier-3 boots) is noted, not counted as a
  discrepancy. Consumables and trinkets are left out of the item table.
- **Measured actives**: `victimDamageReceived` entries of enemy deaths whose source is the player and whose `spellName`
  is `NNNNactive` / `NNNN_active` / `itemknightsvow` / `itemredemption`; a Tiamat active fired from a Hydra is credited
  to the owned item built from it. Lower bound (pre-death windows only).
- **Gold value**: the model value of the item in the build it sat in, not weighted by time owned: `valueItem` for the
  champion at the bruiser stage whose gold is nearest the gold in items at that moment; when that stage changed while
  the item was owned, the average across those stages (weighted by how long each lasted). An item owned for 2.5 minutes
  shows its full value in that build, not a share of it.
- **Runes** (2026-12-05, docs/SPEC-runes.md §2.1): the participant's page from `perks`; rune and shard stats are on
  the engine's sheet (out of the residual) and credited to the rune like an item's stats, rune effects like item
  passives; where runes.json says what a `var1..3` means, the measured value replaces the estimate
  (`MatchAnalysis.runes[].basis`). Items + runes + base & kit = the measured totals, every minute.
- **Speed**: 5-15 ms per analysis once the engine's presets are cached; the first analysis on a fresh engine also builds
  those (about 150-250 ms, shared with the rest of the site).

## 3. Web — `/match` (apps/web)

- `/match`: Riot ID search (`Name#TAG`, platform selector EUW default, remembered locally), recent games list
  (champion, result, KDA, queue, date, duration, final items) — infinite "load more".
- `/match/:matchId?p=<participantId>`: op.gg-style overview of all 10 players (measured: KDA, damage to champions,
  damage taken, gold, CS, items), select a player →
  - **Items tab** (the point of the feature): one row per item with owned time span, estimated damage by type,
    mitigation, healing/shielding, gold value in the build it sat in vs cost, measured active damage where
    available; bars that sum to the measured totals; "estimate" labels and a method popover.
  - **Timeline tab**: per-minute charts of damage dealt by type with item purchase markers, actual stats over time.
  - **Totals tab**: measured numbers and the reconciliation block.
- States: private beta (401), key expired (503), unknown Riot ID, no Summoner's Rift games, Riot busy (429 with
  retry), match on an old patch (banner).
- Same quality bar as the rest of the site; CSP unchanged (`connect-src 'self'` already covers `/api`).
