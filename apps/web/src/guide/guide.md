# Guide

## What Gold Value is

Gold Value prices every League of Legends item in gold: its stats at the prices the wiki uses, plus every passive and active valued in one defined fight. Pick a champion and everything is re-weighted for that champion — the same stat is worth different gold to different champions.

Every number is a model, not match data. The **Matches** page is the one place that shows Riot's own numbers from real games.

## The workbench in 30 seconds

The **Workbench** is the start page. On the left is your **loadout**: champion, level, the target you fight, six item slots, runes, and an optional pinned build B to compare against. Each control appears once. On the right are four tabs (keys **1–4**):

- **Value** — what the items are worth in gold against what they cost, item by item.
- **Damage** — DPS over a timed fight against a target dummy, or one cast of every ability.
- **Stats** — which stats your champion gets the most and least out of, and what is wasted (over a cap).
- **Next item** — the best item to buy next, or the best single swap when all six slots are full.

Your last loadout is remembered on this device. A shared link always opens exactly what it shows.

## How to read an efficiency number

Efficiency is value ÷ cost. **100% is not par**: basic items are the most expensive way to buy stats, so a finished item typically sits well above 100%. Read every item against the **median of its class** — the tick on each bar and the "+n / −n" next to the percentage.

A build's efficiency is read against the par for *its* items (each at its class median). The fight stage follows the build's cost automatically: two items are judged mid game, six items as a full build.

## Champion fit and playstyle

A fit of **1.00** means a stat is worth as much per point to your champion as to its typical buyer. Above 1, your champion gets more out of it (a marksman and crit); below 1, less (an enchanter and lethality).

**Playstyle** says how much of a champion's job is damage rather than staying alive. On an item built for the other job, that side's value is scaled down — never up. It has a sensible default per champion; change it in Expert.

## Damage: over a fight and one cast

**Over a fight** simulates a timed fight against the dummy: attacks, abilities when they are ready, item and rune procs on their own cooldowns. You get DPS, total damage and the time to kill. **One cast each** shows every ability, the auto attack and every proc once, with the formula behind each line.

The simulation is deterministic: expected crits, no random rolls. Cooldowns, resources and the dummy's current health are respected.

On the dummy you can also play the fight yourself: Q W E R cast, a click attacks, items and runes show their procs. To practise last-hitting epic monsters, try the [Smite trainer](/smite): Baron, every drake and the Elder at their real health for the game time, with an enemy jungler who contests.

## Estimates, grades and Expert

Some values rest on judgment — how often a passive procs, how many stacks a fight gives. They are marked with a dotted **est.** and graded **C**. Grade **A** is pure arithmetic, **B** modelled in the fight. In Expert you can see and move every assumption, or leave grade C out entirely.

**Simple** (the default) shows one headline number, one bar and one action per view. **Expert** (the switch in the top bar, key **X**) shows every column, formula and assumption. A link that carries Expert settings tells you so in Simple, with *Show* and *Reset*.

## Match analysis: measured vs estimate

On the Matches page, numbers with a solid **measured** tag are Riot's own: totals, per-minute curves, when items were bought. Riot never says how much came from each item, so the per-item split is our estimate (**est.**) — it divides Riot's measured totals and never invents damage the player did not deal.
