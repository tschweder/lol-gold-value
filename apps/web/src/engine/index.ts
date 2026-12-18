/**
 * The only door to the valuation engine. The engine is imported from source
 * through the `@lolgv/engine` alias and loaded as its own chunk, in parallel
 * with the static app data under /data (see scripts/sync-data.mjs).
 */
import type { AppData, Engine } from './contract';
import { fetchAppData } from './data';

export type * from './contract';

export interface EngineBundle { data: AppData; engine: Engine }

let pending: Promise<EngineBundle> | undefined;

/** Loads the app data and the engine in parallel. Memoised; a failed load can be retried. */
export function loadEngine(): Promise<EngineBundle> {
  pending ??= (async () => {
    const [mod, data] = await Promise.all([import('@lolgv/engine'), fetchAppData()]);
    return { data, engine: mod.createEngine(data) };
  })().catch((err) => { pending = undefined; throw err; });
  return pending;
}
