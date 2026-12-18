# Audit scripts

Scripts used for the independent audit (`docs/audit-report.md`). They are read-only: they load the app data through
`packages/engine/node/load-data.ts` (real kits) and print to stdout. Run them from this directory with Node 24+
(`.ts` runs directly). Imports of the engine use absolute paths under `.`; `h.ts` is the shared
harness every `.ts` script imports.

```
cd scripts/audit
```

| Script | Run | What it prints |
|---|---|---|
| `h.ts` | (imported) | Shared harness: `data`, `engine`, `sc(presetId)`, `item(nameOrId)` |
| `sweep.ts` | `node sweep.ts` | All items x all champions (and generic) x nine presets: NaN / infinity, negative non-cost effects, fits outside [0, 2.5], rankable efficiencies above 400% or below 20%, effect fit 99; generic rows above 200% / below 60% |
| `robust.ts` | `node robust.ts` (`-v` prints build warnings) | Every tunable at min and max (generic + 5 champions), clamping of out-of-range input, edge builds (duplicates, two boots, empty, non-rankables, 7 items), items on champions who cannot use them, distorted scenarios |
| `ldr.ts` | `node ldr.ts` | Lord Dominik's Giant Slayer with a level override on a preset (negative value repro) |
| `cover.ts` | `node cover.ts` | Mechanical coverage of all 216 models: passive refs / names / kinds, tunable defaults and help, grade conventions, stat-block repeats, passive names on 2+ items with their unique groups, encoding literals not found in the bin values (written to `const-issues.txt` in the current directory) |
| `dump.ts` | `node dump.ts <class> [comma-separated item ids to skip]` | Compact passive text + bin values + encoded effects for every item of a class (`legendary`, `epic`, `boots`, `starter`, `consumable`, `support-quest`, `trinket`) |
| `show.mjs` | `node show.mjs "Item name" ... [--nomodel]` | Game data (text, bin values, hidden values, wiki text) and the model file of single items |
| `table.ts` | `node table.ts [preset]` | Generic efficiency table by item class |
| `val.ts` | `node val.ts "Item\|Champion\|preset\|tunable=value,..." ...` (champion, preset, tunables optional) | One item valuation with compact steps; used for the hand-recomputation table |
| `buyer.ts` | `node buyer.ts Champion ... [preset]` | A champion's standard loadout, derived stats, attack and cast counts, damage by source, and the gold per damage / per effective health implied by +10 AD, +20 AP, +10% AS, +5 haste, +150 health |
| `rates.ts` | `node rates.ts` | Exchange-rate basket (gold per 1% offense / effective health per stat) for all nine presets, GPO / GPE and their ratios to AD, AP and health |
| `grants.ts` | `node grants.ts` | Generic gold of every self stat grant (`stat` / `statAmp`) against the same amount at wiki prices |
| `single_vs_build.ts` | `node single_vs_build.ts` | `valueItem` against `valueBuild([item])` for 14 item / champion pairs |
| `svb.ts` | `node svb.ts` | The same gap over all rankable legendaries x their reference users (median, p10, p90, max) at three presets |
| `builds.ts` | `node builds.ts [preset ...]` (default `late-bruiser`) | Three realistic and one or two deliberately wrong full builds for Jinx, Karthus, Darius, Zed, Soraka, Ornn |
| `nextrank.ts` | `node nextrank.ts` | Where recognisable items rank in `rankNextItems` for five partial builds (by gold and by gold per gold) |
| `variants.ts` | `node variants.ts` | Loadout archetype / AD-AP variant of all 173 champions, top and bottom 25 by offense, non-mana resources |
| `tops.ts` | `node tops.ts [preset]` | Top and bottom 14 champions per stat fit (unclamped), mana checks, archetype and parse-quality counts |
| `refs2.ts` | `node refs2.ts` | Whether well-known buyers are in the reference users of flagship items; enchanter-item values over all 13 enchanters against the 4 reference users |
| `fit99.ts` | `node fit99.ts` | Effects with fit 99 or fit above 4, and champion x rankable legendary pairs above 200% |
| `hsp.ts` | `node hsp.ts` | Heal-and-shield-power reference set; Soraka / Lulu / Janna fits and Moonstone on Soraka by preset |
| `claims.ts` | `node claims.ts` | Numbers quoted in `packages/engine/docs/model.md` against current output: class medians per preset, mana-user counts, ally fits, ally damage shares, hint and utility-ultimate counts, clamped fits per preset, Karthus / Anivia ultimate haste |
| `snap.ts` | `node snap.ts out.json` | Snapshot of every generic item value in all presets (run before and after a model change and diff the two files) |

CLI commands quoted in the report are run from the repository root, e.g.
`node packages/engine/cli.ts item "Kraken Slayer" --champion Jinx` and
`node packages/engine/cli.ts build "Kraken Slayer" --champion Jinx`.
