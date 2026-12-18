// shared harness
import { createEngine } from 'packages/engine/src/index.ts';
import { loadAppData, findScenario } from 'packages/engine/node/load-data.ts';
export const data = await loadAppData({ kits: 'real' });
export const engine: any = createEngine(data);
export const sc = (id = 'mid-bruiser') => findScenario(data.scenarios, id);
export const item = (q: string | number) => { const i = data.items.find((x: any) => String(x.id) === String(q) || x.name.toLowerCase() === String(q).toLowerCase()); if (!i) throw new Error('no item ' + q); return i; };
