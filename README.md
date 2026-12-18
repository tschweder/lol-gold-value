# Gold Value

**A League of Legends gold-efficiency tool that also prices item passives, and weighs every item for the champion you play.**

Live: **https://lol.stragas.com** (beta, patch 16.23.1)

The usual gold-efficiency table (the League wiki's) only counts raw stats: an item is "worth" what its AD, AP or
armor would cost at basic-item prices. That ignores the passives, which are often why you buy the item, and it
treats every champion the same, even though ability haste on an ultimate means something very different on
Karthus than on Anivia. Gold Value reproduces the wiki table exactly, then adds:

- a gold value for **every item passive** (on-hit damage, shields, heals, slows, stacking effects, …), derived
  from a written model per item rather than a guess, and
- a **champion fit**: each stat and effect is re-weighted for a chosen champion's kit, level, target and fight length.

![Workbench: an Ahri build valued item by item](docs/screenshots/workbench-champion.png)

| Items table | Guide |
|---|---|
| ![All 216 items ranked by efficiency, passives included](docs/screenshots/items.png) | ![Guide page](docs/screenshots/guide.png) |

## Features

- **Items**: all 216 Summoner's Rift items, sortable by efficiency with stats and passives split visually; search by
  name, nickname or stat; class filters; par line = median of the item class.
- **Workbench**: pick a champion, build up to six items, choose level and target (squishy / bruiser / tank) and see
  the total gold value, per-item value and efficiency against par. Tabs for **Damage** (combo and DPS against the
  target, including runes and smite), **Stats** and **Next item** (ranks every purchasable item as the next buy).
- **Expert mode** shows how each number was derived (trigger counts, scaling, mitigation, fit factors).
- **Shareable state**: the whole workbench lives in the URL.
- **Matches** (private beta): look up a Riot ID, open a recent game and replay the builds with the same valuation.
  Backed by a small API that holds the Riot key server-side.
- **CLI** for the same engine:
  ```
  node packages/engine/cli.ts item "Kraken Slayer" --champion Jinx --scenario mid-bruiser
  node packages/engine/cli.ts next "Kraken Slayer" --champion Jinx --class legendary
  ```

## How it is built

```
CommunityDragon game bins ─┐
Data Dragon               ─┼─► packages/pipeline ──► data/generated/*.json ──┐
League wiki (oracle only) ─┘   (fetch, parse, validate)                      │
                                                                             ▼
packages/models   one hand-written ItemModel per item (216) ─────────► packages/engine  (pure TS, no deps)
packages/kits     173 champion kits (abilities, ratios, CC)  ──────────►   valueItem / valueBuild /
packages/runes, packages/monsters                           ──────────►   rankNextItems / damage sim
                                                                             │
                                                 apps/web (React + Vite) ◄───┤ static site, 393 pre-rendered route shells
                                                 apps/api (Node, no deps) ◄──┘ Riot Match-V5 proxy + cache
```

| Part | What it does |
|---|---|
| `packages/engine` | Valuation engine: stat prices, effect models, champion fit, rotation/damage simulation. Pure TypeScript, browser-safe, zero runtime dependencies. |
| `packages/models` | 216 item models (`src/items/<id>-<name>.ts`): each passive encoded as triggers, scaling and outcome, with the source text hash so a patch change is detected. |
| `packages/pipeline` | Turns the raw game data into `data/generated/` and validates it (unknown stats, items without a model, changed passive text). |
| `packages/kits`, `runes`, `monsters` | Champion kits, rune pages and jungle monsters generated from game data and cross-checked against the wiki. |
| `apps/web` | The site: React 18, React Router, Vite. Strict CSP, no inline scripts, no third-party requests. |
| `apps/api` | Match API: Node's built-in `http`, scrypt basic auth, per-region rate limiting following Riot's limits, disk cache with retention. |
| `docs/` | The engineering trail: plan, frozen spec (`SPEC*.md`), research notes, audit reports and backlogs. |

Item data comes from CommunityDragon (the game's own files); the wiki is used only as a test oracle: the stats-only
efficiency of every item must match the wiki's table.

**Tech:** TypeScript (Node 24+ runs the `.ts` files directly, no build step for the engine), React 18, Vite,
Vitest, `node:test`, Playwright for end-to-end checks, nginx + systemd on a single Linux server.

## Running it locally

Requirements: Node.js 24+ (the API wants 26+ for its `engines` field; the tests run on 24 too).

```sh
npm install                 # root workspace: engine, models, pipeline, kits, runes, monsters
npm test                    # engine, pipeline and model tests

cd apps/web
npm install
npm run dev                 # http://localhost:5173
npm run build               # static site in apps/web/dist
```

The web app runs entirely in the browser; no keys are needed. Only the Matches page needs the API.

### Match API (optional)

The API needs **your own Riot API key** from https://developer.riotgames.com. Copy the example env file and fill it in:

```sh
cp apps/api/.env.example apps/api/.env      # set RIOT_API_KEY, and a password hash for private mode
node apps/api/src/cli.ts hash-password      # prints the scrypt hash for BASIC_AUTH_PASS_HASH
cd apps/api && set -a && . ./.env && set +a && npm start
```

Riot's policy: a development or personal key may only be used privately, which is why the API refuses
`ACCESS_MODE=public` unless the key type is `production`. The production setup (systemd unit, nginx location,
key rotation) is documented in [`deploy/api.md`](deploy/api.md).

## Tests

| Command | Result (Dec 2026) |
|---|---|
| `npm test` (root, Vitest) | **372 tests passing** in 19 files: valuation formulas, every item model, the wiki oracle, pipeline validation, damage/rotation simulation |
| `cd apps/api && npm test` (`node:test`) | **65 tests passing**: routing and validation, caching and request coalescing, rate limits, retention, auth, secret redaction, an end-to-end run of the real process against a mock Riot server |
| `npm run typecheck` | strict `tsc --noEmit`, clean |
| `cd apps/web && npm run build` | type-checks, builds, pre-renders 393 route shells + sitemap, and fails if any test fixture leaks into the bundle |
| `cd apps/web && npm run e2e` | Playwright flows against a preview build (needs a Playwright install; set `PLAYWRIGHT_NODE_PATH` to its `node_modules`) |

The API tests use three real public Match-V5 games as fixtures (`data/fixtures/riot/`), with player names and ids
replaced by pseudonyms.

## Data and patch updates

`npm run data:update -- --refetch` downloads a fresh snapshot of the game data into `data/raw/` (not committed,
except the small Data Dragon files the tests read), rebuilds everything and validates it. More detail on the
pipeline, the engine API and the patch workflow is in [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md).

## Status

Beta, live since December 2026 on patch 16.23.1. The valuation is a model, not match statistics: the Guide page on
the site lists the known limitations. Open findings are tracked in `docs/audit-report.md`, `docs/release-fixlist.md`
and `docs/wave3-backlog.md`. The Matches page is private until the project has a Riot production key.

The project was planned and specified by me and built with AI coding agents (Claude Code) working against the
written contract in `docs/SPEC.md`; the spec, research notes and audit reports in `docs/` show that process.

## License

Code: MIT (see [LICENSE](LICENSE)). Game data and icons © Riot Games, used under Riot's
[Legal Jibber Jabber](https://www.riotgames.com/en/legal) policy. Wiki excerpts in `data/reference/` are from the
League of Legends Wiki (CC BY-SA 3.0) and are used as a test oracle only.

Gold Value isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially
involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or
registered trademarks of Riot Games, Inc.
