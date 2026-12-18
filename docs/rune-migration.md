# Rune model migration to the new schema fields (2026-12-05)

From the engine agent after the rune follow-up round. New fields are documented in
`packages/models/ENCODING-GUIDE.md` "Encoding runes" and `docs/SPEC-runes.md` §2.2. Owner per rune = the encoder of
its tree group (`docs/rune-encoding-assignments.json`).

Fixes the two open bugs:
1. **8369 First Strike `amp`**: add `duration: 3` (bin Duration).
2. **8437 Grasp `damage` and `heal`**: add `chargeUp: 4` to the trigger (bin TriggerTime).

Level curves (copy the bin `perLevel`):
3. **8439 Aftershock `resists`**: `cap` becomes the `MaxResistCalc` perLevel (80→150). Add
   `requires: { hasImmobilize: true }` to `resists` and `explosion`.
4. **8465 Guardian `shield-self` and `shield-ally`**: trigger `cooldown` becomes the `CooldownCalc` perLevel
   (75→40). Drop the `guardianCooldown` tunable.
5. **8229 Arcane Comet `comet`**: `cooldown` becomes the `CooldownCalc` perLevel (20→8).

New triggers and ramps:
6. **9923 Hail of Blades `true-damage`**: trigger `{ kind: 'firstAttacksAfterCooldown', attacks: 3, cooldown: 10 }`.
   Drop `scale: boostedShare`. The attack-speed uptime tunable stays.
7. **8008 Lethal Tempo `bolt`**: trigger `{ kind: 'atFullStacks', ramp: { stacks: 6, hitsPerStack: 1, hits:
   'attacks' }, on: 'attacks' }`. `boltScale` then carries only the (1 + bonus attack speed) factor.
8. **8010 Conqueror**: `adaptive-ranged` ramp `{ stacks: 12, perAttack: 1, perAbility: 2, hits:
   'attacksOrAbilities' }`; `heal` trigger `{ kind: 'atFullStacks', ramp: <the melee/ranged ramp>, on:
   'attacksOrAbilities' }`, drop the `fullStackShare` effectiveness; split melee/ranged with `requires` if needed.

Holder health:
9. **8444 Second Wind `regen`**: ratio `{ stat: 'holderMissingHealth', coeff: 0.04 }`. Drop `scale: avgMissingHealth`.
10. **9111 Triumph `heal-missing`**: ratio `{ stat: 'holderMissingHealth', coeff: 0.05 }`. Drop `missingShare`.
11. **8299 Last Stand `amp`**: `onlyBelowHolderHealthPercent: 60` with `uptime: 1`. Keep `averageBonus`.
12. **8233 Absolute Focus `adaptive`**: `onlyAboveHolderHealthPercent: 70` with `uptime: 1` (loses the melee/ranged
    uptime split — encoder's call).

Kit-flag conditions:
13. **8351 Glacial Augment, both effects**: `requires: { hasImmobilize: true }`.
14. **8401 Shield Bash `bash` and `bash-shield-part`**: `requires: { hasSelfShield: true }`.
15. **8143 Sudden Impact `proc` (optional)**: `requires: { hasDash: true }` (stealth champions would lose it — note it).

Stage-dependent defaults (`byStage { early, mid, late, full }`):
16. **8429 Conditioning `conditioningActive`**: {0, 1, 1, 1}.
17. **8451 Overgrowth `thresholdReached`**: {0, 0.5, 1, 1}.
18. **8128 Dark Harvest `souls`**: about {3, 10, 18, encoder's choice}.
19. **9103 / 9104 / 9105 Legend `legendStacks`**: byStage; 9103 `completedShare` about {0, 0.3, 0.9, …}.
20. **8105 / 8106 `bountyStacks`, 8135 `bountyGold`**: byStage.
21. **8226 Manaflow `manaflowFull`**: {0, 1, 1, 1}.
22. **8230 Stormraider's `surgeUptime` (optional)**: byStage.
Also consider `byStage` for Grasp permanent health, Gathering Storm pace, Overgrowth units — wherever your help
text already gives early/mid/late values.

No migration: Font of Life, Approach Velocity (no slow flag yet), Cheap Shot, Aery, Axiom Arcanist, Jack of All
Trades, Gathering Storm (level arrays already).
