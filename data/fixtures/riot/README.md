# Riot Match-V5 sample fixtures

Real `GET /lol/match/v5/matches/{matchId}` (MatchDto) and `GET /lol/match/v5/matches/{matchId}/timeline`
(TimelineDto) responses, collected 2026-12-05 from public datasets. None of them come from our own API key.
The JSON is the Riot DTO exactly as it appears in the source record, re-serialised with 1-space
indent (`scripts/research-riot/extract_fixtures.py`). No fields were added, removed or renamed. For this public repository the player identities were
pseudonymised: `riotIdGameName` is `G<game> Player <n>`, `riotIdTagline` is `TEST`, and `puuid` / `summonerId`
are replaced by fixed fake ids of the right length (consistently in match and timeline files).

| File pair | Patch (`info.gameVersion`) | Queue | Map | Duration | Played (UTC, from `gameCreation`) | Source |
|---|---|---|---|---|---|---|
| `NA1_5625991781.{match,timeline}.json` | 16.16.804.9184 | 420 Ranked Solo/Duo | 11 Summoner's Rift | 2207 s (36:47) | 2026-08-22 | A |
| `NA1_5620153301.{match,timeline}.json` | 16.16.804.9184 | 420 Ranked Solo/Duo | 11 Summoner's Rift | 2061 s (34:21) | 2026-08-12 | A |
| `NA1_5327776887.{match,timeline}.json` | 15.14.695.3589 | 420 Ranked Solo/Duo | 11 Summoner's Rift | 966 s (16:06, surrender; `gameEndedInSurrender: true`, not early) | 2025-07-18 | B |

How far behind: Data Dragon's newest version on 2026-12-05 is **16.23.1**
(`https://ddragon.leagueoflegends.com/api/versions.json`). The 16.16 games are **7 patches behind**. Source A
was last modified 2026-08-27 and holds nothing newer than 16.16. The 15.14 game is a full season older.

Why these games: they are long, normal-ending games (`endOfGameResult: GameComplete`), and their
CHAMPION_KILL damage breakdowns include item-named entries (see `docs/research/riot-api.md` §3):
- `NA1_5625991781`: Tiamat (`3077active`), Ravenous Hydra (`3074active`), Hextech Rocketbelt (`3152active`),
  Stridebreaker (`6631active`), Profane Hydra (`6698active`).
- `NA1_5620153301`: support items Knight's Vow (`itemknightsvow`) and Redemption (`itemredemption`), plus
  `3152active`, `3077active` and `6698active`. Soraka/Thresh have non-zero heal/shield-on-teammate stats.
- `NA1_5327776887`: the only MIT-licensed pair. It is short and has no item-named entries, so use it where
  a clear licence matters more than coverage.

## Sources

**A. Hugging Face dataset `pocketcookies/leagueoflegends`**
- Page: https://huggingface.co/datasets/pocketcookies/leagueoflegends
- File: https://huggingface.co/datasets/pocketcookies/leagueoflegends/resolve/main/matches.jsonl.gz
  (16.5 GB gzip, about 229k rows; each line is `{"match": MatchDto, "timeline": TimelineDto, "stratum": "high"}`).
  We read the first 200 MB with an HTTP range request: 2,771 games, all NA1, queue 420, patches 16.1–16.16.
- **Licence: none stated.** The dataset has no card or README, and the HF API reports no licence tag.
  Treat these files as test fixtures for internal development only. Do not redistribute them.

**B. Hugging Face dataset `tryascentgg/lol-matches-15.2`**
- Page: https://huggingface.co/datasets/tryascentgg/lol-matches-15.2
- File: https://huggingface.co/datasets/tryascentgg/lol-matches-15.2/resolve/main/data/batch-20250822-013351.jsonl
  (each line is `{"matchId", "platform", "region", "tier", "division", "hasTimeline", "match", "timeline"}`).
- **Licence: MIT** (the dataset card's front-matter says `license: mit`). The card says "season 15.2", but the
  records we read are patches 15.13/15.14.

## Caveats
- These are real players' public match records. They contain PUUIDs and Riot IDs (`riotIdGameName`,
  `riotIdTagline`). Do not show them in the product, and scrub them if a fixture is ever published.
- Both datasets are third-party copies of Riot API output. Their integrity cannot be proven, but the
  shape matches the riotapi-schema OpenAPI spec (see riot-api.md). In every pair the final timeline frame's
  `damageStats` equals the match-detail damage totals, e.g. Darius in `NA1_5620153301`:
  19,293 / 14,683 / 92 / 4,517.
- Riot's API Terms (section "Termination") require deleting stored Game Information if API access ends.
  They also say Riot passes on GDPR deletion requests. Keep the fixture set small, and be ready to
  remove a record.

SHA-256 (as written):
```
f56deda82073344f118ba8bc30ffaad6156d2f82b8f4ba25deff9999ce29b3e6  NA1_5625991781.match.json
d79647cb173b9608f4ee8acc6ae01caf5fbffff7b855ace7e603506864ac6582  NA1_5625991781.timeline.json
f14e34a2e39a2fe567e572801502898db29cbf7b2761645f82981344f6f2634b  NA1_5620153301.match.json
18f8f72049357d6bfbb5b0166d52ca4ccde96f5f9d6cdacc62a3e868d4e04a05  NA1_5620153301.timeline.json
d816250da7b83591d88d3daf3d942f3b2f1f35617751df3f88ecc6191e14f9fc  NA1_5327776887.match.json
83536b8b64eedab99090e0601f9d3c2f56e17edbb31bff1b45092f12cfddebdb  NA1_5327776887.timeline.json
```
