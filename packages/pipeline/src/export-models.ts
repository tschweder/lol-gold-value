// Serialises every model file to data/generated/models.json ({ meta, models }) for consumers that cannot import
// TypeScript (the web app copies this file into its public/data folder), and every rune model to
// data/generated/rune-models.json ({ meta, models }: a separate file, so models.json keeps its shape).
//
//   node packages/pipeline/src/export-models.ts

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { P, PATCH, ROOT } from './paths.ts';
import { TODO_REASON_PREFIX } from '../../engine/src/model-types.ts';
import type { ItemModel } from '../../engine/src/model-types.ts';
import type { RuneModel } from '../../engine/src/rune-types.ts';

export async function exportModels(): Promise<{ models: number; todo: number }> {
  const mod = (await import(pathToFileURL(P.modelsIndex).href)) as { models: ItemModel[] };
  const models = mod.models;
  const todo = models.filter((m) => m.passives.some((p) => p.effects.some((e) => e.type === 'ignored' && e.reason.startsWith(TODO_REASON_PREFIX)))).length;
  const out = path.join(ROOT, 'data/generated/models.json');
  const body = { meta: { patch: PATCH, source: 'packages/models/src/items/*.ts', counts: { models: models.length, todo } }, models };
  fs.writeFileSync(out, JSON.stringify(body) + '\n');
  return { models: models.length, todo };
}

export async function exportRuneModels(): Promise<{ models: number; todo: number }> {
  let models: RuneModel[] = [];
  if (fs.existsSync(P.runeModelsIndex)) models = ((await import(pathToFileURL(P.runeModelsIndex).href)) as { runeModels: RuneModel[] }).runeModels;
  const todo = models.filter((m) => m.effects.some((e) => e.type === 'ignored' && e.reason.startsWith(TODO_REASON_PREFIX))).length;
  const body = { meta: { patch: PATCH, source: 'packages/models/src/runes/*.ts', counts: { models: models.length, todo } }, models };
  fs.writeFileSync(P.runeModelsOut, JSON.stringify(body) + '\n');
  return { models: models.length, todo };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await exportModels();
  console.log(`models.json: ${r.models} models (${r.todo} stubs awaiting encoding)`);
  const rr = await exportRuneModels();
  console.log(`rune-models.json: ${rr.models} rune models (${rr.todo} stubs awaiting encoding)`);
}
