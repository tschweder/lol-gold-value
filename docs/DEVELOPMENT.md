# Gold Value

A League of Legends gold-efficiency tool (static web app, patch 16.23.1). It reproduces the wiki's stats-only gold
efficiency table and extends it: every item passive is valued in gold, and every value can be re-evaluated for a
chosen champion.

- Plan: `docs/PLAN.md` · contract: `docs/SPEC.md` · research: `docs/research/`
- Methodology (public page): `packages/engine/docs/model.md` · scenario presets: `packages/engine/docs/scenarios.md`
- Encoding item passives: `packages/models/ENCODING-GUIDE.md`

## Layout

```
packages/engine/     valuation engine: pure TypeScript, zero dependencies, browser-safe (src/), CLI (cli.ts), tests
packages/pipeline/   item pipeline: research inventory -> data/generated, icons, model inputs, validation
packages/models/     one hand-written ItemModel per item (src/items/<id>-<name>.ts) + generated index
packages/kits/       champion kits (separate owner) -> data/generated/champion-kits.json
apps/web/            the web app (standalone; imports the engine from source)
data/raw/            source snapshot (not committed)        data/research/, data/reference/   recon outputs, wiki oracles
data/model/          stat-values.json, scenarios.json       data/generated/                   items.json, models.json, scenarios.json, champion-kits.json
```

## Commands (Node 24+; Node runs the `.ts` files directly)

```
npm install
npm test                 # vitest: engine, pipeline and model tests (acceptance tests of SPEC §9 included)
npm run typecheck        # tsc --noEmit, strict
npm run data:validate    # fails on: items without a model, changed passive text, unknown stat keys; reports stubs as `todo`
npm run data:update      # the whole pipeline (add --offline to skip re-fetching / re-parsing the raw snapshot, --refetch for a new patch)
npm run data:model       # only stat-values.json + scenarios.json (+ docs/scenarios.md)
npm run models:stubs     # create stubs for new items, regenerate packages/models/src/index.ts

node packages/engine/cli.ts item "Kraken Slayer" --champion Jinx --scenario mid-bruiser
node packages/engine/cli.ts champion Karthus
node packages/engine/cli.ts build "Trinity Force" "Sterak's Gage" --champion Riven
node packages/engine/cli.ts next "Kraken Slayer" --champion Jinx --class legendary
node packages/engine/cli.ts rates
```

## Using the engine

```ts
import { createEngine } from '@lolgv/engine';          // packages/engine/src/index.ts

const engine = createEngine({ patch, items, models, kits, statValues, scenarios });
engine.valueItem(6672, { scenario });                            // generic row: wiki stats + passives for reference users
engine.valueItem(6672, { scenario, championId: 'Jinx' });        // champion-adjusted
engine.valueBuild([6672, 3031, 3006], { scenario, championId: 'Jinx' });
engine.rankNextItems([6672], { scenario, championId: 'Jinx' }, { limit: 10 });
engine.championProfile('Karthus', scenario);
engine.tableRows({ scenario });                                  // all 216 items, memoised per context
```

Data files: `data/generated/items.json` (`{ meta, items }`), `data/generated/models.json` (`{ meta, models }`, or
import `packages/models/src/index.ts`), `data/generated/champion-kits.json` (`{ meta, kits }`),
`data/model/stat-values.json` (`{ meta, stats }`; the engine accepts the wrapper or the bare `stats` record),
`data/model/scenarios.json` (`{ meta, scenarios }`, default first; copied to `data/generated/scenarios.json`).
`packages/engine/node/load-data.ts` loads all of it in Node.

## Patch update

1. `npm run data:update -- --refetch` (downloads the new snapshot, rebuilds everything, validates).
2. `data:validate` lists items with no model file, models whose `textHash` no longer matches (passive text changed:
   review the model, then copy the new hash from `items.json`), and unknown stat keys.
3. `npm test`: the wiki oracle (`data/reference/`) has to be refreshed for the new patch as well.

Gold Value is not endorsed by Riot Games. Game data © Riot Games; wiki data (CC BY-SA) is used as a test oracle only
and is not shipped.
