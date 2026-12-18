# Ability damage vs a target dummy — feature contract (2026-12-05)

User request: "see the abilities and how much damage they would deal on a target dummy, where you can also set
armor, health and so on". This is a **damage calculator**, separate from the gold valuation: exact per-cast
numbers for one champion, at a chosen level, ability ranks and items, against a configurable target. It must not
change any existing valuation number (all existing tests stay green, untouched).

## 1. Kit data (packages/kits) — additive

The kits were built for fight averages (hit shares, blends of normal/empowered variants, typical stacks). A
calculator shows what one cast does. Add to `EffectPart`:

```ts
label?: string;          // player-facing name of this part: "Damage", "Damage per second", "Empowered damage",
                         // "Shield", "Heal", "Per dagger", "Sweet spot" … — every part of every ability gets one
variantOf?: string;      // set when this part is ONE of several mutually exclusive variants (normal vs empowered,
                         // edge vs centre); parts sharing a value are alternatives, not summed
variantWeight?: number;  // (kits agent, 2026-12-05) the rotation's share of this alternative; the weights of one
                         // variantOf group sum to 1, so the rotation counts Σ variantWeight x amount (always set with variantOf)
variantCondition?: {     // (kits agent, 2026-12-05) when this alternative applies, for the calculator (always set with variantOf)
  targetHealthBelowPercent?: number; targetHealthAbovePercent?: number; // step threshold, or the two ends of a linear
  stacks?: number; empowered?: boolean; note?: string;                  // missing-health scaling (min at 100, max at X)
};
blend?: string;          // set when the part is a modelling average rather than a game number
                         // ("average of 3 and 5 hits", "assumes 50 Fury"); the calculator flags it
hits?: number | number[];// hits per cast the part's `base`/ratios apply to when the game number is per hit
                         // (the part's amount is then per hit; the calculator multiplies, the rotation keeps its behaviour)
```

`hitShare` stays a rotation concept: the calculator shows the full-hit number and states the modelled share
separately. Where an existing part is a blend that hides real variants, the kits agent may split it into
`variantOf` parts **only if** the rotation result for that champion stays the same (the engine's rotation must
then use the documented blend weight); otherwise keep the blend and fill `blend`.

## 2. Engine (packages/engine) — additive API

```ts
export interface DummyTarget {
  maxHealth: number;               // total max health
  bonusHealth?: number;            // part of maxHealth that is bonus health (for bonus-health effects); default 0
  currentHealthPercent?: number;   // 0..100, default 100 (current/missing-health damage, executes)
  armor: number;
  magicResist: number;
  level?: number;                  // for level-scaled target effects, default = champion level
  damageReductionPercent?: number; // flat % reduction of all damage taken (e.g. a defensive buff), default 0
}

export interface DamageCalcRequest {
  championId: string;
  level: number;                                         // 1..18
  ranks?: Partial<Record<'Q' | 'W' | 'E' | 'R', number>>; // default: engine's skill order at that level
  itemIds?: number[];                                    // up to 6; stats, amplifiers, penetration, on-hit procs
  target: DummyTarget;
  crit?: 'none' | 'expected' | 'always';                 // default 'expected' (chance-weighted)
  tunables?: Record<number, Record<string, number>>;     // item tunables (stacks etc.)
  extraStats?: Partial<Record<StatKey, number>>;         // manual stat additions (e.g. runes), optional
  combo?: string[];                                      // (engine, 2026-12-05: written into the type) tokens Q W E R A
  stacks?: Partial<Record<'P' | 'Q' | 'W' | 'E' | 'R', number>>; // (engine, additive) stacks on the target per slot,
                                                         // for alternatives selected by stacks (Darius R, Tristana E)
}

export interface DamageLine {
  label: string;                       // from EffectPart.label or generated
  kind: 'damage' | 'heal' | 'shield';
  damageType?: 'physical' | 'magic' | 'true';
  hits: number;                        // hits per cast counted in `raw`
  raw: number;                         // before mitigation, full hit, per cast (or per second when perSecond)
  afterMitigation: number;             // after the dummy's resistances, penetration and reduction
  perSecond?: boolean; duration?: number; totalOverDuration?: number;
  canCrit?: boolean;
  formula: string;                     // player language: "200 + 70% AP (175) = 375"
  variantOf?: string; blend?: string; modelledHitShare?: number;
  notes?: string[];
  counted?: boolean;                   // (engine, additive) on a variantOf line: the alternative counted for this cast
}

export interface AbilityDamage {
  slot: 'P' | 'Q' | 'W' | 'E' | 'R';
  name: string; rank: number; maxRank: number;
  cooldown?: number;                   // after ability/ultimate haste
  cost?: { amount: number; resource: string; perSecond?: boolean; healthCost?: number };
  lines: DamageLine[];
  totalAfterMitigation: number;        // sum of non-alternative damage lines for one cast (DoTs over full duration)
  percentOfCurrentHealth: number;
  quality: 'exact' | 'approximate' | 'not-modelled';   // from parseQuality / blend / overrides
  notes?: string[];
  icon?: string;                       // (engine, additive) the kit's icon file name, under img/spell/ or img/passive/
  toggle?: { damagePerSecond: number };// (engine, additive) toggles: enemy damage per second while on (see below)
}

export interface DamageReport {
  championId: string; level: number; ranks: Record<'Q' | 'W' | 'E' | 'R', number>;
  stats: Record<string, number>;       // final sheet: AD (base/bonus), AP, AS, crit, armor pen %, lethality → flat pen
                                       // at this level, magic pen, health, armor, MR, ability haste, ultimate haste …
  mitigation: { physical: number; magic: number; effectiveArmor: number; effectiveMagicResist: number };
  autoAttack: { raw: number; afterMitigation: number; critChance: number; onHit: DamageLine[]; total: number };
  abilities: AbilityDamage[];          // passive (if it has damage), Q, W, E, R
  itemProcs: { itemId: number; name: string; lines: DamageLine[] }[];  // per proc, e.g. spellblade, burn, on-hit
  combo: { sequence: string[]; steps: { what: string; damage: number; remainingHealth: number;
                                        afterKill?: boolean /* (engine, additive) after the kill: not counted */ }[];
           total: number; percentOfCurrentHealth: number; kills: boolean;
           overkill: number /* (engine, additive) damage beyond the kill */ };
  warnings: string[];
}

createEngine(...).damageCalc(req: DamageCalcRequest): DamageReport
```

Rules:
- Same stat sheet as the valuation (base stats by level, items, passive stat grants, amplifiers such as
  Rabadon's, Infinity Edge's crit damage) — one source of truth, no second stat model.
- Mitigation (engine, 2026-12-05: corrected to the wiki's "Armor penetration" page, which the engine's fight model
  already follows): **flat reduction → percent reduction → percent penetration → flat penetration (Lethality)**.
  Flat reduction can take a resistance below 0; percent reduction and penetration do nothing at 0 or below;
  penetration never takes it below 0. Damage multiplier 100 ÷ (100 + R), or 2 − 100 ÷ (100 − R) below 0.
  **Lethality is flat armor penetration 1:1 at every level** (it has not scaled with level since V14.1, wiki);
  `stats.armorPenFlat` shows it. Percent effects from several sources stack multiplicatively.
  `damageReductionPercent` last, true damage included. Execute / missing-health / current-health parts use
  `currentHealthPercent`; inside the combo they use the dummy's health at that step.
- Default combo: every damaging ability once in the engine's skill order with R last, plus one auto attack
  after each ability; item procs applied once where their trigger fits (spellblade on the first auto after an
  ability, burn once). The combo sequence is customisable (`combo?: string[]` in the request, tokens
  `Q W E R A`).
- Crit (2026-12-05): `crit: 'expected'` multiplies by 1 + min(1, chance) × (crit damage − 1); `'always'` by the crit
  damage; `'none'` by 1. `stats.critChancePercentRaw` is the sheet's crit chance before the 100% cap,
  `stats.critChancePercentEffective` the capped one crits use (`autoAttack.critChance` is the capped fraction); a
  warning says when crit chance is over the cap.
- What the engine does where the contract left a choice (2026-12-05):
  - `stats` = the valuation's stat sheet (statSheet) + `baseAttackDamage`, `bonusHealth`, `bonusArmor`,
    `bonusMagicResist`, `critChancePercentRaw`, `critChancePercentEffective`, `armorPenFlat`.
  - Default ranks: the engine's skill order of the default preset (the champion page's) at the request's level.
    Ranks outside 0..maxRank are clamped; more points than the level allows, or an ultimate rank too early, are
    flagged in `warnings`.
  - Lines: one per kit part, in kit order; `raw` is the full hit × `hits` (crit applied for `canCrit` parts), heals and
    shields × (1 + heal and shield power) and never mitigated; per-second parts carry `perSecond`, `duration` and
    `totalOverDuration`; a part with `duration` and no `perSecond` is a total over that duration. Missing labels are
    generated ("Damage", "Damage per second", "Heal", "Shield (ally)", numbered when repeated).
  - `totalAfterMitigation`: enemy damage lines; per-second lines over their duration; of each `variantOf` group only
    the line with `counted: true`.
  - Which alternative is counted (`variantCondition`, the dummy's health at that moment - in a combo, at that step):
    a step threshold (one alternative `targetHealthBelowPercent: X`, the other `targetHealthAbovePercent: X`): the one
    that holds, "below" meaning strictly below X; a linear missing-health scaling (minimum at
    `targetHealthAbovePercent: 100`, maximum at `targetHealthBelowPercent: X`, X may be 0): the minimum line becomes
    the value interpolated by missing health between the two ends and capped at X, with the formula saying so
    ("+51% because the target is at 66% health ..."), and the maximum stays as the end point (`counted: false`);
    stacks: `request.stacks[slot]`, interpolated linearly between the two stack ends and clamped; every other group
    (empowered, charge, position, note only), and stacks without a request: the alternative with the larger
    `variantWeight` (the first on ties). Alternatives are shown as "or" in any case.
  - A part whose `blend` says it is stored "net of the basic attack it empowers" (Vi E, Viktor Q, Zaahen Q) gets the
    attack's 100% AD added to its line (not crit), so it reads as the tooltip; parts net of an attack they replace
    (Twisted Fate W, Azir passive, Renekton W) are shown as stored.
  - Toggles (Karthus E, Jinx Q, Anivia R, Amumu W, Singed Q): their per-second lines have `perSecond: true` and no
    `duration` - they last as long as the player keeps them on - so they are in neither `totalAfterMitigation` nor the
    combo. `AbilityDamage.toggle.damagePerSecond` is their enemy damage per second after mitigation (one variant per
    group); the UI multiplies it by a time of its choosing. A toggle token in a combo is listed ("toggle on: N per
    second while it stays on, not counted") with 0 damage; the default combo leaves toggles out.
  - `quality`: 'not-modelled' for an ability without parts; 'approximate' for a part with `blend`, an ability note
    that says approximate / blend / average / midpoint / assumed / equivalent, or a fallback kit; else 'exact'.
  - Cooldown: base × 100 ÷ (100 + ability haste + basic or ultimate haste), unless the kit says haste does not apply;
    absent for passives that are never cast (placeholder cooldown). Health costs (`healthCost`) at the caster's full
    health.
  - Item stats and grants: the valuation's sheet, including stats granted by passives at the item's modelled average
    (uptime, stacks); each such grant is listed in `warnings` and follows the item's tunables. Items the build cannot
    hold (limits, duplicates, a seventh item) contribute nothing, as in a build.
  - Item penetration / shred effects: amount × uptime at the item's tunables; an effect that ramps with hits
    (Black Cleaver, Terminus) at full stacks, with a warning. Item `damageAmp` effects of the holder: percent × uptime
    at the item's tunables, inside their target-health windows, on the lines they cover ('attacks': basic attacks
    and on-hit lines; 'abilities': ability lines; 'ultimate': R; 'physical' / 'magic' / 'all': item procs too;
    'crits': the crit share of a line); several amplifiers multiply. Averaged ones are named in `warnings`.
  - `itemProcs`: one application of each `damage` effect of the items' passives and actives (not those for allies),
    against the dummy and the caster's sheet, with its trigger in `notes`. Plain on-hit procs (and the sheet's on-hit
    damage, and an on-hit champion passive) are the auto-attack card's `onHit` lines.
  - Cap attribution (valuation, for reference): the assumed filler is counted last and absorbs any excess itself.
  - Combo procs: plain on-hit on every A (and on abilities that apply on-hit effects); every-Nth-attack procs on the
    Nth A; once per combo: spellblade on the first A after an ability, Energized on the first A, on-ability-hit procs
    on the first damaging ability, on-ultimate procs on R, cooldown passives on the first fitting event, and the
    once-per-fight procs that ride on an attack (Heartsteel, Dead Man's Plate, Scout's Slingshot, Scorchclaw Pup) on
    the first A. Item actives, auras, reflects and executes are listed in `itemProcs` but not used in the combo. A
    champion passive with trigger 'onAbility' adds its lines after each damaging ability.
  - `DummyTarget.level` and `bonusHealth` are accepted and echoed; no current effect reads them (Lord Dominik's
    Regards uses the item model's base-health curve against `maxHealth`).
- Must be fast: one report < 10 ms after warm-up; the UI recomputes on every input change.
- Tests: hand-computed cases for at least 6 champions (Karthus Q/R, Annie, Zed, Jinx autos with crit,
  Garen R execute vs missing health, Darius, a DoT ability) and the mitigation formula edge cases (0 armor,
  negative armor after shred, penetration exceeding armor), plus "level 1 rank 1 no items vs 0/0 dummy equals
  the ability's base" for every damaging ability of all 173 champions.

## 3. Web (apps/web)

- New **Damage** view: on the champion page (tab "Abilities & damage") and on the build tester (tab
  "Damage vs dummy", using the build's items). Route `/champions/:id/damage` and the build tab are URL-synced.
- **Target dummy panel**: presets (Practice dummy 0/0, the twelve scenario targets: squishy / bruiser / tank
  at early, mid, late, full) and Custom; fields max health, bonus health, current health %, armor, magic resist,
  damage reduction %. Steppers + typing, URL-synced, reset.
- **Caster panel**: champion, level, ability ranks (rank steppers with the engine default and max-rank limits),
  crit mode, items (reuse the build picker in the champion view).
- **Ability cards**: icon (Data Dragon spell icons self-hosted by the pipeline — see below), name, rank,
  cooldown and cost after haste, one row per `DamageLine` with raw → after mitigation, damage-type colour,
  expandable formula, flags for `variantOf` (alternatives shown as "or") and `blend` / `approximate` ("modelled
  average"), and "% of current health" with a bar on the dummy's health.
- **Auto attack card** with on-hit lines and item proc lines; **combo** strip: editable sequence (Q W E R A
  chips), cumulative damage against the dummy's health bar, "kills" marker.
- Icons: champion ability icons and passive icons must be self-hosted (pipeline fetches them from Data Dragon
  16.23.1 into `apps/web/public/img/spell/<file>.png` and `img/passive/<file>.png`; the kit carries the file
  name — the kits agent adds `icon?: string` to `AbilityKit` and `passive`).
- Same quality bar as the rest of the site (360–1440 px, keyboard, no third-party requests, CSP unchanged).
