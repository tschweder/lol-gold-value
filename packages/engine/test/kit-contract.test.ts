// The engine keeps a local copy of the SPEC §4 kit types (src/kit-types.ts). This test checks that whatever kits
// file is in use (fixture, and the generated one when present) has the shape the engine reads.

import { describe, expect, it } from 'vitest';
import type { ChampionKit } from '../src/index.ts';
import { KIT_SETS, appData } from './helpers.ts';

const ARCHETYPES = ['marksman', 'mage', 'assassin', 'fighter', 'tank', 'enchanter'];
const RATIO_STATS = ['ap', 'ad', 'bonusAd', 'baseAd', 'maxHealth', 'bonusHealth', 'armor', 'bonusArmor', 'mr', 'bonusMr', 'maxMana', 'bonusMana',
  'lethality', 'critChance', 'attackSpeed', 'moveSpeed', 'targetMaxHealth', 'targetCurrentHealth', 'targetMissingHealth'];
const pair = (x: unknown) => Array.isArray(x) && x.length === 2 && x.every((n) => typeof n === 'number' && Number.isFinite(n));

describe.each(KIT_SETS)('%s kits follow the SPEC §4 shape', async (kits) => {
  const data = await appData(kits);

  it('has the expected roster', () => {
    if (kits === 'real') expect(data.kits).toHaveLength(173);
    else expect(data.kits.map((k) => k.id).sort()).toEqual(['Anivia', 'Jinx', 'Karthus', 'Malphite', 'Riven', 'Soraka', 'Zed']);
    expect(new Set(data.kits.map((k) => k.id)).size).toBe(data.kits.length);
  });

  it('every kit has the fields the engine reads, with sane values', () => {
    const problems: string[] = [];
    const check = (ok: boolean, msg: string) => { if (!ok) problems.push(msg); };
    for (const k of data.kits as ChampionKit[]) {
      check(ARCHETYPES.includes(k.archetype), `${k.id}: archetype ${k.archetype}`);
      check(k.adaptive === 'physical' || k.adaptive === 'magic', `${k.id}: adaptive`);
      check(k.attackType === 'melee' || k.attackType === 'ranged', `${k.id}: attackType`);
      check(typeof k.usesMana === 'boolean', `${k.id}: usesMana`);
      check(k.autoUptime >= 0 && k.autoUptime <= 1, `${k.id}: autoUptime ${k.autoUptime}`);
      const b = k.base;
      for (const f of ['health', 'mana', 'armor', 'magicResist', 'attackDamage', 'healthRegen', 'manaRegen'] as const) check(pair(b[f]), `${k.id}: base.${f}`);
      check(b.attackSpeed > 0.3 && b.attackSpeed < 1.2, `${k.id}: attackSpeed ${b.attackSpeed}`);
      check(b.health[0] > 300 && b.health[0] < 800, `${k.id}: base health ${b.health[0]}`);
      check(b.moveSpeed > 250 && b.moveSpeed < 400, `${k.id}: moveSpeed ${b.moveSpeed}`);
      if (!k.usesMana) check(true, '');
      for (const slot of ['Q', 'W', 'E', 'R'] as const) {
        const a = k.abilities[slot];
        check(!!a && a.slot === slot, `${k.id} ${slot}: missing`);
        if (!a) continue;
        check(Array.isArray(a.cooldown) && a.cooldown.length > 0 && a.cooldown.every((c) => Number.isFinite(c) && c >= 0), `${k.id} ${slot}: cooldown`);
        check(Array.isArray(a.cost), `${k.id} ${slot}: cost`);
        check(['single', 'aoe', 'global'].includes(a.targeting), `${k.id} ${slot}: targeting ${a.targeting}`);
        check(typeof a.isToggle === 'boolean', `${k.id} ${slot}: isToggle`);
        if (a.utilityShare !== undefined) {
          check(a.utilityShare > 0 && a.utilityShare <= 0.5, `${k.id} ${slot}: utilityShare ${a.utilityShare}`);
          check(typeof a.utilityRationale === 'string' && a.utilityRationale.length > 10, `${k.id} ${slot}: utilityShare needs a utilityRationale`);
          check(slot === 'R', `${k.id} ${slot}: the engine reads utilityShare on the ultimate only`);
        }
        for (const p of a.parts) {
          check(['damage', 'heal', 'shield'].includes(p.kind), `${k.id} ${slot}: part kind ${p.kind}`);
          check(Array.isArray(p.base) && p.base.every((x) => Number.isFinite(x)), `${k.id} ${slot}: part base`);
          for (const r of p.ratios) {
            check(RATIO_STATS.includes(r.stat), `${k.id} ${slot}: ratio stat ${r.stat}`);
            check(typeof r.coeff === 'number' || (Array.isArray(r.coeff) && r.coeff.every((x) => Number.isFinite(x))), `${k.id} ${slot}: ratio coeff`);
          }
          if (p.hitShare !== undefined) check(p.hitShare >= 0 && p.hitShare <= 1, `${k.id} ${slot}: hitShare ${p.hitShare}`);
        }
      }
      if (k.passive) check(['onHit', 'perSecond', 'onAbility', 'none'].includes(k.passive.trigger), `${k.id}: passive trigger`);
      check(['full', 'partial', 'fallback'].includes(k.parseQuality), `${k.id}: parseQuality`);
    }
    expect(problems).toEqual([]);
  });

  it('the generated kits carry utilityShare on the ultimates the kit review lists (REVIEW.md §12)', () => {
    if (kits !== 'real') return;
    const withShare = (data.kits as ChampionKit[]).filter((k) => k.abilities.R.utilityShare !== undefined);
    // a sanity range, not a pin: the kit review may add or drop justified entries
    expect(withShare.length).toBeGreaterThanOrEqual(60);
    expect(withShare.length).toBeLessThanOrEqual(120);
    const share = (id: string) => (data.kits as ChampionKit[]).find((k) => k.id === id)!.abilities.R.utilityShare;
    expect(share('TwistedFate')).toBe(0.3);
    expect(share('Malphite')).toBe(0.2);
    expect(share('Karthus')).toBeUndefined();
  });
});

describe('engine kit types mirror packages/kits/src/types.ts', () => {
  it('every field of the kits package types exists in the engine copy', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { REPO_ROOT } = await import('./helpers.ts');
    const fields = (file: string, iface: string): string[] => {
      const src = fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');
      const start = src.indexOf(`export interface ${iface} {`);
      if (start < 0) return [];
      let depth = 0, i = src.indexOf('{', start);
      const from = i;
      for (; i < src.length; i++) { if (src[i] === '{') depth++; else if (src[i] === '}') { depth--; if (depth === 0) break; } }
      const body = src.slice(from + 1, i).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      // top-level field names only
      const out: string[] = [];
      let d = 0;
      for (const line of body.split('\n')) {
        if (d === 0) { const m = /^\s*([A-Za-z]+)\??:/.exec(line); if (m) out.push(m[1]); }
        for (const ch of line) { if (ch === '{') d++; else if (ch === '}') d--; }
      }
      return out.sort();
    };
    for (const iface of ['Ratio', 'EffectPart', 'AbilityKit', 'ChampionKit']) {
      const theirs = fields('packages/kits/src/types.ts', iface);
      expect(theirs.length, iface).toBeGreaterThan(2);
      expect(fields('packages/engine/src/kit-types.ts', iface), iface).toEqual(theirs);
    }
  });
});
