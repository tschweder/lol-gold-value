import type { AppData, ChampionKit, ItemModel, ItemRecord, RuneData, RuneModel, RunePages, Scenario, StatValueTable } from './contract';

/**
 * Fetches the static app data from /data (same origin; copied from the pipeline
 * outputs by scripts/sync-data.mjs). Every file is `{ meta, <payload> }`.
 */
async function getJson<T>(name: string, key: string): Promise<{ meta?: { patch?: string }; payload: T }> {
  let res: Response;
  try {
    res = await fetch(`${import.meta.env.BASE_URL}data/${name}`);
  } catch {
    throw new Error(`Could not reach /data/${name}. Check your connection and try again.`);
  }
  // A static host with SPA fallback answers a missing file with index.html, so check the type too.
  const isJson = (res.headers.get('content-type') ?? '').includes('json');
  if (!res.ok || !isJson) throw new Error(`Data file /data/${name} is missing (HTTP ${res.status}).`);
  const raw = (await res.json()) as Record<string, unknown>;
  const payload = raw?.[key];
  if (payload === undefined || payload === null) throw new Error(`Data file /data/${name} has no "${key}".`);
  return { meta: raw.meta as { patch?: string } | undefined, payload: payload as T };
}

/** The rune files (runes.json, rune-models.json, rune-pages.json): whole documents; the site works without them (no runes). */
async function getRaw<T>(name: string): Promise<T | undefined> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}data/${name}`);
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return undefined;
    return (await res.json()) as T;
  } catch { return undefined; }
}

export async function fetchAppData(): Promise<AppData> {
  const runeFiles = Promise.all([
    getRaw<RuneData & { meta?: unknown }>('runes.json'),
    getRaw<{ models?: RuneModel[] }>('rune-models.json'),
    getRaw<RunePages>('rune-pages.json'),
  ]);
  const [items, models, kits, stats, scenarios] = await Promise.all([
    getJson<ItemRecord[]>('items.json', 'items'),
    getJson<ItemModel[]>('models.json', 'models'),
    getJson<ChampionKit[]>('champion-kits.json', 'kits'),
    getJson<StatValueTable>('stat-values.json', 'stats'),
    getJson<Scenario[]>('scenarios.json', 'scenarios'),
  ]);
  if (!Array.isArray(items.payload) || !Array.isArray(models.payload) || !Array.isArray(kits.payload) || !Array.isArray(scenarios.payload) || !scenarios.payload.length) {
    throw new Error('App data is malformed: expected item, model, champion and scenario lists.');
  }
  const [runes, runeModels, runePages] = await runeFiles;
  const hasRunes = !!runes && Array.isArray(runes.runes) && Array.isArray(runes.trees) && Array.isArray(runes.shardRows);
  return {
    patch: items.meta?.patch ?? kits.meta?.patch ?? '',
    items: items.payload, models: models.payload, kits: kits.payload, statValues: stats.payload, scenarios: scenarios.payload,
    ...(hasRunes ? { runes: { runes: runes.runes, trees: runes.trees, shardRows: runes.shardRows } } : {}),
    ...(hasRunes && Array.isArray(runeModels?.models) ? { runeModels: runeModels.models } : {}),
    ...(hasRunes && runePages && typeof runePages === 'object' ? { runePages } : {}),
  };
}
