# Riot API research: per-game item contribution ("match analysis")

Researched 2026-12-05 for the planned op.gg-style feature: enter a Riot ID, pick a recent game, see what
each built item contributed. Every claim below cites a page or file fetched during this session. Claims
marked **observed** come from real match/timeline JSON (2,771 ranked games on patches 16.1–16.16) and are
not in Riot's documentation. **Unverified** marks what could not be confirmed.

### Sources fetched (2026-12-05)
| Ref | What | URL |
|---|---|---|
| [P-match] | Official Match-V5 reference (the portal serves it as JSON `{"html": …}`, no JS needed) | https://developer.riotgames.com/api-details/match-v5 |
| [P-acct] | Official Account-V1 reference | https://developer.riotgames.com/api-details/account-v1 |
| [P-lol] | LoL docs: policy, Riot ID, routing values, game constants | https://developer.riotgames.com/docs/lol |
| [P-portal] | Developer Portal docs: key types, rate limits, response codes | https://developer.riotgames.com/docs/portal |
| [P-pol] | General Policies ("LAST UPDATED: MAY 29, 2025") | https://developer.riotgames.com/policies/general |
| [P-terms] | API Terms & Conditions ("LAST UPDATED: DECEMBER 9, 2013") | https://developer.riotgames.com/terms |
| [P-faq] | Developer FAQ | https://developer.riotgames.com/docs/faqs |
| [SUP] | Riot developer support-site articles (Zendesk API). "League of Legends" updated 2026-11-26, "General Policies" 2026-10-03, "Developer Portal Overview" 2024-05-30. Their content matches the portal pages. | https://support-developer.riotgames.com/api/v2/help_center/articles/search.json?query=rate%20limit |
| [LJJ] | Riot "Legal Jibber Jabber" | https://www.riotgames.com/en/legal |
| [Q] | queues.json (game constants) | https://static.developer.riotgames.com/docs/lol/queues.json |
| [SCHEMA] | riotapi-schema OpenAPI 3.0 (gh-pages deploy of 2026-10-24) plus `missing.json` (DTOs the official docs lack) | https://www.mingweisamuel.com/riotapi-schema/openapi-3.0.0.json |
| [RIVEN] | Riven (Rust client), `consts/route.rs`, `req/rate_limit*.rs`, branch `v/2.x.x` | https://github.com/MingweiSamuel/Riven |
| [DATA-A] | 2,771 real match + timeline pairs (NA1, queue 420, 16.1–16.16) | https://huggingface.co/datasets/pocketcookies/leagueoflegends |
| [DATA-B] | MIT-licensed match + timeline pairs (15.13/15.14) | https://huggingface.co/datasets/tryascentgg/lol-matches-15.2 |
| [OPGG] | op.gg profile and expanded game, opened in headless Chromium | https://op.gg/lol/summoners/kr/Hide%20on%20bush-KR1 |

Saved extracts and analysis output: `scripts/research-riot/out/` (official field list vs. schema, schema
dump, timeline/item analyses). Scripts: `scripts/research-riot/*.py|*.cjs`. Screenshots:
`scripts/research-riot/screens/`.

---

## 1. Endpoints and flow

```
Riot ID "gameName#tagLine"
  │  GET https://{americas|asia|europe}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/{gameName}/{tagLine}
  ▼  → AccountDto { puuid (78 chars), gameName?, tagLine? }
PUUID
  │  GET https://{americas|asia|europe|sea}.api.riotgames.com/lol/match/v5/matches/by-puuid/{puuid}/ids
  │      ?queue=&type=&startTime=&endTime=&start=&count=
  ▼  → List[string] e.g. ["NA1_5625991781", …]
matchId
  ├─ GET https://{region}.api.riotgames.com/lol/match/v5/matches/{matchId}            → MatchDto
  └─ GET https://{region}.api.riotgames.com/lol/match/v5/matches/{matchId}/timeline   → TimelineDto
```

**Account-V1** [P-acct]: "There are three routing values for account-v1; americas, asia, and europe. You can
query for any account in any region. We recommend using the nearest cluster." [SCHEMA] lists the same
three hosts (`x-platforms-available: americas, asia, europe`). `sea` is not one of them. `gameName` and
`tagLine` are path parameters, so URL-encode them (spaces, non-Latin names). Returns 404 when no account
exists ([SCHEMA] `x-nullable-404`). [P-lol] also says the old `summoner-v4 /by-name` endpoints are
deprecated and summoner names are no longer player-facing. Use Riot IDs.

**Match ids by PUUID** [P-match] (official descriptions, quoted):
| Param | Type | Meaning |
|---|---|---|
| `startTime` | long | "Epoch timestamp in seconds. The matchlist started storing timestamps on June 16th, 2021. Any matches played before June 16th, 2021 won't be included in the results if the startTime filter is set." |
| `endTime` | long | "Epoch timestamp in seconds." |
| `queue` | int | Queue id filter, "mutually inclusive of the type filter": a returned id must match both. |
| `type` | string enum | `ranked`, `normal`, `tourney`, `tutorial`. Same "mutually inclusive" rule. |
| `start` | int | "Defaults to 0. Start index." |
| `count` | int | "Defaults to 20. Valid values: 0 to 100." |

Summoner's Rift queue ids from [Q]: 400 Draft Pick, 420 Ranked Solo, 430 Blind Pick, 440 Ranked Flex,
480 "Swiftplay Games", 490 "Normal (Quickplay)", 700 Clash. Others: 450 ARAM, 1700 Arena, 1900 Pick URF.
The list endpoint returns ids only, so showing "recent games" means one match-detail call per game listed
(that is where champion, KDA and items come from).

**Match detail / timeline** [P-match]: `GET /lol/match/v5/matches/{matchId}` and `…/{matchId}/timeline`,
both regional. A missing match returns 404.

**Routing.** [P-match] header text: "The AMERICAS routing value serves NA, BR, LAN and LAS. The ASIA routing
value serves KR and JP. The EUROPE routing value serves EUNE, EUW, ME1, TR and RU. The SEA routing value
serves OCE, SG2, TW2 and VN2." [P-lol] lists the platform hosts (`br1, eun1, euw1, jp1, kr, la1, la2, na1,
oc1, tr1, ru, ph2, sg2, th2, tw2, vn2`.api.riotgames.com) and the regional hosts (`americas, asia, europe,
sea`.api.riotgames.com). [SUP] "League of Legends" (2026-11-26) adds: "TH2 and PH2 servers have been
merged into the SG2 server." [RIVEN] `PlatformRoute::to_regional()` gives the same mapping in code:

| Platform (match-id prefix) | Regional host for match-v5 |
|---|---|
| NA1, BR1, LA1, LA2 (and PBE1) | americas |
| KR, JP1 | asia |
| EUW1, EUN1, TR1, RU, ME1 | europe |
| OC1, SG2, TW2, VN2 (PH2, TH2 now merged into SG2) | sea |

**Match id prefix → routing** (**observed**, not documented): a match id is `{PLATFORM}_{gameId}`. In every
fixture the prefix equals `info.platformId` and the number equals `info.gameId` (e.g. `NA1_5625991781`:
`platformId: "NA1"`, `gameId: 5625991781`). So the server can route any match id with
`prefix → platform → table above`, without knowing the player's region. Account-V1 has no `sea`, so for
OCE/SEA players resolve the Riot ID on `americas/asia/europe` (any works, per [P-acct]) and query match-v5
on `sea`. The user still has to pick a region (or we try the four match hosts): the PUUID is global, but
match history lives on the regional cluster.

Auth: header `X-Riot-Token: <key>` (the portal's "Include API key" note: "Including an API key as a
header param, avoids accidentally copy/pasting your API key in public"). Without a key we observed
`401 {"status":{"message":"Cannot process request apikey or authorization header is empty","status_code":401}}`.
The API also sends `access-control-allow-origin: *` (**observed**), so a browser could call it directly.
Policy forbids shipping the key to browsers anyway (§4).

---

## 2. Match-detail fields relevant to item contribution

"Doc" = on the official reference [P-match]. "Obs-only" = in [SCHEMA] (which adds observed fields) and
present in the 16.16 fixtures, but not on the official page. Per [P-portal], "our APIs return only non-empty
values … Any numeric field that isn't returned can be assumed to be 0", so treat a missing number as 0.

### `info` (MatchDto.info)
| Field | Type | Doc? | Meaning |
|---|---|---|---|
| `gameVersion` | string | Doc | "The first two parts can be used to determine the patch" (e.g. `16.16.804.9184` → 16.16). Use it to load the matching item data. |
| `queueId`, `mapId`, `gameMode`, `gameType` | int/string | Doc | Queue/map/mode constants (SR = map 11). |
| `platformId` | string | Doc | "Platform where the match was played." |
| `gameDuration` | long | Doc | Seconds after patch 11.20 (max `timePlayed`). Before that, ms. |
| `gameCreation`, `gameStartTimestamp`, `gameEndTimestamp` | long | Doc | Unix ms. |
| `endOfGameResult` | string | Doc | e.g. `GameComplete`. |

### `info.participants[]` (ParticipantDto)
All the fields below are Doc unless marked, and all are `int` unless noted. The official page gives a
description only for `totalHeal`/`totalHealsOnTeammates`. The one-line meanings for the rest are ours,
inferred from the field names and the fixture values.

| Group | Field | Meaning |
|---|---|---|
| identity | `participantId` (1–10), `puuid`, `riotIdGameName`, `riotIdTagline`, `championName`, `championId`, `teamId` (100/200), `teamPosition`, `champLevel`, `win` (bool), `timePlayed` (s) | Join keys. `participantId` matches the timeline's ids. |
| items at end | `item0`–`item5` | The six inventory slots at game end (0 = empty). |
| | `item6` | Trinket slot (fixtures: 3340/3363/3364 = Stealth Ward / Farsight / Oracle Lens). |
| | `roleBoundItem` (**Obs-only**) | Fixtures: 1220, 2055, 1208, …. A role-quest item, kept separate from the slots. Meaning not documented. |
| | `itemsPurchased`, `consumablesPurchased` | Counts. |
| damage dealt to champions | `totalDamageDealtToChampions`, `physicalDamageDealtToChampions`, `magicDamageDealtToChampions`, `trueDamageDealtToChampions` | Post-mitigation damage to enemy champions, by type. The three types sum to the total (Darius: 14,683 + 92 + 4,517 = 19,292 ≈ 19,293). |
| damage dealt (all units) | `totalDamageDealt`, `physicalDamageDealt`, `magicDamageDealt`, `trueDamageDealt` | Including minions/monsters/structures. |
| | `damageDealtToBuildings`, `damageDealtToTurrets`, `damageDealtToObjectives`, `damageDealtToEpicMonsters` (**Obs-only**) | Structure/objective damage. |
| | `largestCriticalStrike` | Largest crit. |
| damage taken | `totalDamageTaken`, `physicalDamageTaken`, `magicDamageTaken`, `trueDamageTaken` | Damage received, by type. |
| mitigation | `damageSelfMitigated` | Damage prevented on self. Not documented; presumably armor/MR/shields/reductions. Darius 59,799; Soraka 8,855. |
| healing | `totalHeal` | Doc: "Whenever positive health is applied (… all heals in the game but not things like regeneration), totalHeal is incremented … This includes healing enemies, jungle monsters, yourself, etc". |
| | `totalHealsOnTeammates` | Doc: "… This is post modified, so if you heal someone missing 5 health for 100 you will get +5 totalHealsOnTeammates". |
| | `totalUnitsHealed` | Number of distinct units healed. |
| shielding | `totalDamageShieldedOnTeammates` | Shield value absorbed on allies (no description). |
| crowd control | `timeCCingOthers` (s), `totalTimeCCDealt` (s) | Two different CC-time measures (no description). Thresh: 41 vs 127. |
| casts | `spell1Casts`–`spell4Casts`, `summoner1Casts`, `summoner2Casts`, `summoner1Id`, `summoner2Id` | |
| other | `goldEarned`, `goldSpent`, `kills`, `deaths`, `assists`, `visionScore`, `perks` (runes) | Gold spent is needed to price the build. Runes are needed to separate rune damage from item damage. |
| obs-only flags | `wasAfk`, `PlayerScore0–11` (capitalised) | Present in 16.16 JSON. Not in [SCHEMA] or the docs. |

### `participants[].challenges` (ChallengesDto) — the useful ones
All are Doc unless marked (the official page lists 146 challenge fields, with no descriptions except
`multiKillOneSpell`). The 16.16 fixtures carry 136–137 challenge keys.

| Field | Type | Meaning / observation |
|---|---|---|
| `effectiveHealAndShielding` | float | **Observed** to equal `totalHealsOnTeammates + totalDamageShieldedOnTeammates` (Soraka 28,897 + 2,188 = 31,085 vs 31,086.09; Thresh 325 + 2,832 = 3,157 vs 3,157.70; Darius 0). Ally-only heal + shield. |
| `HealFromMapSources` | double | **Obs-only** ([SCHEMA] has it, the docs don't). Healing from map objects (fruit/fountain?). Subtract it from `totalHeal` before crediting items. |
| `damagePerMinute`, `teamDamagePercentage`, `damageTakenOnTeamPercentage` | float | Share metrics. |
| `enemyChampionImmobilizations` | int | Number of immobilising CC applications on enemies. |
| `legendaryItemUsed` | List[int] | Legendary item ids the player had (Darius: `[3142, 6333, 4401, 3143]`). Order is not purchase order. |
| `legendaryCount`, `fastestLegendary` | int | |
| `saveAllyFromDeath`, `survivedSingleDigitHpCount`, `tookLargeDamageSurvived`, `killedChampTookFullTeamDamageSurvived` | int | Survival counters (could illustrate defensive items, but have no amounts). |
| `abilityUses`, `skillshotsHit`, `skillshotsDodged` | int | |
| `mythicItemUsed` | int | Legacy (mythic items no longer exist). |

**Not available anywhere in match detail:** any per-item number (damage, healing, shielding, mitigation,
active uses), per-source healing, damage blocked by armor vs MR vs shields, lifesteal/omnivamp healing
amounts, and gold value of stats.

---

## 3. Timeline (TimelineDto)

### Structure
- `info.frameInterval` (long, Doc): **60000 ms observed in all 2,771 timelines**. `frames[i].timestamp` is
  about `i × 60000` (e.g. 0, 60025, 120043 …), and the last frame lands at game end (2,061,055 ms in
  `NA1_5620153301`).
- `info.participants[]` = `{participantId, puuid}` (Doc).
- `frames[].participantFrames` = map `"1"`…`"10"` → ParticipantFrameDto (Doc): `championStats`, `damageStats`,
  `currentGold`, `totalGold`, `goldPerSecond`, `level`, `xp`, `minionsKilled`, `jungleMinionsKilled`,
  `position`, `timeEnemySpentControlled`.

**`championStats`** (all int, Doc, no descriptions; same key set in all observed data): `abilityHaste`,
`abilityPower`, `armor`, `armorPen`, `armorPenPercent`, `attackDamage`, `attackSpeed`,
`bonusArmorPenPercent`, `bonusMagicPenPercent`, `ccReduction`, `cooldownReduction`, `health`, `healthMax`,
`healthRegen`, `lifesteal`, `magicPen`, `magicPenPercent`, `magicResist`, `movementSpeed`, `omnivamp`,
`physicalVamp`, `power`, `powerMax`, `powerRegen`, `spellVamp`. Units are **unverified**. Observed:
`attackSpeed: 145` reads as 1.45 or 145% (Darius, late game). `armorPenPercent: 39` reads as a percent.
`health` is current HP at frame time (0 when dead). There is no crit chance, no tenacity separate from
`ccReduction`, no heal/shield power, and no lethality field (`armorPen` is probably flat/lethality-derived,
unverified). These are **total** stats (base + level + items + runes + buffs), sampled once a minute. They
cannot be split by item without our own model.

**`damageStats`** (all int, cumulative since game start): `physicalDamageDone`, `magicDamageDone`,
`trueDamageDone`, `totalDamageDone`, the same four `…ToChampions`, and `physicalDamageTaken`,
`magicDamageTaken`, `trueDamageTaken`, `totalDamageTaken`. **Observed:** the last frame equals the match
totals exactly (Darius: 19,293 / 14,683 / 92 / 4,517). Frame-to-frame differences therefore give damage by
type per minute, which can be lined up against when items were bought. There is **no** healing,
shielding or self-mitigation per frame.

### Events relevant to items
The official page documents only `timestamp`, `realTimestamp` and `type` on EventsTimeLineDto. Every other
event field is **Obs-only** ([SCHEMA] lists them; `MatchTimelineVictimDamage` is in [SCHEMA]
`missing.json`, i.e. absent from Riot's docs). Counts are from 2,771 games
(`out/analyze_timeline.2771games.txt`):

| type | fields observed | use |
|---|---|---|
| `ITEM_PURCHASED` | `itemId, participantId, timestamp` | Build order and timing. |
| `ITEM_DESTROYED` | same | Components consumed on combine (Darius: `1036` destroyed and `3134` purchased at the same ms 323,080), consumables used, item transformations. |
| `ITEM_SOLD` | same | |
| `ITEM_UNDO` | `beforeId, afterId, goldGain, participantId, timestamp` | Undo of a purchase (`beforeId: 2031, afterId: 0, goldGain: 150`). Replay these to rebuild the inventory. |
| `CHAMPION_KILL` | `killerId, victimId, assistingParticipantIds, bounty, shutdownBounty, killStreakLength, position, timestamp, victimDamageDealt[], victimDamageReceived[], victimTeamfightDamageDealt[], victimTeamfightDamageReceived[]` | Per-death damage breakdowns (below). |
| others | `SKILL_LEVEL_UP, LEVEL_UP, WARD_PLACED, WARD_KILL, BUILDING_KILL, TURRET_PLATE_DESTROYED, ELITE_MONSTER_KILL, CHAMPION_SPECIAL_KILL, DRAGON_SOUL_GIVEN, OBJECTIVE_BOUNTY_PRESTART/FINISH, CHAMPION_TRANSFORM, PAUSE_END, GAME_END` | |

The timeline records no inventory *slot positions*, only buy/sell/destroy/undo. Items swapped between
slots leave no event.

### CHAMPION_KILL damage breakdowns — what an entry looks like
Entry shape (`MatchTimelineVictimDamage`, [SCHEMA]; the same 9 keys in every observed entry):
`basic` (bool), `magicDamage`, `physicalDamage`, `trueDamage` (int), `name` (string), `participantId`
(int), `spellName` (string), `spellSlot` (int), `type` (string: `OTHER` = champion, `MINION`, `MONSTER`,
`TOWER`).

A real kill from `NA1_5620153301.timeline.json` (t = 675,434 ms; Thresh kills Rengar, Kennen assists).
These are 6 of the 11 `victimDamageReceived` entries:
```json
{"basic":false,"magicDamage":0,  "name":"Thresh","participantId":10,"physicalDamage":0, "spellName":"summonerdot","spellSlot":5,"trueDamage":40, "type":"OTHER"}
{"basic":false,"magicDamage":190,"name":"Thresh","participantId":10,"physicalDamage":0, "spellName":"threshq",    "spellSlot":0,"trueDamage":0,  "type":"OTHER"}
{"basic":true, "magicDamage":0,  "name":"Kennen","participantId":8, "physicalDamage":51,"spellName":"kennendoublestrikeproc","spellSlot":1,"trueDamage":0,"type":"OTHER"}
{"basic":false,"magicDamage":76, "name":"Kennen","participantId":8, "physicalDamage":0, "spellName":"3152active", "spellSlot":7,"trueDamage":0,  "type":"OTHER"}
{"basic":false,"magicDamage":107,"name":"Kennen","participantId":8, "physicalDamage":0, "spellName":"",           "spellSlot":-1,"trueDamage":0, "type":"OTHER"}
{"basic":false,"magicDamage":359,"name":"Kennen","participantId":8, "physicalDamage":0, "spellName":"kennenshurikenstorm","spellSlot":3,"trueDamage":0,"type":"OTHER"}
```
Kennen's end-of-game `item1` is 3152 (Hextech Rocketbelt), bought at 612,099 ms. The Rocketbelt active
appears as its own entry: `spellName "3152active"` in `spellSlot 7`.

**Semantics (observed, checked across 40,152 champion entries in 40 games):**
- `victimDamageReceived`: `participantId` and `name` are the **damage source** (an enemy). They agree in 98%
  of entries; the exceptions are almost all `burning` entries.
- `victimDamageDealt`: `name` is the **victim** (the dealer of this damage) in 99% of entries, and
  `participantId` is the **target** (always on the enemy team). In other words, the owner of a dealt
  entry's spell is `event.victimId`, not `entry.participantId`.
- `spellSlot`: 0–3 = Q/W/E/R. 4/5 = summoner spell D/F (`summonerdot` in 4 for Kennen, whose
  `summoner1Id` is 14 Ignite). **6–12 = inventory slot 0–6, i.e. item0…item6.** Checked: for item-named
  entries from kills in a game's final 120 s, the end-of-game `item{spellSlot−6}` equals the id in the
  spell name in **3,248 of 3,276 entries (99.1%)**. The rest are upgrades: `3077active` (Tiamat) fired from
  a Ravenous/Titanic Hydra slot, or an empty inventory after the game ended. 46–49 = turret attacks.
  63–66 / 73–74 = basic-attack variants (`basic: true`).
- The windows behind these lists are not documented. `victimTeamfight…` lists were equal to, or a superset
  of, the plain lists in about 85% of kills (a longer window?). **Unverified.**
- Within one list the same (`participantId`, `spellName`, `spellSlot`) repeats in 68,071 of 158,456 kills, so
  entries are not simple per-spell totals. Treat them as an unordered multiset.

**Are item-sourced damage instances identifiable?** Only **item actives** (plus a few special cases) have
an identifying `spellName`. Every distinct item-identifying name across 2,771 games (16.1–16.16), from
`out/item_damage_entries.2771games.txt`:

| spellName | Item (Data Dragon 16.16) | entries | damage summed (phys / magic / true) |
|---|---|---|---|
| `3152active` | Hextech Rocketbelt | 7,079 | 36 / 591,513 / 1,831 |
| `6631active` | Stridebreaker | 5,323 | 528,527 / 0 / 93 |
| `6698active` | Profane Hydra | 5,153 | 770,094 / 0 / 1,168 |
| `itemknightsvow` | Knight's Vow (redirected damage) | 4,223 | 140,102 / 124,886 / 0 |
| `3077active` | Tiamat cleave (also from Ravenous/Titanic Hydra) | 2,945 | 232,431 / 0 / 57 |
| `3074active` | Ravenous Hydra | 2,426 | 281,888 / 0 / 0 |
| `itemredemption` | Redemption (true damage to enemies) | 886 | 0 / 0 / 226,587 |
| `3513_active` | Eye of the Herald (vs. minion-type Herald) | 66 | 3,787 / 0 / 0 |

Everything else has no item identity:
- **Passive/on-hit item damage is not named.** 745,454 entries have `spellName ""`, with spellSlot −1 (314k),
  0 (282k), 7 (97k) and others. They carry 430k physical, 445k magic and 154k true damage in the 40-game
  subsample alone. Burns and procs (Liandry's, Blackfire Torch, Kraken Slayer, Sunfire, BotRK on-hit,
  Luden's…) must be in there or folded into ability/basic-attack entries, but nothing identifies them.
  Nameless entries never use slots 6 or 8–12, only 7. So slot 7 on a nameless entry is *not* "inventory
  slot 1", and mapping it to items gives nonsense such as Zhonya's Hourglass dealing magic damage
  (`slot_hypothesis.py`, H2 rejected).
- A generic `burning` entry (51,881 entries, slot 0, ~100% true damage) is **not** Elder Dragon (only 1 of
  799 occurrences came after the source team's Elder kill). In a 400-game subsample 61% of its sources were
  junglers and 57% ran Flash+Smite, so it is most likely a Smite or jungle effect. Not an item.
  **Unverified.**
- **Healing, shielding and mitigation never appear in the timeline**, per item or otherwise.

**Coverage:** kill breakdowns only describe the window before a death. Summing each player's
`victimDamageReceived` entries over all kills captures a **median 49.6%** (mean 49.1%) of their
`totalDamageDealtToChampions` (27,000 player-games). Of that captured damage, item-named entries are on
average **0.6%**, and all spellSlot-6–12 entries **1.5%**. So measured item damage is a small, biased
sample: actives only, near deaths only.

---

## 4. Limits and policy

### Key types [P-portal], [SUP], [P-faq]
| Key | How you get it | Expiry | Rate limit (documented) | Public product allowed? |
|---|---|---|---|---|
| Development | Generated automatically when you log in to the portal | "They also deactivate every 24 hours. You'll need to regularly reset yours" | Not stated on the portal pages fetched. [P-terms] (2013) says "A Development Key shall not be permitted to make more than ten (10) network calls every ten (10) seconds". **Current dev-key numbers unverified** (the dashboard needs a login). | No: "You may not maintain a public product with a development API key." |
| Personal | Register a product (no verification needed). Standard APIs only, no Tournaments | not stated | "20 requests every 1 second; 100 requests every 2 minutes", "enforced per region" | **No**: "You may not run your application for public consumption using a personal key … public consumption includes open alpha/beta tests." |
| Production | "Register Project". "Typically requires a working prototype". [P-faq]: needs a verified website with ToS and Privacy Policy | not stated | Starts at "500 requests every 10 seconds; 30,000 requests every 10 minutes", per region. Can be expanded "if the developer is in good standing …" | Yes. One product per key ([P-pol], [P-faq]). |

Rate-limit mechanics [P-portal]: application limits (per key, per region), method limits (per endpoint, per
key, per region) and service limits (shared by everyone). A 429 should be honoured via `Retry-After`. A
429 without `X-Rate-Limit-Type` comes from the underlying service. [RIVEN] reads the headers
`X-App-Rate-Limit`, `X-App-Rate-Limit-Count`, `X-Method-Rate-Limit`, `X-Method-Rate-Limit-Count` and
`X-Rate-Limit-Type`. **Per-method limits for match-v5 and account-v1 are not published** in the pages we
could fetch (they appear on the logged-in dashboard). Unverified.

Cost of one analysis: account lookup (1) + match-id list (1) + match detail (1 per listed game, up to 20
for a list) + timeline (1). A 20-game list costs about 23 calls, which is more than a personal key's 20 per
second. Caching is mandatory.

### Policy requirements for a public site
- **Register the product and get a production key.** [P-pol]: "All products must be registered in, and
  audited by Riot Games through the Developer Portal. Any new features or changes to a product must be
  audited through the product's page in the Developer Portal." So the match-analysis feature itself needs
  to go through the portal. [P-portal]: no public product on development or personal keys.
- **Never expose the key.** [P-pol] "Developer Safety": "Do not include your API key in your code, especially
  if you plan on distributing a binary". Use SSL/HTTPS. One product per production key. [P-portal]: "your key
  will likely end up revoked if it isn't properly secured." [P-terms]: you must keep keys confidential and
  "may not sell, transfer, sublicense or otherwise disclose". A static site cannot call the API itself.
- **Attribution.** [P-pol]: "[Your product] isn't endorsed by Riot Games and doesn't reflect the views or
  opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties.
  Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.",
  posted "in a location that is readily visible to players". **Gold Value already shows this**
  (`apps/web/src/App.tsx`, `RIOT` constant). [LJJ] asks fan projects for a different notice ("… was created
  under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse
  or sponsor this project."). It also says commercial projects are allowed when they comply with the API
  Terms/Policies and use "a currently valid Riot API key that we granted to you specifically for your
  Project". If Riot revokes the key, "you must immediately shut down your Project".
- **Assets.** [P-pol]: use Data Dragon and the Press Kit. Riot logos/trademarks only where unavoidable.
- **Game integrity / use cases** ([P-pol], [P-lol]): no MMR/ELO calculators. Do not de-anonymise players
  ([P-pol]: "cannot de-anonymize players who cannot reasonably be identified from visible information"). No
  information "previously unknown to the player" about a game session. Products "should increase, and not
  decrease the diversity of game decisions" and "should not remove game decisions". Post-game item analysis
  fits [P-lol]'s approved examples ("Training tools that allow players to view their own match histories and
  aggregate stats"). Be careful not to present it as "the one correct build". Custom games: "may not publicly
  display a player's match history from the custom match queue unless the player opts in". Filter out
  queue 0 / custom games.
- **Monetization** ([P-pol]): allowed only for registered, Approved/Acknowledged products. Must keep a free
  tier. Paid content must be "transformative". No betting.
- **Data handling** ([P-terms]): on termination, "delete all of the Game Information in Your possession".
  GDPR: Riot forwards end-user deletion requests "by sharing a list of identifiers". Riot "may … limit … the
  maximum Game Information that may be accessed". No explicit cache-duration rule was found in the fetched
  terms or policies. Caching itself is neither required nor forbidden there. **Unverified** whether newer
  rules exist behind the login.
- **Prohibited uses** ([P-terms], excerpt): violating privacy rights, messaging players using API data,
  reselling or sublicensing API access ("data broker" apps are also banned in [P-lol]), collecting "any
  additional information about the Game or Game users that is not provided Game Information", and charging
  for Game Information without Riot's prior written approval.

---

## 5. Sample data saved
See `data/fixtures/riot/README.md`. In short:
- `NA1_5625991781` and `NA1_5620153301`: match + timeline, **patch 16.16.804.9184**, **queue 420 Ranked Solo**,
  Summoner's Rift, 36:47 and 34:21, played Aug 2026. Source: [DATA-A], **no licence stated**. Includes
  item-named kill-breakdown entries (Rocketbelt, Stridebreaker, Profane/Ravenous Hydra, Tiamat, Knight's
  Vow, Redemption).
- `NA1_5327776887`: match + timeline, **patch 15.14.695.3589**, queue 420, 16:06. Source: [DATA-B], **MIT**.
- The newest live patch is 16.23 (Data Dragon `versions.json`). The 16.16 fixtures are **7 patches behind**.
  Nothing newer was found in a public dataset.

---

## 6. How stat sites present one game
**op.gg** (opened 2026-12-05 in headless Chromium; screenshots `scripts/research-riot/screens/opgg-*.png`).
The profile lists recent games (result, duration, KDA, P/Kill %, CS, rank, badges such as "Late bloomer").
"Show More Detail Games" expands a game into five tabs. Each game has a shareable URL
`…/summoners/kr/Hide%20on%20bush-KR1/matches/<id>`.
- **Overview:** per player OP Score and rank (MVP/ACE/2nd…), KDA with kill participation, **Damage
  (dealt to champions / taken)** as two numbers with bars, a wards column (one number above an "a / b" pair, e.g. "1" over "6 / 1"; labels not shown), CS and CS/min,
  final items and trinket. Team totals for kills, gold and objectives. Hovering the damage bars shows only
  "Damage dealt to Champions 13,660" / "Damage taken 15,000". There is no split by type or by source.
  Hovering an item shows the static item tooltip (stats, active text, cost).
- **OP Score:** per-player score plus an OP-score-over-time line chart.
- **Team analysis:** "Match analysis" donut and bar comparisons for Champion Kills, Gold, Damage, Wards,
  Damage taken, CS. "Timeline": kill/objective feed with a minute axis.
- **Build:** item purchase timeline grouped by minute (0, 4, 5, 7 … min, with stack counts), skill order,
  runes.
- **Etc.:** gold, XP and CS over time per champion.

**op.gg attributes no damage, healing or mitigation to individual items.** Items appear only as icons, a
purchase timeline and static tooltips.

**u.gg, League of Graphs, Mobalytics:** blocked by Cloudflare from this environment ("Sorry, you have been
blocked" / "Performing security verification", HTTP 403). **Not verified.** Nothing is claimed about them.

---

## 7. Item attribution: measured vs. modelled

| Quantity | What the API measures | Item attribution | Verdict |
|---|---|---|---|
| Damage to champions by type (phys/magic/true) | Exact game totals (match). Cumulative per minute (timeline `damageStats`). | None. | **Measured total, modelled split.** |
| Item active damage (Rocketbelt, Stridebreaker, Profane/Ravenous Hydra, Tiamat, Redemption) | Named entries in kill breakdowns, only in pre-death windows (~50% of damage visible). | **Yes**: `spellName` item id plus `spellSlot` 6–12 → item slot. | **Measured lower bound.** Scale up or model the rest. |
| Item passive/on-hit/burn damage (Liandry's, Kraken, Blackfire, Sunfire, BotRK, Luden's, Sheen procs…) | Hidden in nameless (`""`) or ability/basic-attack entries. | No. | **Modelled** (item formula × game context such as hits, fight time, enemy HP/resists). |
| Stat-driven damage (AD/AP/pen/crit/AS from items amplifying abilities) | Total stats per minute (`championStats`). | No. | **Modelled**: marginal contribution of the item's stats, using the engine's per-stat values. |
| Damage taken by type | Exact totals plus per minute. | No. | Input to the model. |
| Damage mitigated | `damageSelfMitigated`, game total only. | No. Armor, MR, shields and reductions are mixed together. | **Modelled**: split by armor/MR from items (`championStats` armor/MR per minute × damage taken by type). |
| Healing on self (lifesteal, omnivamp, item heals) | `totalHeal`, game total, including all sources. `HealFromMapSources` can be subtracted. | No. `lifesteal`/`omnivamp`/`physicalVamp`/`spellVamp` percentages exist per minute. | **Modelled** (vamp% × damage dealt per minute). |
| Healing/shielding allies (Redemption, Moonstone, Mikael's, Locket, Solstice…) | `totalHealsOnTeammates`, `totalDamageShieldedOnTeammates`. `effectiveHealAndShielding` is their sum. | No. Redemption's *damage* is named, its heal is not. | **Modelled share** of a measured total. |
| Knight's Vow redirected damage | `itemknightsvow` entries (kill windows only). | Yes, partially. | Measured lower bound. |
| CC | `timeCCingOthers`, `totalTimeCCDealt`, `enemyChampionImmobilizations`. | No. | Modelled (e.g. Rylai's slows, Stridebreaker). |
| Build order, timing, final slots | ITEM_* events. `item0–6` at end. | Exact per item. | **Measured**: item-active windows and gold-at-time valuations can use it. |
| Gold efficiency of the build | Not in the API. | — | **Our engine** (existing valuation model), keyed to `gameVersion`. |

---

## 8. Recommended architecture constraints
1. **Server-side proxy holding the production key.** The site is static (Vite), so add a small backend
   (e.g. a serverless function) that is the only thing calling `*.api.riotgames.com` with `X-Riot-Token`. The
   key never goes into the bundle, `VITE_*` env vars, or the client. [P-pol] Developer Safety, [P-portal] key
   security. Riot's `access-control-allow-origin: *` makes a client-side call technically possible. Don't.
2. **Expose narrow endpoints only** (`/api/account?riotId=&region=`, `/api/matches?puuid=&region=&count=`,
   `/api/match/:id`, `/api/timeline/:id`). Never forward arbitrary paths: [P-terms] forbids letting third
   parties use our API access, and [P-lol] bans "data broker" apps.
3. **Cache by match id, effectively forever.** A finished match and its timeline do not change. Cache keyed by
   `matchId` (KV/object storage/CDN with long TTL), plus a short-TTL cache for Riot ID → PUUID (minutes to
   hours; Riot IDs can change) and for the match-id list (about 1–5 min). Keep a purge path for GDPR deletion
   lists, and for deleting everything if the key is terminated ([P-terms]).
4. **Rate limiting and queueing:** a per-region token bucket for the app limit. Honour `Retry-After` and
   `X-Rate-Limit-Type` on 429. Per-user throttling. Fetch match details for the list lazily or in small pages
   (default `count` 20, max 100).
5. **Route from the match id:** `prefix → platform → regional host` (table §1). Account lookups use
   americas/asia/europe only.
6. **Patch-aware valuation:** read `info.gameVersion` (first two parts) and load the matching Data Dragon /
   engine data. Items differ across 16.x patches.
7. **Rebuild the inventory over time** by replaying `ITEM_PURCHASED/SOLD/DESTROYED/UNDO`. Use end-of-game
   `item0–6` only to place items into slots (the timeline has no slot moves).
8. **Label numbers honestly:** "measured" (direct API totals and named item actives within kill windows) vs.
   "estimated" (model). Never present a modelled share as Riot data.
9. **Treat timeline event fields as unstable.** Everything except `timestamp/realTimestamp/type` is
   undocumented. Parse defensively (missing = 0/empty, per [P-portal]) and pin fixtures per patch.
10. **Product registration:** submit the feature to the portal before launch ([P-pol]: new features must be
    audited). Keep the existing Riot boilerplate visible. Add a ToS and Privacy Policy page ([P-faq]
    production-key requirement).

---

## 9. Open questions / not verified
- Current **development-key** rate limit (portal pages give none; only the 2013 Terms' "10 calls every 10
  seconds"). Also the **per-method** limits for match-v5 and account-v1.
- Official meanings and units for `championStats` (attackSpeed scale, `armorPen` vs lethality,
  `cooldownReduction` vs `abilityHaste`), `damageSelfMitigated` (do shields count?), `timeCCingOthers` vs
  `totalTimeCCDealt`, `roleBoundItem`, `wasAfk`, `PlayerScore*`.
- The time window behind `victimDamageDealt/Received`, and how the `victimTeamfight…` variants differ.
- Why the same (source, spell, slot) repeats inside one breakdown list (per cast? per window chunk?).
- What the nameless entries with spellSlot −1 / 0 / 7 are (runes? passives? item procs?), and what
  `burning` is (likely Smite-related).
- Whether any newer Riot rule on caching or storage duration exists behind the portal login. None was found
  in the public Terms/Policies.
- u.gg / League of Graphs / Mobalytics single-game views (blocked by Cloudflare here).
- Fixtures are 7 patches old (16.16 vs live 16.23). Re-check field shapes on a live 16.23+ response once we
  have a key.
- Source A has no licence. For anything beyond internal tests, replace with our own API pulls or the MIT
  set.
