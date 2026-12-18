# Gold Value audit report (patch 16.23.1, default preset mid-bruiser unless stated)

**Verdict.** The generic table is publishable once the model.md corrections below are made. The item encodings are faithful to the game data and the engine is numerically robust. Champion mode and the build tester are not fit to publish as they stand: the same item gets two different numbers on two pages, wrong-role builds are not penalised, and a number of well-known champions have rows a player will reject on sight.

Marking: **(V)** = verified by computation, **(O)** = my opinion as a player. All scripts are in `/tmp/claude-0/-root-Desktop-claude/45f4efff-f031-5b9e-bdd5-44c4da29547d/scratchpad/audit/`.

State after my changes: `npm run typecheck`, `npm test` (196/196) and `npm run data:validate` all pass; `data/generated/models.json` is regenerated (7 models differ). `apps/web/public/data/models.json` is now stale and I did not touch it; the web agent must rerun `apps/web/scripts/sync-data.mjs`.

---

## BLOCKERS

### B1. The item page and the build page give different numbers for the same item, champion and preset (V)

Repro: `node packages/engine/cli.ts item "Kraken Slayer" --champion Jinx` versus `node packages/engine/cli.ts build "Kraken Slayer" --champion Jinx`.

| Item on champion | `item` | one-item `build` |
|---|---|---|
| Kraken Slayer on Jinx | 129.3% | 106.7% |
| Rabadon's Deathcap on Karthus | 128.3% | 102.2% |
| Infinity Edge on Jinx | 96.6% | 79.6% |
| Nashor's Tooth on Teemo | 176% | 145% |
| Runaan's Hurricane on Draven | 216% | 157% |

- **Reach:** over 626 legendary × reference-user pairs, item ÷ build has median 1.09, p90 1.20, max 1.38; 45% of pairs differ by more than 10%.
- **Cause:** `valueItem` puts the item on top of the full standard loadout (6350 g + item, so Rabadon's amplifies 305 AP at level 11) and uses marginal stat fit. `valueBuild` uses (6350 − cost) of loadout, secant fit and synergy scaling.
- **Fix:** unify, or label both numbers in the UI and state the gap in model.md.

### B2. The build tester does not rank a wrong-role build below a real one, and `next` suggests items no player would buy (V)

Repro: `scratchpad/audit/builds.ts late-bruiser` and `cli.ts next …` (four legendaries + boots, late-bruiser preset).

| Champion | Realistic builds | Deliberately wrong build |
|---|---|---|
| Zed | 92% / 98% / 104% | Heartsteel, Warmog's, Thornmail, Spirit Visage: **101%** |
| Jinx | 106% / 120% / **82%** (Stormrazor, PD, IE, BT) | full tank: **92%**; full AP: 22% |
| Soraka | 173–185% | full AP mage: 101%; crit AD: 33% |
| Karthus | 95–110% | crit AD: 33% |
| Darius | 91–96% | full AP: 11% |
| Ornn | 85–105% | crit AD: 61%; full AP: 25% |

- Infinity Edge scores 75–89% inside Jinx's crit builds.
- `next`, mid-bruiser, ranked by gold gained:

| Partial build | Ranked high | Ranked low |
|---|---|---|
| Jinx: Kraken + Berserker's | Trinity Force #4, Black Cleaver #5, Stridebreaker #7 | IE #11, Runaan's #20, PD #22 |
| Darius: Trinity + Steelcaps | LDR #2, Yun Tal #4, Stormrazor #5 | Sterak's #34, Dead Man's Plate #52 |
| Soraka: Moonstone + Ionian | Actualizer #1, Blackfire Torch #3, Archangel's #4 | Ardent #31, Mikael's #33 |
| Zed: Youmuu's + Ionian | Black Cleaver #1, LDR #2, Trinity #4 | Edge of Night #33 |

- **Cause:** no role weighting ("defensive value is the same gold for everyone" is a stated limitation, but this consequence is not), synergy scaling pulls a marksman's stats down to about 65% of wiki price, and ranking is by absolute gold.
- **Minimum before release:** label `next` as "gold added", not a recommendation; state the limitation next to the build total.

### B3. Champion rows a player will reject for popular champions (V for the numbers, O for "wrong")

Repro: `cli.ts fits …`, `scratchpad/audit/buyer.ts`, `variants.ts`.

- **Wrong loadout variant:**
  - Akali gets the AD assassin template with lethality.
  - Irelia gets fighter/AP.
  - Mordekaiser gets fighter/AD.
  - Kayle is an AD crit marksman.
- **Energy is unconstrained:** Akali casts Q 8.45 times in 10 s. She is the #1 offense champion (3733 against a median of 1897), with AD fit 1.12 (above Zed's 0.92) and haste 1.79 (top of the roster, clamped at 2.5 in the early presets). Zed, Kennen, Lee Sin and Shen are affected the same way.
- **Attack-empowering abilities are not limited by attack count:**
  - Cho'Gath's E deals 1926; he is #4 in offense, #3 in AP, #2 in haste and #1 in omnivamp.
  - Skarner's Q deals 1699, giving AD fit 1.22; Black Cleaver on Skarner reads 245%.
- **Crit champions on the fighter template have 0% crit, and steroids are missing:**
  - Tryndamere: AD 0.50, crit 0.65.
  - Master Yi: E contributes 0; offense 1116, third-lowest fighter.
  - Nilah, Yasuo, Yone and Gangplank have the same template problem.
  - Jinx: Q contributes nothing and W is cast 3 times for 37% of her damage, so crit is 0.75 while Garen has 1.68 and Samira 2.34.
- **Single-target mages rank below area mages** because area damage counts in full: Vladimir AP 0.56, Syndra 0.71, Brand 0.70, LeBlanc 0.75, Veigar 0.87, against Ahri and Lux at 1.16.
- **Other disputed rows:**
  - Jhin attack speed 0.93.
  - Riven and Ezreal ability haste 0.41; Udyr 0.14.
  - Jax AP 0.72 above AD 0.41; Camille AD 0.56.
  - Armor fit shows only the defensive channel, so Riven (0.95) reads above Malphite (0.81), and Rammus is not near the top.
  - Aatrox has no self-healing in his kit: Spirit Visage's passive is worth 143 g on him.
  - Dr. Mundo shows "ultimate haste fit 0, the ultimate is 0% of offense" while Hexplate's ultimate haste pays him 248 g cross-channel.
- **Checks that pass (V):**
  - Karthus ultimate haste 0.78–0.92 against Anivia 0.00 in all nine presets.
  - All 28 manaless champions have mana fit exactly 0.
  - AP on pure AD champions is 0; AD on pure AP champions is about 0.1.
  - Ranged on-hit champions value attack speed (Vayne 1.84, Kai'Sa 1.35, Kog'Maw 1.26); melee ones do not (Irelia 0.53, Jax 0.71, Yi 0.94).
  - Enchanters value heal and shield power (Soraka 1.32, Janna 0.98, Lulu 0.70).
  - Tanks value resistances more than squishies, but not more than fighters.
- **Ultimate-haste ends:** the top is plausible (Kassadin 2.20, then Janna, Miss Fortune, Kindred, Skarner at 1.30). The bottom has zeros a player would dispute (Dr. Mundo, Zoe, Bel'Veth, Teemo). Karthus at 0.87 is only upper-middle (median 0.57).

### B4. Healing is priced at three different rates and is not mitigated, so enchanter numbers run away (V)

Repro: `cli.ts item "Moonstone Renewer" --champion Soraka --scenario late-tank` gives **290%** (default preset: 201%). model.md cites "286% on Soraka" as the bug that was fixed.

- One health point restored to an ally is worth:
  - 2.44 g as an item heal (Redemption);
  - 3.95 g as a kit heal (it counts as offense);
  - 6.8 g when bought as heal and shield power on Soraka;
  - 2.67 g at the wiki health price.
- Moonstone is encoded as 24% heal and shield power: 1898 g on Soraka, including 313 g cross-channel for self-heals the passive explicitly excludes. My estimate is about 800 g at the health price, or 1180 g as offense.
- Heals are not reduced by the scenario target's resistances while damage is. Against the late-tank target Soraka's "offense" is 4862 (median 2254), her AP fit 1.89 and haste fit 2.09.
- Soraka's realistic builds score 173–185% while every other role lands at 85–120%.

---

## SHOULD FIX

1. **Stat grants are not priced at wiki price in generic mode (V, `grants.ts`).** They use the reference users' fit, even at grade A, while the stat block uses fit 1.
   - Underpriced:
     - Sterak's 50% base AD: 1113 g instead of 1714 g. This costs 19 points and makes Sterak's the second-lowest legendary at 91%.
     - Endless Hunger's haste: −12 points.
     - Tear's Manaflow mana, at the 0.5 floor: −21 points.
   - Overpriced:
     - Muramana and Manamune's Awe: +9 and +7 points.
     - Dark Seal: +13 points.
     - Mejai's: +8 points.
     - Rabadon's, Heartsteel and Warmog's: +4 to +6 points.
   - This contradicts model.md §7 ("gold = wiki price × amount. Always.").
2. **Early presets break the exchange rate (V, table below).** Passives are priced 1.6–1.7× the AD or AP that adds the same damage, and shields 1.95× health.
3. **Reference users miss the best-known buyers (V, `cli.ts refs`, `refs2.ts`).**
   - Muramana and Manamune: no Ezreal; the list starts Samira, Miss Fortune, Jayce, Corki, Smolder.
   - Nashor's Tooth: no Kayle, Kai'Sa, Katarina or Gwen; it has Lux, Orianna, Cassiopeia, Zyra.
   - Frozen Heart: no Malphite, Rammus, Nautilus, Leona or Ornn; it has Lillia, Diana, Jayce.
   - Liandry's: no Brand, Zyra, Malzahar, Rumble, Singed or Teemo.
   - Trinity Force: no Camille, Jax, Irelia or Nasus.
   - Diana is in 14 tank-item lists; Akali is in every lethality list.
   - Enchanter items use only four users (Soraka, Rakan and two others, untrimmed): Moonstone's generic passive is 1183 g against a mean of 982 g over all 13 enchanters; Dawncore 1087 g against 798 g.
   - The first five names are shown in every generic step.
4. **Lord Dominik's Giant Slayer goes negative with a level override, which the web UI supports (V, `ldr.ts`).** It gives −548 g at early-squishy level 11 and −87 g at mid-bruiser level 18, on an effect that is not a declared cost. The schema has no floor on an amount, so this needs an engine clamp.
5. **Item cooldowns and ability cooldowns are counted by different rules (V, formula).** An ultimate uses availability × expected casts; an item uses `I/(I+cd) × max(1, T/cd)`. A 12 s item (Luden's) gets 0.88 procs where the ultimate rule gives 1.26; at 10 s it is 0.90 against 1.42; at 6 s, 1.56 against 2.08. Item procs with 4–15 s cooldowns are underpriced by 18–37%.
6. **Five user-visible rationale or help texts quote the old availability rule.**
   - Zeke's Convergence: "ultimate is up (× 0.75)".
   - Mikael's Blessing: "three fights in four (× 0.75 = 525 g)".
   - Seeker's Armguard: "three fights in four".
   - Guardian Angel, twice: "ready for 75% of fights" for Zhonya's and "30% of fights" for itself; the engine uses 43% and 23%.
   - I did not change these: their estimates would need re-deriving.
7. **Effect fit display for requirement-gated lines:** Iceborn's ranged frost field shows "fit 99" for 84 ranged champions; Doran's Ring's heal shows "fit 18".
8. **Build edge cases (V, `robust.ts`).**
   - Six Infinity Edges on Jinx score 124%: stats are kept for duplicates that cannot be owned, including 180% crit damage.
   - A 7-item build is accepted with only the preset warning.
   - Zhonya's + Seeker's Armguard count both stasis estimates (no unique group, no shared limit).
9. **Small kit items found on the way.**
   - Twisted Fate's E is modelled as 7 casts, inflating his spellblade count.
   - Terminus pays Akali 1365 g for magic penetration she cannot stack; its model notes admit the stack averages do not follow attack count.
   - The Muramana on-hit and ability double count for on-hit abilities is admitted in its notes.

**Robustness is otherwise clean (V).** 338,256 item × champion × preset rows have no NaN or infinity, no negative non-cost effect, and all fits in [0, 2.5]. All 192 tunables at min and max (2,304 evaluations) show no NaN, negative or leak, and out-of-range input is clamped. Fourteen distorted scenarios are clean except the Giant Slayer case. Champions who cannot use an item correctly get nothing from it (Actualizer on Katarina, Muramana on Riven, Manamune on Yasuo).

---

## JUDGMENT CALLS I disagree with

| # | Call | My alternative | Effect |
|---|---|---|---|
| 1 | Ardent Censer and Staff of Flowing Water buff the holder plus 2 allies at 0.6 uptime; the text is pairwise and most enchanters shield one target | holder + one ally | Staff 1834 → about 1430 g (179% → about 153%); Ardent 759 → about 430 g (133% → about 118%) |
| 2 | Shields and heals priced at the MR rate, 31% above health | price own shields at the health rate | Kaenic Rookern's magic-only shield is 1541 g on Ornn while its own 400 health is 1067 g |
| 3 | Fit 1 = mean of the top quartile | reference on the median user | champion efficiencies sit systematically below generic: Jinx's best build is 106–120% against 150% generic |
| 4 | Stack defaults: Dark Seal 5 of 10 (251%), Heartsteel 12 procs "average" over a 15-minute hold, Mosstomper shield every fight from purchase (215%) | 3; 7.5; a fully-grown share | Dark Seal about 205%; Heartsteel −9 points |
| 5 | Black Cleaver: 24% shred from second one plus 511 g for allies | shred that ramps with hit count | it is the top rankable legendary (180%, 205% at late-tank) and above 200% on Samira, Miss Fortune, Zed and Skarner |
| 6 | Actualizer's mana cost under the 20–80% starting-mana assumption | cap the cost at a share of the benefit | the item is worst on the mana stackers it is built for: Ryze 100%, Ahri 165% |
| 7 | Runaan's hits 0.5 secondary targets every attack | unchanged, but say so | 161% generic |

---

## Hand recomputation (34 rows)

Method: I read each passive first and wrote down the damage or health it adds. Gold is through the buyer's own AD or AP rate at wiki price, or 2.67 g per health. The buyer's attack and cast counts come from the engine's rotation, which I sanity-checked but did not derive independently. Constants: all 216 models were checked mechanically against the bin values (`cover.ts`); 24 literals are not in the bin and all are products, interpolations or wiki-only (Mosstomper). No number contradicts the game data.

| Item / buyer | Mine (g) | Engine (g) | Ratio | Verdict |
|---|---|---|---|---|
| Malignance / Karthus | 710 | 903, now 741 | 1.27 → 1.04 | shred ignored ultimate availability; fixed |
| Kraken Slayer / Jinx | 1296 | 1269 | 0.98 | ok |
| Rabadon's / Karthus | 1250 | 1854 | **1.48** | engine: B1 (one-item build gives 1162) |
| Liandry's / Brand | 2600 | 2041 | 0.78 | damage agrees (517 vs 487); Brand's AP fit is 0.70 |
| Black Cleaver / Darius | 1750 | 1701 | 0.97 | ok |
| Trinity Force / Camille | 2790 | 1356 | **0.49** | kit: Camille AD fit 0.56; procs 3.2 against my 4 (damage ratio 0.80) |
| Sunfire Aegis / Ornn | 1180 | 1065 | 0.90 | ok |
| Thornmail / Ornn | 740 | 692 | 0.94 | ok |
| Sterak's Gage / Darius | 2386 | 2104 | 0.88 | ok; the generic row at 1634 is Should-fix 1 |
| Immortal Shieldbow / Jinx | 279 | 247 | 0.89 | ok |
| Blade of the Ruined King / Vayne | 1843 | 1781 | 0.97 | ok |
| Guinsoo's / Kai'Sa | 1950 | 1953 | 1.00 | offsetting: attack speed at fit 1.35, phantom hit undercounted |
| Terminus / Vayne | 2976 | 2759 | 0.93 | ok |
| Lord Dominik's / Jinx | 994 | 907 | 0.91 | ok |
| Luden's Echo / Ahri | 549 | 493 | 0.90 | ok (0.88 procs against my 1.2) |
| Lich Bane / Twisted Fate | 1940 | 1186 | 0.61 | borderline: 2.4 procs against my 3; his AP fit is 0.71 |
| Nashor's Tooth / Kayle | 980–1330 | 710 | **0.53–0.72** | kit: Kayle is modelled as an AD marksman |
| Zhonya's / Karthus | 570 | 600 | 1.05 | ok (grade C) |
| Heartsteel / Sion | 1470 | 1489 | 1.01 | ok |
| Redemption / Soraka | 1275 | 1402, now 1173 | 1.10 → 0.92 | damage ignored the cooldown; fixed |
| Ardent Censer / Soraka | 700 | 744 | 1.06 | ok |
| Staff of Flowing Water / Lulu | 1577 (1085 with one ally) | 1576 | 1.00 (1.45) | judgment call 1 |
| Moonstone / Soraka | 797 | 1898 | **2.38** | engine and encoding: B4 |
| Locket / Leona | 622 | 684 | 1.10 | ok |
| Navori / Tristana | 1260 | 1087 | 0.86 | ok |
| Muramana / Ezreal | 2577 | 2735 | 1.06 | ok |
| Actualizer / Ryze | about 1580 | 462, now 511 | **0.32** | benefits agree (amp 263 against my 226 damage); the gap is the mana-cost line (−1242 g), an engine assumption; my cost figure was a guess |
| Spirit Visage / Dr. Mundo | 587 | 831 | 1.42 | ok |
| Plated Steelcaps / Darius | 187 | 214 | 1.14 | ok |
| Dark Seal / Ahri | 400 | 464 | 1.16 | ok |
| Doran's Shield / Darius | 133 | 131 | 0.98 | ok |
| Runaan's / Jinx | 1940 | 1731 | 0.89 | ok |
| Kaenic Rookern / Ornn | 1027 | 1541 | 1.50 | judgment call 2 |
| Eclipse / Riven | 1397 | 1276 | 0.91 | ok |
| Statikk Shiv / Jinx | 758 | 669 | 0.88 | ok |

Summary: 27 of 34 are inside 0.6–1.6. Two of the outliers were encoding errors, now fixed. The rest trace to B1, B4, kit problems or the mana model.

---

## Exchange-rate consistency (V, `rates.ts`)

Gold per 1% offense for the best users of each stat, against GPO; the same for effective health against GPE.

| Preset | GPO | AD | AP | Basket min–max ÷ GPO | Passive vs AD / AP | GPE ÷ health rate |
|---|---|---|---|---|---|---|
| early-squishy | 66 | 41 | 42 | 0.60–2.54 | +63% / +59% | 1.95 |
| early-bruiser | 68 | 42 | 41 | 0.60–2.10 | +62% / +67% | 1.95 |
| early-tank | 69 | 43 | 41 | 0.59–1.74 | +62% / +70% | 1.95 |
| mid-squishy | 77 | 68 | 71 | 0.55–1.50 | +13% / +8% | 1.31 |
| **mid-bruiser** | 75 | 71 | 71 | 0.72–1.17 | +6% / +5% | 1.31 |
| mid-tank | 72 | 72 | 71 | 0.87–1.23 | 0% / +2% | 1.31 |
| late-squishy | 81 | 89 | 102 | 0.47–1.25 | −8% / −20% | 1.03 |
| late-bruiser | 78 | 92 | 103 | 0.63–1.32 | −15% / −24% | 1.03 |
| late-tank | 86 | 95 | 105 | 0.50–1.22 | −10% / −18% | 1.03 |

- Gold is a stable unit at the mid presets only.
- **Cause:** GPO is an unweighted median of nine stats. Early on, haste, crit, attack speed and percent penetration multiply small bases and sit at 66–168, so the median lands far above the AD and AP that gold is actually spent on. Weighting the basket by loadout shares, or anchoring on AD and AP, would cut early passive values by about 35%.
- With a champion selected, passive ÷ stat equals the champion's fit × (GPO ÷ that stat's rate) by construction. For typical buyers this runs from 0.59 (Camille) to 1.33 (Cassiopeia).

---

## Encoding fixes I made (generic mid-bruiser, before → after)

| File | Change | Effect |
|---|---|---|
| `2522-actualizer.ts` | `empoweredUptime` 0.8 → 0.5: the 60 s active is ready in 60% of fights (the guide's convention for actives) | passive 1246 → 927 g; 137.4% → 126.0% |
| `3107-redemption.ts` | `enemiesCaught` 0.5 → 0.25: the damage ignored the 90 s cooldown that the heal line applies | damage 458 → 229 g; 158.8% → 148.8% |
| `3118-malignance.ts` | `shredUptime` 0.3 → 0.15: the zone only exists when the ultimate is ready (the Hexplate convention) | shred 307 → 153 g; 144.2% → 138.6% |
| `2512-fiendhunter-bolts.ts` | barrage triggers `oncePerFight` → `onUltimate` (cooldown 45, `maxTargets: 1`, amounts scaled by the tunables); `barrageUptime` 0.2 → 0.1 | passive 970 → 583 g; 126.6% → 112.0% |
| `3144-scouts-slingshot.ts` | trigger `periodic 40` → `oncePerFight`: its own ignored-reason says it is ready every fight | 65 → 94 g; 94.2% → 99.0% |
| `1056-dorans-ring.ts` | added the unmodelled sentence "if you can't gain mana, heal for 45%" as 0.495 health regen per second, `requires: { usesMana: false }` | Katarina 0 → 89 g (100% → 122%); generic 173.5% → 174.8% |
| `3075-thornmail.ts` | stale `modelNotes` said Wounds counts twice in a build; it counts once | text only |

One edit outside the `*.ts` scope: `packages/models/ENCODING-GUIDE.md` line 234, "0.3 tunable" → "0.15 tunable…", to keep it in sync with the Malignance change. Revert it if that is unwanted.

---

## Corrections needed in model.md

1. **§12:** "In the matching preset a sensible full build lands near 100% on stats". Measured: stats are 57–78% of cost for non-enchanters, totals 82–120%, enchanters 173–185%. Replace with those figures.
2. **§7:** "No champion selected: gold = wiki price × amount. Always." Add: this holds for the stat block only; stats granted by passives are priced at the reference users' fit (0.65× to 1.21×).
3. **§8 / §9:** state that the item page values an item on baselineGold + the item, a build on baselineGold in total, and that the two differ by 9% at the median and up to 38%.
4. **§6:** "That the offensive entries cluster between 54 and 87 g…" is true only at the default preset. Add the early figures (AD and AP 41–43 against GPO 66–69; health 26 against GPE 51) and the late ones (AD 89–95, AP 102–105 against GPO 78–86).
5. **§6:** "a shield is therefore priced about 30% above the same amount of health". It is 95% above at early presets and 3% at late ones.
6. **§6:** "(…Moonstone Renewer came out at 286% on Soraka.)" It is 201% at the default and 290% at late-tank today. Remove the line or fix the cause.
7. **§8 Allies:** "0.07 for mana" is 0.43 (the floor applies); "0.50 for ability power" is 0.49; "0.56 for ability haste" is 0.58.
8. **§8 Allies:** "45% physical, 53% magic, 24% basic attacks, 17% the ultimate" is 46 / 52 / 26 / **10**.
9. **§11:** "Summoner spell haste 15 g per point: about the model's price of ultimate haste at mid game". That price is 7.3 g.
10. **§2 / §7:** "about 21 g per 1% crit damage". Add that Infinity Edge's generic row shows 284 g for 30% (9.5 g per 1%), because its reference users average fit 0.45.
11. **§8:** the list of actives whose uptime carries availability should now include Actualizer, Fiendhunter Bolts and Malignance's shred. Also state that item cooldowns use a different in-fight count from ability cooldowns.
12. **§12, limitations that matter and are missing:**
    - energy and other resources are unconstrained;
    - attack-empowering abilities are not limited by attack count;
    - the loadout variant can pick the wrong damage type;
    - crit champions on the fighter template have no crit;
    - healing is not mitigated, so enchanter fits rise against tanky targets;
    - the armor and MR fit shown excludes the offensive channel;
    - choosing a champion lowers nearly every number, because fit 1 is the top quartile.
13. **§4.1:** the published "Jinx AD 0.84, attack speed 0.96, crit 0.75" is correct output but needs the caveat that her Q is unmodelled.

All other quoted numbers I checked match the output: class medians (130 / 102 / 100 / 160), the basket, model prices, the eight champion examples, 22 / 135 / 10 mana users, 119 hints, 86 utility ultimates, 27 → 7 heal-and-shield-power users.

---

## Backlog status

- **Fixed and verified:** negative cooldown refunds; `onUltimate` for non-damaging ultimates; ally amplifiers by damage type; Grievous Wounds at 275 g counted once; Tear and Awe limits; the Lifeline and move-speed conventions; null efficiency for free items; the alphabetical tie-break; Manamune's AD for manaless champions; grants feeding each other.
- **Not really fixed:** reference users for flagship items; heal and shield power against effect pricing; optimistic cast counts (Karthus 10.5 Q casts each hitting 1.5 targets, Jinx 3 W casts); Guinsoo's and Dusk and Dawn's repeat of other on-hits; Terminus stack averages.

## What I did not get to

- Sentence-by-sentence reading of the 8 support-quest upgrades, jungle pets, trinkets and elixirs. They got the mechanical checks and a skim only.
- An independent derivation of champion attack and cast counts, or any check of kit ability numbers against game data.
- The wiki-oracle stat prices beyond the passing tests.
- Any browser or UI testing; whether the web app surfaces the engine's warnings.
- The fixture kits.
- Presets other than mid-bruiser for the hand recomputation (other presets were covered only by the sweeps and the rates table).
- Stasis sharing between Seeker's Armguard and Zhonya's, and the hidden ranged modifiers on Blade of the Ruined King's slow and Sterak's, against live game behaviour.
