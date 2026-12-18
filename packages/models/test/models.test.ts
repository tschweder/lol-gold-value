// The model package: one model per item, seeds exercise every effect type, stubs are well-formed.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import models, { modelsById } from '../src/index.ts';
import { EFFECT_TYPES, TODO_REASON_PREFIX } from '../../engine/src/model-types.ts';
import type { ItemsFile } from '../../engine/src/types.ts';
import { P } from '../../pipeline/src/paths.ts';

const items = (JSON.parse(fs.readFileSync(P.itemsOut, 'utf8')) as ItemsFile).items;
const isStub = (m: (typeof models)[number]) => m.passives.some((p) => p.effects.some((e) => e.type === 'ignored' && e.reason.startsWith(TODO_REASON_PREFIX)));

describe('models', () => {
  it('there is exactly one model per item, with matching name and text hash', () => {
    expect(models).toHaveLength(216);
    expect(modelsById.size).toBe(216);
    for (const it of items) {
      const m = modelsById.get(it.id);
      expect(m, it.name).toBeDefined();
      expect(m!.name).toBe(it.name);
      expect(m!.textHash, it.name).toBe(it.textHash);
      expect(m!.reviewedPatch).toBe('16.23.1');
      expect(m!.passives.map((p) => p.ref)).toEqual(it.passives.map((p) => p.ref));
      expect(m!.passives.map((p) => p.kind)).toEqual(it.passives.map((p) => p.kind));
    }
  });
  it('items without passives export `passives: []`', () => {
    for (const it of items.filter((i) => i.passives.length === 0)) expect(modelsById.get(it.id)!.passives).toEqual([]);
  });
  it('the seed encodings together exercise every effect type', () => {
    const seeds = models.filter((m) => m.passives.length > 0 && !isStub(m));
    expect(seeds.length).toBeGreaterThanOrEqual(18);
    const types = new Set(seeds.flatMap((m) => m.passives.flatMap((p) => p.effects.map((e) => e.type))));
    expect([...types].sort()).toEqual([...EFFECT_TYPES].sort());
    const names = seeds.map((m) => m.name);
    for (const required of ['Malignance', 'Kraken Slayer', "Rabadon's Deathcap", 'Sunfire Aegis', "Zhonya's Hourglass", 'Black Cleaver', 'Trinity Force', "Sterak's Gage",
      "Liandry's Torment", 'Statikk Shiv', "Mejai's Soulstealer", 'Ardent Censer', 'Plated Steelcaps', "Doran's Shield"]) expect(names).toContain(required);
  });
  it('stubs carry one TODO effect per passive', () => {
    for (const m of models.filter(isStub)) {
      for (const p of m.passives) {
        expect(p.effects).toHaveLength(1);
        expect(p.effects[0]).toMatchObject({ type: 'ignored', reason: 'TODO: not yet encoded' });
      }
    }
  });
  it('file names follow <itemId>-<kebab-name>.ts', () => {
    const files = fs.readdirSync(P.modelsDir).filter((f) => f.endsWith('.ts'));
    expect(files).toHaveLength(216);
    for (const f of files) expect(f).toMatch(/^\d+-[a-z0-9-]+\.ts$/);
    expect(files).toContain('3118-malignance.ts');
    expect(fs.existsSync(path.join(P.modelsDir, '6672-kraken-slayer.ts'))).toBe(true);
  });
});

// ---------------------------------------------------------------- rune models (docs/SPEC-runes.md §2)
describe.runIf(fs.existsSync(P.runesFile))('rune models', async () => {
  const { runeModels, runeModelsById } = await import('../src/runes/index.ts');
  const runes = (JSON.parse(fs.readFileSync(P.runesFile, 'utf8')) as { runes: { id: number; name: string; textHash: string }[] }).runes;
  it('there is one rune model per rune and shard of runes.json, with matching name, text hash and file name', () => {
    expect(runeModels).toHaveLength(runes.length);
    for (const r of runes) {
      const m = runeModelsById.get(r.id);
      expect(m, r.name).toBeDefined();
      expect(m!.name).toBe(r.name);
      expect(m!.textHash, r.name).toBe(r.textHash);
      expect(m!.effects.length, r.name).toBeGreaterThan(0);
    }
    for (const f of fs.readdirSync(P.runeModelsDir).filter((x) => x.endsWith('.ts') && x !== 'index.ts')) expect(f).toMatch(/^\d+-[a-z0-9-]+\.ts$/);
  });
  it('rune stubs carry exactly one TODO effect', () => {
    for (const m of runeModels.filter((x) => x.effects.some((e) => e.type === 'ignored' && e.reason.startsWith(TODO_REASON_PREFIX)))) {
      expect(m.effects).toHaveLength(1);
      expect(m.effects[0]).toMatchObject({ type: 'ignored', reason: 'TODO: not yet encoded' });
    }
  });
});
