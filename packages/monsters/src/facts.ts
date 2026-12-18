// Facts that exist only on the League wiki (the SummonerSmite spell bin and the camp scripts are not part of the
// CommunityDragon export). Each fact quotes the cached page text verbatim; src/generate.ts refuses to build when a
// quote is no longer found in wiki-cache/ (re-fetch, re-read, then update the fact here — never the generated file).
//
// page = cache file name in wiki-cache/ (without .wikitext); value must appear in the quote.

export interface Fact {
  page: string;
  quote: string;
  value: number | string;
}

export const FACTS = {
  // ---- Smite (Module:SpellData/data, Smite page) ----
  smiteDamage: { page: 'Module_SpellData_data', value: 600,
    quote: 'Deals {{sti|true damage|{{as|600 true damage}}}} to the target medium / large [[monster]] or enemy [[minion]]. Against [[Champion summoned units|pets]], deals {{as|40 true damage}} instead.' },
  smitePetDamage: { page: 'Module_SpellData_data', value: 40,
    quote: 'Against [[Champion summoned units|pets]], deals {{as|40 true damage}} instead.' },
  smiteUnleashedAt: { page: 'Module_SpellData_data', value: 15,
    quote: "''Transforms into {{si|Unleashed Smite}} once a jungle pet is fed 15 treats.''" },
  unleashedDamage: { page: 'Module_SpellData_data', value: 1000,
    quote: 'Deals {{sti|true damage|{{as|1000 true damage}}}} to the target medium / large [[monster]] or enemy [[minion]]. Can be cast on enemy [[champion]]s or [[champion summoned unit|pets]] to deal {{as|40 true damage}} and {{tip|slow}} the target by 20% for 2 seconds.' },
  unleashedChampion: { page: 'Module_SpellData_data', value: 40,
    quote: 'to deal {{as|40 true damage}} and {{tip|slow}} the target by 20% for 2 seconds.' },
  primalAt: { page: 'Module_SpellData_data', value: 35,
    quote: "''Transforms into {{si|Primal Smite}} once a jungle pet is fed 35 treats.''" },
  primalDamage: { page: 'Module_SpellData_data', value: 1400,
    quote: 'Deals {{sti|true damage|{{as|1400 true damage}}}} to the target medium / large [[monster]] or enemy [[minion]] and to all nearby monsters. Can be cast on enemy [[champion]]s or [[champion summoned unit|pets]] to deal {{as|40 true damage}} and {{tip|slow}} the target by 20% for 2 seconds.' },
  smiteRecharge: { page: 'Module_SpellData_data', value: 90, quote: '["recharge"]    = "90",' },
  smiteCharges: { page: 'Smite', value: 2,
    quote: "'''Smite''' starts with one charge and gains an additional charge every 90 seconds starting from 0:48, with a maximum of 2 charges." },
  smiteStartingCharges: { page: 'Smite', value: 'one', quote: "'''Smite''' starts with one charge" },
  smiteSecondChargeAt: { page: 'Smite', value: '0:48', quote: 'gains an additional charge every 90 seconds starting from 0:48' },
  smiteNoAmp: { page: 'Smite', value: 'unaffected',
    quote: "'''Smite''' and its upgrades' damage is unaffected by [[damage modifier|damage amplifiers]]." },
  smitePatch: { page: 'Smite', value: '1400',
    quote: '** Monster damage increased to 1400 from 1200.\n* {{si|Unleashed Smite}}\n** Monster damage increased to 1000 from 900.' },

  // ---- monster level and growth ----
  growth: { page: 'Template_Growth_scaling', value: '0.7025',
    quote: '{{{1|0}}} + {{{2|0}}} * ({{{3|1}}} + level - 2) * (0.7025 + 0.0175 * ({{{3|1}}} + level - 2))' },
  campLevel: { page: 'Monster', value: 'rounded to the nearest integer',
    quote: "Each camp has a level, which is calculated using the average of all champions' current {{stil|xp|level}} (rounded to the nearest integer) at the time of their spawning." },
  baronEvolution: { page: 'Baron_Nashor', value: '30',
    quote: "{{sbc|Delayed Evolution:}} '''Baron Nashor''' waits 30 seconds after it leaves combat (dealing or taking damage) before it can level up and gain stats." },

  // ---- spawn rules beyond the infobox fields ----
  drakeRespawn: { page: 'Dragon_pit_League_of_Legends_', value: '5 minutes',
    quote: 'When a drake is slain, the next drake will respawn after 5 minutes elapse' },
  elderSpawn: { page: 'Dragon_pit_League_of_Legends_', value: '6 minute',
    quote: "Once a team has killed their fourth drake, the camp will now instead spawn the {{ui|Elder Dragon}} with a 6 minute respawn timer." },
  heraldOnce: { page: 'Rift_Herald', value: '19:45',
    quote: "The '''Rift Herald''' only spawns once per game, and despawns permanently at {{sbc|19:45}}, or {{sbc|19:55}} if in combat." },
  grubsOnce: { page: 'Voidgrub', value: '14:45',
    quote: 'The camp spawns only once per game, and despawns permanently at {{sbc|14:45}}, or {{sbc|14:55}} if in combat.' },
  grubsGroup: { page: 'Voidgrub', value: 3, quote: "The '''Voidgrub camp''' consists of a ''spawn group'' of 3 '''Voidgrubs'''." },
  grubsSpawnBaronPit: { page: 'Baron_pit', value: '6:00', quote: '* The {{ui|Voidgrub|Voidgrubs}} spawn at {{sbc|6:00}} game time' },
  mountainHealth: { page: 'Dragon_pit_League_of_Legends_', value: '15%',
    quote: '* {{ui|Mountain Drake}}\n** {{sbc|New Effect:}} Now has 15% increased health.' },
  baronPerLevel: { page: 'Baron_Nashor', value: '16300',
    quote: '* Health changed to {{gs|16300|170|11|18}} from 11800 (+ 190 per minute from match start).' },
  atakhanRemoved: { page: 'Atakhan', value: 'V26.01', quote: ';[[V26.01]] - Removed\n* Removed from the game.' },
} satisfies Record<string, Fact>;

export type FactKey = keyof typeof FACTS;
