// Builds kits.fixture.json: seven hand-specified champion kits (SPEC §4 shape) for engine tests.
// Numbers (base stats, cooldowns, costs, base damage, ratios) are read from data/research/champion-assessment.json
// and Data Dragon champion.json; WHICH formula is a damage / heal / shield part, hit shares, targeting and the
// handful of values the parser could not express are specified by hand below.
//
//   node packages/engine/test/fixtures/make-fixture-kits.ts
//
// The real kits (data/generated/champion-kits.json, kits agent) replace these in production; tests that need
// stable hand-computable numbers always use this fixture.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AbilityKit, ChampionKit, EffectPart, Ratio, RatioStat } from '../../src/kit-types.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../../../..');
const assessment = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/research/champion-assessment.json'), 'utf8')) as { champions: any[] };
const ddragon = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/raw/ddragon/champion.json'), 'utf8')) as { data: Record<string, any> };

const STAT: Record<string, RatioStat> = {
  'abilityPower:total': 'ap', 'attackDamage:total': 'ad', 'attackDamage:bonus': 'bonusAd', 'attackDamage:base': 'baseAd',
  'armor:total': 'armor', 'armor:bonus': 'bonusArmor', 'magicResist:total': 'mr', 'magicResist:bonus': 'bonusMr',
  'maxHealth:total': 'maxHealth', 'maxHealth:bonus': 'bonusHealth',
};

/** "60 + 0.4 x armor:total + 0.6 x abilityPower:total" per rank -> base[] and ratios[]. */
function parseCalc(perRank: string[]): { base: number[]; ratios: Ratio[] } {
  const base: number[] = [];
  const coeffs: Record<string, number[]> = {};
  perRank.forEach((expr, i) => {
    let b = 0;
    for (const term of expr.split(' + ')) {
      const m = term.match(/^([\d.]+) x (\S+)$/);
      if (m) {
        const stat = STAT[m[2]];
        if (!stat) throw new Error(`unknown stat in "${expr}"`);
        (coeffs[stat] ??= perRank.map(() => 0))[i] = Number(m[1]);
      } else if (/^[\d.]+$/.test(term)) b += Number(term);
      else throw new Error(`cannot parse term "${term}" in "${expr}"`);
    }
    base.push(b);
  });
  const ratios: Ratio[] = Object.entries(coeffs).map(([stat, c]) => ({ stat: stat as RatioStat, coeff: c.every((x) => x === c[0]) ? c[0] : c }));
  return { base, ratios };
}

interface PartSpec extends Partial<EffectPart> { calc?: string; scale?: number }
interface AbilitySpec extends Partial<AbilityKit> { parts?: never; partSpecs?: PartSpec[] }
interface ChampSpec {
  archetype: ChampionKit['archetype']; adaptive: ChampionKit['adaptive']; autoUptime: number;
  abilities: Record<'Q' | 'W' | 'E' | 'R', AbilitySpec>;
  overrides: string[];
}

const SPECS: Record<string, ChampSpec> = {
  Karthus: {
    archetype: 'mage', adaptive: 'magic', autoUptime: 0.25,
    overrides: ['R hits every enemy (global, maxTargets 5)', 'Q cooldown set to 1 s (data: 0 s with 2 ammo; the spell is recast about once a second)', 'E cost is per second (toggle)'],
    abilities: {
      Q: { cooldown: [1, 1, 1, 1, 1], targeting: 'aoe', partSpecs: [{ calc: 'QDamage', kind: 'damage', damageType: 'magic', hitShare: 0.8 }] },
      W: { targeting: 'aoe' },
      E: { isToggle: true, targeting: 'aoe', cost: [0, 0, 0, 0, 0], costPerSecondFromCost: true, partSpecs: [{ calc: 'TotalDPS', kind: 'damage', damageType: 'magic', perSecond: true }] } as AbilitySpec,
      R: { targeting: 'global', maxTargets: 5, partSpecs: [{ calc: 'TotalDamage', kind: 'damage', damageType: 'magic' }] },
    },
  },
  Anivia: {
    archetype: 'mage', adaptive: 'magic', autoUptime: 0.25,
    overrides: ['Q is a recast, not a toggle', 'E second part = doubled damage against chilled targets at 70% reliability', 'R cost per second 35/45/55 (bin manacostpersecond)'],
    abilities: {
      Q: { isToggle: false, targeting: 'aoe', partSpecs: [{ calc: 'TotalPassthroughDamage', kind: 'damage', damageType: 'magic', hitShare: 0.7 }, { calc: 'TotalExplosionDamage', kind: 'damage', damageType: 'magic', hitShare: 0.7 }] },
      W: { targeting: 'aoe' },
      E: { targeting: 'single', partSpecs: [{ calc: 'TotalDamage', kind: 'damage', damageType: 'magic' }, { calc: 'TotalDamage', kind: 'damage', damageType: 'magic', hitShare: 0.7 }] },
      R: { isToggle: true, cooldownStartsOnEnd: true, targeting: 'aoe', costPerSecond: [35, 45, 55], partSpecs: [{ calc: 'EmpoweredDamagePerSecondTooltipOnly', kind: 'damage', damageType: 'magic', perSecond: true, hitShare: 0.7 }] },
    },
  },
  Jinx: {
    archetype: 'marksman', adaptive: 'physical', autoUptime: 0.85,
    overrides: ['Q (weapon swap) has no direct damage part', 'R: maximum damage at 60% reliability plus 25/30/35% missing health (not in the parsed formulas)'],
    abilities: {
      Q: { isToggle: true, targeting: 'single', cost: [0, 0, 0, 0, 0] },
      W: { targeting: 'single', partSpecs: [{ calc: 'TotalDamage', kind: 'damage', damageType: 'physical', hitShare: 0.7 }] },
      E: { targeting: 'aoe', partSpecs: [{ calc: 'TotalDamage', kind: 'damage', damageType: 'magic', hitShare: 0.4 }] },
      R: { targeting: 'single', partSpecs: [{ calc: 'DamageMax', kind: 'damage', damageType: 'physical', hitShare: 0.6 },
        { kind: 'damage', damageType: 'physical', base: [0, 0, 0], ratios: [{ stat: 'targetMissingHealth', coeff: [0.25, 0.3, 0.35] }], hitShare: 0.6 }] },
    },
  },
  Zed: {
    archetype: 'assassin', adaptive: 'physical', autoUptime: 0.45,
    overrides: ['R mark detonation approximated as 0.75/1.2/1.65 total AD (25/40/55% of roughly 3 AD of damage dealt while marked)'],
    abilities: {
      Q: { targeting: 'single', partSpecs: [{ calc: 'TotalDamage', kind: 'damage', damageType: 'physical', hitShare: 0.8 }] },
      W: { targeting: 'single' },
      E: { targeting: 'aoe', partSpecs: [{ calc: 'TotalDamage', kind: 'damage', damageType: 'physical' }] },
      R: { targeting: 'single', partSpecs: [{ calc: 'RCalculatedDamage', kind: 'damage', damageType: 'physical' },
        { kind: 'damage', damageType: 'physical', base: [0, 0, 0], ratios: [{ stat: 'ad', coeff: [0.75, 1.2, 1.65] }] }] },
    },
  },
  Malphite: {
    archetype: 'tank', adaptive: 'magic', autoUptime: 0.5,
    overrides: ['E is not a toggle'],
    abilities: {
      Q: { targeting: 'single', partSpecs: [{ calc: 'QDamageCalc', kind: 'damage', damageType: 'magic' }] },
      W: { targeting: 'single', partSpecs: [{ calc: 'TotalBonusDamage', kind: 'damage', damageType: 'physical' }] },
      E: { isToggle: false, targeting: 'aoe', partSpecs: [{ calc: 'EDamageCalc', kind: 'damage', damageType: 'magic' }] },
      R: { targeting: 'aoe', partSpecs: [{ calc: 'TotalDamage', kind: 'damage', damageType: 'magic' }] },
    },
  },
  Riven: {
    archetype: 'fighter', adaptive: 'physical', autoUptime: 0.65,
    overrides: ['Q = three slashes (formula × 3) at 90% reliability', 'R = mean of minimum and maximum Wind Slash damage; the 20% AD steroid is not modelled', 'Q/W/R are recasts, not toggles'],
    abilities: {
      Q: { isToggle: false, targeting: 'aoe', partSpecs: [{ calc: 'FirstSlashDamage', kind: 'damage', damageType: 'physical', scale: 3, hitShare: 0.9 }] },
      W: { isToggle: false, targeting: 'aoe', partSpecs: [{ calc: 'TotalDamage', kind: 'damage', damageType: 'physical' }] },
      E: { targeting: 'single', partSpecs: [{ calc: 'TotalShield', kind: 'shield', recipient: 'self' }] },
      R: { isToggle: false, targeting: 'aoe', partSpecs: [{ calc: 'MinDamage', kind: 'damage', damageType: 'physical', scale: 0.5, hitShare: 0.8 }, { calc: 'MaxDamage', kind: 'damage', damageType: 'physical', scale: 0.5, hitShare: 0.8 }] },
    },
  },
  Soraka: {
    archetype: 'enchanter', adaptive: 'magic', autoUptime: 0.25,
    overrides: ['R heals every ally (global)'],
    abilities: {
      Q: { targeting: 'aoe', partSpecs: [{ calc: 'TotalDamage', kind: 'damage', damageType: 'magic', hitShare: 0.7 }, { calc: 'TotalHot', kind: 'heal', recipient: 'self', hitShare: 0.7 }] },
      W: { targeting: 'single', partSpecs: [{ calc: 'TotalHeal', kind: 'heal', recipient: 'ally' }] },
      E: { targeting: 'aoe', partSpecs: [{ calc: 'TotalDamage', kind: 'damage', damageType: 'magic', hitShare: 0.5 }] },
      R: { targeting: 'global', partSpecs: [{ calc: 'HealingCalc', kind: 'heal', recipient: 'ally' }] },
    },
  },
};

const r4 = (x: number) => Math.round(x * 1e4) / 1e4;

function build(id: string, spec: ChampSpec): ChampionKit {
  const c = assessment.champions.find((x) => x.key === id);
  const dd = ddragon.data[id];
  if (!c || !dd) throw new Error(`no data for ${id}`);
  const usesMana = c.resource.ddragon === 'Mana';
  const abilities = {} as ChampionKit['abilities'];
  for (const slot of ['Q', 'W', 'E', 'R'] as const) {
    const a = c.abilities.find((x: any) => x.slot === slot);
    const s = spec.abilities[slot] as AbilitySpec & { costPerSecondFromCost?: boolean };
    const parts: EffectPart[] = (s.partSpecs ?? []).map((ps) => {
      const { calc, scale, ...rest } = ps;
      let base = rest.base ?? [], ratios = rest.ratios ?? [];
      if (calc) {
        const perRank = a.calcs[calc];
        if (!perRank) throw new Error(`${id} ${slot}: no calc "${calc}"`);
        const parsed = parseCalc(perRank);
        const k = scale ?? 1;
        base = parsed.base.map((x) => r4(x * k));
        ratios = parsed.ratios.map((r) => ({ stat: r.stat, coeff: Array.isArray(r.coeff) ? r.coeff.map((x) => r4(x * k)) : r4(r.coeff * k) }));
      }
      return { ...rest, kind: rest.kind ?? 'damage', base, ratios } as EffectPart;
    });
    const maxRank = a.cooldown.length;
    const kit: AbilityKit = {
      slot, name: a.name, maxRank,
      cooldown: s.cooldown ?? a.cooldown,
      cost: s.cost ?? a.cost,
      costType: usesMana ? 'mana' : c.resource.ddragon === 'Energy' ? 'energy' : 'none',
      isToggle: s.isToggle ?? false,
      targeting: s.targeting ?? 'single',
      parts,
    };
    if (s.costPerSecondFromCost) kit.costPerSecond = a.cost;
    if (s.costPerSecond) kit.costPerSecond = s.costPerSecond;
    if (s.cooldownStartsOnEnd) kit.cooldownStartsOnEnd = true;
    if (s.maxTargets) kit.maxTargets = s.maxTargets;
    abilities[slot] = kit;
  }
  const st = c.stats;
  return {
    id, key: c.id, name: c.name, tags: dd.tags, archetype: spec.archetype, adaptive: spec.adaptive,
    attackType: c.attackType, attackRange: st.attackRange,
    resource: c.resource.ddragon || 'None', usesMana,
    base: {
      health: [st.hp, st.hpPerLevel],
      mana: usesMana ? [dd.stats.mp, dd.stats.mpperlevel] : [0, 0],
      armor: [st.armor, st.armorPerLevel],
      magicResist: [st.magicResist, st.magicResistPerLevel],
      attackDamage: [st.attackDamage, st.attackDamagePerLevel],
      attackSpeed: st.attackSpeed, attackSpeedRatio: st.attackSpeedRatio, attackSpeedGrowthPercent: st.attackSpeedPerLevelPercent,
      healthRegen: [dd.stats.hpregen, dd.stats.hpregenperlevel],
      manaRegen: usesMana ? [dd.stats.mpregen, dd.stats.mpregenperlevel] : [0, 0],
      moveSpeed: st.moveSpeed,
    },
    autoUptime: spec.autoUptime,
    abilities,
    parseQuality: 'full',
    overridesApplied: spec.overrides,
    icon: `${id}.png`,
  };
}

const kits = Object.entries(SPECS).map(([id, spec]) => build(id, spec));
const out = { meta: { patch: '16.23.1', note: 'Test fixture - see make-fixture-kits.ts. Not the production kits.', counts: { champions: kits.length } }, kits };
fs.writeFileSync(path.join(here, 'kits.fixture.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`kits.fixture.json: ${kits.map((k) => k.id).join(', ')}`);
