# Rune round — issues collected by the orchestrator (2026-12-05)

Input for the engine follow-up after all three rune encoders have reported.

## From resolve-shards encoder

- **34 of 330 tests fail** since champion mode now uses each champion's default page with real rune values.
  29 fail with Resolve stubs too (the other groups' encodings), 5 more with Resolve. Examples: Noxious Blast
  218.5 vs expected 205 (= 0.75 AP ratio × 18 AP from two adaptive shards — arithmetic right, expectation
  rune-less); Akali match "rune-less baseline" loads real rune models; three round-3 build criteria.
  → Tests must say `runes: 'none'` where they test rune-less behaviour, or be re-baselined deliberately.
- **Reference loadouts are rune-less** while champion mode applies a rune page → fit 1 ("typical buyer") is
  computed without runes but the champion is evaluated with runes. Decide and implement one consistent rule.
- **Aftershock never procs in the damage-calc combo**: `onceProc` in `damage.ts` has no `onImmobilize` case.
  Repro: `node packages/engine/cli.ts damage Leona --runes 8439,8463,8444,8451,9105,9111,5007,5001,5001`
- **Grasp over-counted**: 2.9 procs per fight from 3.7 attacks; the game needs 4 s in combat to charge first
  (≈2 in a 10 s fight). `afterHits` treats the charge as a cooldown ready at fight start.
  Repro: `node packages/engine/cli.ts rune 8437 --champion Ornn`
- **Schema**: trigger cooldowns and `Amount.cap` cannot follow a level curve (Guardian cooldown, Aftershock
  cap 80–150); a `Num` cannot depend on level or stage (Conditioning's 12-minute gate, Overgrowth threshold);
  no holder-missing-health ratio (Second Wind, Last Stand); no "on gaining a shield" trigger / "kit has a
  self-shield" condition (Shield Bash gives Jinx/Zed 137–177 g); no CC flags in kits (Aftershock, Font of Life).
- Guardian (366 g) below Conditioning (502 g) — engine arithmetic (62 % availability, 1.5 s shield at 75 %,
  one ally at 0.6); check whether that is right.

## From precision-domination encoder

- Same 34 test failures (damage 16, build 8, round3 4, caps 3, release-fixes 2, runes 1); e.g. damage.test.ts:96
  Karthus R 500 expected, 529.4 with default page. Repro: `cli.ts damage Karthus` vs `--runes none`.
- **Akali shard test** (`runes.test.ts:247`): the 5008 adaptive-force shards add no AP in the match analysis
  (51.4 < 51.4 — both sides equal). Check the match path applies shard stats.
- **Tunable defaults cannot depend on the scenario stage** (souls, Legend stacks, bounty stacks, Grasp health,
  Overgrowth, Gathering Storm) → mid-game values in every preset; Dark Harvest overvalued early. Needed:
  stage-dependent defaults, e.g. `default: { early, mid, late, full }` or a per-level array.
- No ratio on bonus attack speed / level curve × stat (Lethal Tempo); no "every attack at full stacks" trigger
  (Lethal Tempo bolt shown on every attack from the first); no "first N attacks after a cooldown" trigger (Hail of
  Blades approximated as on-hit share); one stack rate per ramp (ranged Conqueror 2 stacks per ability).
- Holder's own health / missing health has no field (Last Stand, Triumph, Second Wind).
- Presence of Mind 511 g on Karthus (382 g from takedown mana, mana fit near clamp) — large for a minor rune.
- Electrocute on Malphite (511 g) ≈ Zed (561 g): sustained-fight model gives everyone 3 hits; consider whether
  burst keystones need a burst-window notion. Fleet worth more on melee/tanks than on Ezreal (heal valued by EHP).

## From sorcery-inspiration encoder

- First Strike's 7 % amp stays on for the whole combo, not 3 s (`damageAmp.activation` has no duration).
  Repro: `cli.ts damage Zed --runes 8369,8304,8313,8347,8226,8210,5008,5008,5011 --combo AAAAAAAA` vs 8360.
- Deathfire Touch encoded per-second did not appear in the combo (re-encoded as onAbilityHit with duration).
- Trigger cooldowns cannot follow level (Comet 20→8, First Strike 25→15, Stormraider's 20→10) and
  `onAbilityHit.cooldown` takes no tunable. No game-time dimension in the Scenario (level arrays used as proxy).
- No holder-health condition (Absolute Focus), no "has an immobilise / slow" requirement (Glacial, Approach
  Velocity), no build-dependent stack count (Jack of All Trades), no ultimate-only heal/shield amp (Axiom),
  no "movement bonuses X % more effective" (Celerity), no item-haste StatKey, no summoner-cast trigger (Nimbus).
- Round-3 calibration thresholds tip over with default pages (Jinx crit ratio 1.427 vs < 1.4, IE 2.63 vs < 2.5,
  full-build suggestion 7.007 vs < 7, Soraka 1.614 vs ≤ 1.592).
- Transcendence (1241 g on Ahri) above every keystone: 10 haste at the wiki price × Ahri's fit — consistent with
  how haste is priced; Comet low (344 g) because poke between fights is not valued.

## Orchestrator decisions for the engine round

1. **Fit references with runes**: in champion mode the reference users' standard loadouts carry each reference
   champion's own default page, so "fit 1 = typical buyer with their usual runes". Generic mode stays rune-less.
2. **Tests**: tests whose intent is rune-less (hand-computed damage, caps, builds) pass `runes: 'none'`; the
   calibration criteria are re-evaluated with default pages and re-baselined only with a written reason per
   threshold — never loosened silently.
3. **Schema (additive)**: per-level arrays allowed wherever a `Num` is (trigger cooldowns, caps, amounts);
   stage-dependent tunable defaults (`default: { early, mid, late, full }`); holder-health fields
   (`holderMissingHealth` ratio, `onlyBelowHolderHealthPercent` condition); triggers `firstAttacksAfterCooldown
   { attacks, cooldown }`, `atFullStacks`, per-source ramp rates; `damageAmp.duration` honoured in the combo;
   `onImmobilize` in the combo; a charge-up time for `afterHits` (Grasp); `requires` gains `hasImmobilize`,
   `hasSelfShield`, `hasDash` (data from the kits agent, below).
4. **Bugs**: Aftershock combo, Grasp charge, First Strike duration, Akali shard AP in the match path.
5. Burst keystones vs the 10 s sustained fight (Electrocute ≈ equal on Malphite and Zed): document as a known
   limitation in model.md; no burst-window model in this round.

## After migration (sorcery-inspiration)

- **Ability-hit procs fire only once per combo** even when their cooldown has elapsed on the combo clock
  (Comet 8 s at level 18 in a ~12 s Xerath combo fires once; Scorch too). Repro:
  `cli.ts damage Xerath --level 18 --runes 8229,8226,8210,8237,8345,8347,5008,5008,5011 --combo QWEQWEQWEQWE`
- Cosmetic: the calculator prints the whole 18-value per-level cooldown array instead of the value at the level.
- Absolute Focus now uses the holder-health field; the fight model spreads holder health evenly around 50 %, so
  every champion is above 70 % ~30 % of the fight — halves backline ranged users (Caitlyn 313 → 145). Consider a
  ranged/melee or role-dependent holder-health assumption.

## After migration (resolve)

- **`afterHits` with `from: 'attacks'` fires on an ability cast** once pending (`damage.ts` isHit loop does not
  check the firing step is an attack). Repro:
  `cli.ts damage Ornn --runes 8437,8446,8473,8451,8345,8304,5005,5001,5001 --combo WAEAQAAAAA` → Grasp on the Q step.
- `release-fixes.test.ts` "D1: own standard loadout reads about 1": late-bruiser median attack-speed fit 1.1529
  vs < 1.15 (fails with the attack-speed shard at 0 too) — probably moved by the other groups' migrations
  (Lethal Tempo / Hail of Blades / Conqueror). Investigate the cause before touching the threshold.
- Guardian still ~10 % below Conditioning at mid (371 vs 415 on Braum); leads early and late.
