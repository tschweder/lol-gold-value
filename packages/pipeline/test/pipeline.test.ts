// Pipeline outputs: items.json shape, text hashes, validation report, icons, model inputs.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildItems, textHashOf } from '../src/build-items.ts';
import { abilityIcons, SAFE_FILE } from '../src/fetch-icons.ts';
import { validate } from '../src/validate.ts';
import { runeStubSource } from '../src/generate-model-stubs.ts';
import { P, ROOT, kebab, modelFileName } from '../src/paths.ts';
import { isStatKey, STAT_KEYS } from '../../engine/src/stat-keys.ts';
import type { ItemsFile, Scenario, StatValuesFile } from '../../engine/src/types.ts';

const itemsFile = JSON.parse(fs.readFileSync(P.itemsOut, 'utf8')) as ItemsFile;
const items = itemsFile.items;

describe('items.json', () => {
  it('has the 216 Summoner\'s Rift items, 7 of them transform-only', () => {
    expect(items).toHaveLength(216);
    expect(itemsFile.meta.patch).toBe('16.23.1');
    const transforms = items.filter((i) => i.transformOf !== undefined);
    expect(transforms.map((i) => i.name).sort()).toEqual(['Bounty of Worlds', 'Diadem of Songs', 'Fimbulwinter', 'Muramana', 'Runic Compass', "Seraph's Embrace", 'Shattered Armguard']);
    for (const t of transforms) { expect(t.purchasable).toBe(false); expect(items.some((i) => i.id === t.transformOf)).toBe(true); }
    expect(items.find((i) => i.name === 'Muramana')!.transformOf).toBe(items.find((i) => i.name === 'Manamune')!.id);
  });
  it('stats use only known stat keys; records are complete', () => {
    for (const it of items) {
      for (const k of Object.keys(it.stats)) expect(isStatKey(k), `${it.name} ${k}`).toBe(true);
      expect(it.cost.total).toBeGreaterThanOrEqual(0);
      expect(it.icon).toBe(`${it.id}.png`);
      expect(typeof it.class).toBe('string');
      it.passives.forEach((p, i) => { expect(p.ref).toBe(`${it.id}#${i}`); expect(p.text.length).toBeGreaterThan(0); });
      for (const id of [...it.buildsFrom, ...it.buildsInto]) expect(items.some((x) => x.id === id), `${it.name} recipe ${id}`).toBe(true);
    }
    expect(items.reduce((s, i) => s + i.passives.length, 0)).toBe(233);
  });
  it('text hashes are stable, per item and per passive, and sensitive to the text', () => {
    for (const it of items) {
      // hashes are taken from the text as extracted (rawText when the display text was reworded for players)
      const raw = it.passives.map((p) => ({ name: p.name, kind: p.kind, text: p.rawText ?? p.text }));
      expect(it.textHash).toBe(textHashOf(raw));
      it.passives.forEach((p, i) => expect(p.textHash).toBe(textHashOf([raw[i]])));
    }
    const a = textHashOf([{ name: 'X', kind: 'passive', text: 'Gain 20 Ultimate Ability Haste.' }]);
    expect(a).toMatch(/^[0-9a-f]{12}$/);
    expect(textHashOf([{ name: 'X', kind: 'passive', text: 'Gain 20  Ultimate Ability Haste. ' }])).toBe(a);      // whitespace-insensitive
    expect(textHashOf([{ name: 'X', kind: 'passive', text: 'Gain 25 Ultimate Ability Haste.' }])).not.toBe(a);
    expect(textHashOf([])).toBe(textHashOf([]));
  });
  it('rebuilding from the research inventory reproduces the file on disk', () => {
    const { file, problems } = buildItems();
    expect(problems).toEqual([]);
    expect(file.items).toEqual(items);
  });
  it('file names are kebab-case and unique', () => {
    expect(kebab("Jak'Sho, The Protean")).toBe('jaksho-the-protean');
    expect(kebab('B. F. Sword')).toBe('b-f-sword');
    expect(new Set(items.map((i) => modelFileName(i.id, i.name))).size).toBe(216);
  });
});

describe('icons', () => {
  const png = (file: string) => { const b = fs.readFileSync(file); return b.length > 500 && b.subarray(1, 4).toString() === 'PNG'; };
  it('every item has a self-hosted icon', () => {
    for (const it of items) expect(png(path.join(P.iconItems, it.icon)), it.name).toBe(true);
  });
  it('every champion has a self-hosted square icon', () => {
    const ids = Object.keys((JSON.parse(fs.readFileSync(P.ddragonChampions, 'utf8')) as { data: Record<string, unknown> }).data);
    expect(ids).toHaveLength(173);
    for (const id of ids) expect(png(path.join(P.iconChampions, `${id}.png`)), id).toBe(true);
  });
  it('every champion ability and passive has a self-hosted icon (docs/SPEC-damage.md §3)', () => {
    const { icons, problems } = abilityIcons();
    expect(problems).toEqual([]);
    expect(icons.filter((i) => i.kind === 'spell')).toHaveLength(173 * 4);
    expect(icons.filter((i) => i.kind === 'passive')).toHaveLength(173);
    for (const i of icons) expect(png(path.join(i.kind === 'spell' ? P.iconSpells : P.iconPassives, i.file)), `${i.championId} ${i.slot} ${i.file}`).toBe(true);
    // the kits' names, where the kits carry them, agree with the raw Data Dragon snapshot
    const dd = JSON.parse(fs.readFileSync(P.ddragonChampionFull, 'utf8')) as { data: Record<string, { spells: { image: { full: string } }[]; passive: { image: { full: string } } }> };
    for (const i of icons.filter((x) => x.source === 'kit')) {
      const raw = dd.data[i.championId];
      const want = i.slot === 'P' ? raw.passive.image.full : raw.spells['QWER'.indexOf(i.slot)].image.full;
      expect(i.file, `${i.championId} ${i.slot}`).toBe(want);
    }
  });
  it('refuses icon names that are not plain file names', () => {
    for (const bad of ['../x.png', 'a/b.png', 'x.svg', '.png', 'a b.png']) expect(SAFE_FILE.test(bad), bad).toBe(false);
    expect(SAFE_FILE.test('KarthusLayWasteA1.png')).toBe(true);
  });
});

describe('model inputs', () => {
  it('stat-values.json prices every stat key with a derivation and a channel', () => {
    const sv = (JSON.parse(fs.readFileSync(P.statValues, 'utf8')) as StatValuesFile).stats;
    for (const k of STAT_KEYS) {
      expect(sv[k], k).toBeDefined();
      expect(sv[k].derivation.length, k).toBeGreaterThan(20);
      expect(['offense', 'defense', 'utility']).toContain(sv[k].channel);
      expect(['wiki-anchor', 'derived']).toContain(sv[k].source);
      expect(typeof sv[k].goldPerPoint).toBe('number');
    }
    expect(sv.attackDamage.goldPerPoint).toBe(35);
    expect(sv.lifeStealPercent.goldPerPoint).toBe(53.55);          // wiki constant
    expect(sv.lifeStealPercent.rederived).toBeCloseTo(53.571429, 5); // exact re-derivation from Vampiric Scepter
  });
  it('scenarios.json has the twelve presets (four stages × three targets), default first', () => {
    const file = JSON.parse(fs.readFileSync(P.scenarios, 'utf8')) as { meta: { default: string }; scenarios: Scenario[] };
    expect(file.scenarios.map((s) => s.id).sort()).toEqual(['early-bruiser', 'early-squishy', 'early-tank', 'full-bruiser', 'full-squishy', 'full-tank', 'late-bruiser', 'late-squishy', 'late-tank', 'mid-bruiser', 'mid-squishy', 'mid-tank']);
    // the full stage is a finished six-item build: level 18, more gold than the late stage
    const gold = (id: string) => file.scenarios.find((s) => s.id === id)!.baselineGold;
    expect(file.scenarios.find((s) => s.id === 'full-bruiser')!.level).toBe(18);
    expect(gold('full-bruiser')).toBeGreaterThan(gold('late-bruiser'));
    expect(gold('full-bruiser')).toBe(gold('full-tank'));
    expect(file.meta.default).toBe('mid-bruiser');
    expect(file.scenarios[0].id).toBe('mid-bruiser');
    for (const s of file.scenarios) {
      expect(s.incoming.physical + s.incoming.magic + s.incoming.true).toBeCloseTo(1, 9);
      expect(s.level).toBe(s.id.startsWith('early') ? 6 : s.id.startsWith('mid') ? 11 : s.id.startsWith('late') ? 16 : 18);
    }
    const by = (id: string) => file.scenarios.find((s) => s.id === id)!;
    for (const stage of ['early', 'mid', 'late', 'full']) {
      expect(by(`${stage}-tank`).target.armor).toBeGreaterThan(by(`${stage}-bruiser`).target.armor);
      expect(by(`${stage}-bruiser`).target.armor).toBeGreaterThan(by(`${stage}-squishy`).target.armor);
      expect(by(`${stage}-bruiser`).target.maxHealth).toBeGreaterThan(by(`${stage}-squishy`).target.maxHealth);
    }
    expect(by('late-bruiser').baselineGold).toBeGreaterThan(by('mid-bruiser').baselineGold);
    expect(JSON.parse(fs.readFileSync(path.join(ROOT, 'data/generated/scenarios.json'), 'utf8')).scenarios).toEqual(file.scenarios);
  });
});

describe('data:validate', () => {
  it('passes, and reports stubs as todo rather than as errors', async () => {
    const r = await validate();
    expect(r.items).toBe(216);
    expect(r.models).toBe(216);
    expect(r.errors).toEqual({ missingModel: [], textHashMismatch: [], unknownStatKey: [], structural: [] });
    expect(r.encoded + r.todo.items).toBe(216);
    expect(r.todo.passives).toBe(r.todo.list.reduce((s, t) => s + t.passives.length, 0));
    // runes (docs/SPEC-runes.md): every rune of runes.json has a model; unencoded ones are todo, not errors
    if (r.runes.runesFile) {
      expect(r.runes.models).toBe(r.runes.runes);
      expect(r.runes.encoded + r.runes.todo.runes).toBe(r.runes.runes);
      expect(r.runes.todo.list).toHaveLength(r.runes.todo.runes);
    }
  });
  it('a rune stub has the rune\'s id, name, text hash, its text and bin values as comments, and one TODO effect', () => {
    const rune = { id: 8112, key: 'Electrocute', name: 'Electrocute', tree: 'Domination' as const, treeId: 8100, row: 0 as const, icon: '8112.png',
      text: 'Hitting a champion with 3 separate attacks.\nCooldown: 20s', rawText: '', textHash: 'abc123def456', cooldown: 20,
      values: [{ key: 'Cooldown', kind: 'constant' as const, value: 20 }], endOfGameStats: [{ var: 1 as const, label: 'Total Damage Dealt', meaning: 'damage' as const }] };
    const src = runeStubSource(rune);
    expect(src).toContain("runeId: 8112,");
    expect(src).toContain("textHash: 'abc123def456',");
    expect(src).toContain('//   Cooldown: 20s');
    expect(src).toContain('//   Cooldown (constant) value: 20');
    expect(src).toContain('var1 = Total Damage Dealt (damage)');
    expect(src).toContain("reason: 'TODO: not yet encoded'");
  });
});
