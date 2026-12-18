// Node-only helper: loads AppData from the repository files. NOT part of the browser bundle (lives outside src/).
// Used by the CLI, the pipeline and the tests.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { AppData, ChampionKit, ItemModel, ItemsFile, RuneData, RuneModel, RunePages, Scenario, StatValuesFile } from '../src/index.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, '../../..');

export const DATA_PATHS = {
  items: path.join(REPO_ROOT, 'data/generated/items.json'),
  kits: path.join(REPO_ROOT, 'data/generated/champion-kits.json'),
  fixtureKits: path.join(REPO_ROOT, 'packages/engine/test/fixtures/kits.fixture.json'),
  statValues: path.join(REPO_ROOT, 'data/model/stat-values.json'),
  scenarios: path.join(REPO_ROOT, 'data/model/scenarios.json'),
  modelsIndex: path.join(REPO_ROOT, 'packages/models/src/index.ts'),
  // runes (docs/SPEC-runes.md): all optional - the engine counts no runes without them
  runes: path.join(REPO_ROOT, 'data/generated/runes.json'),
  runePages: path.join(REPO_ROOT, 'data/generated/rune-pages.json'),
  runeModelsIndex: path.join(REPO_ROOT, 'packages/models/src/runes/index.ts'),
};

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
}

export function hasRealKits(): boolean {
  return fs.existsSync(DATA_PATHS.kits);
}

export function loadKits(which: 'real' | 'fixture' | 'auto' = 'auto'): { kits: ChampionKit[]; source: 'real' | 'fixture' } {
  const useReal = which === 'real' || (which === 'auto' && hasRealKits());
  if (useReal) {
    const file = readJson<{ kits: ChampionKit[] }>(DATA_PATHS.kits);
    if (!Array.isArray(file.kits) || file.kits.length === 0) throw new Error(`${DATA_PATHS.kits} has no kits`);
    return { kits: file.kits, source: 'real' };
  }
  return { kits: readJson<{ kits: ChampionKit[] }>(DATA_PATHS.fixtureKits).kits, source: 'fixture' };
}

export async function loadModels(): Promise<ItemModel[]> {
  const mod = (await import(pathToFileURL(DATA_PATHS.modelsIndex).href)) as { models: ItemModel[] };
  return mod.models;
}

/** runes.json as packages/runes writes it: { runes, trees, shardRows } (other top-level fields are ignored); undefined when absent. */
export function loadRuneData(file = DATA_PATHS.runes): RuneData | undefined {
  if (!fs.existsSync(file)) return undefined;
  const raw = readJson<Partial<RuneData> & { meta?: unknown }>(file);
  if (!Array.isArray(raw.runes)) return undefined;
  return { runes: raw.runes, trees: Array.isArray(raw.trees) ? raw.trees : [], shardRows: Array.isArray(raw.shardRows) ? raw.shardRows : [] };
}
/** rune-pages.json: { championId: RunePage } (a `pages` wrapper and a `meta` field are tolerated); undefined when absent. */
export function loadRunePages(file = DATA_PATHS.runePages): RunePages | undefined {
  if (!fs.existsSync(file)) return undefined;
  const raw = readJson<Record<string, unknown>>(file);
  const pages = (raw.pages && typeof raw.pages === 'object' ? raw.pages : raw) as Record<string, unknown>;
  const out: RunePages = {};
  for (const [k, v] of Object.entries(pages)) if (k !== 'meta' && v && typeof v === 'object' && Array.isArray((v as { perks?: unknown }).perks)) out[k] = v as RunePages[string];
  return out;
}
export async function loadRuneModels(): Promise<RuneModel[]> {
  if (!fs.existsSync(DATA_PATHS.runeModelsIndex)) return [];
  const mod = (await import(pathToFileURL(DATA_PATHS.runeModelsIndex).href)) as { runeModels?: RuneModel[] };
  return mod.runeModels ?? [];
}

export interface LoadOptions { kits?: 'real' | 'fixture' | 'auto'; models?: ItemModel[] }

export async function loadAppData(opts: LoadOptions = {}): Promise<AppData & { kitsSource: 'real' | 'fixture' }> {
  const itemsFile = readJson<ItemsFile>(DATA_PATHS.items);
  const { kits, source } = loadKits(opts.kits ?? 'auto');
  const statValues = readJson<StatValuesFile>(DATA_PATHS.statValues).stats;
  const scenarios = readJson<{ scenarios: Scenario[] }>(DATA_PATHS.scenarios).scenarios;
  const models = opts.models ?? (await loadModels());
  const runes = loadRuneData();
  const runePages = loadRunePages();
  const runeModels = await loadRuneModels();
  return { patch: itemsFile.meta.patch, items: itemsFile.items, models, kits, statValues, scenarios, kitsSource: source,
    ...(runes ? { runes } : {}), ...(runeModels.length ? { runeModels } : {}), ...(runePages ? { runePages } : {}) };
}

export function findScenario(scenarios: Scenario[], id = 'mid-bruiser'): Scenario {
  const s = scenarios.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown scenario "${id}". Available: ${scenarios.map((x) => x.id).join(', ')}`);
  return s;
}
