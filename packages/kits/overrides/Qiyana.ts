import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Qiyana/Elemental Wrath (reduced damage to targets after the first), Terrashape (on-hit bonus while an element is held).
export default { id: 'Qiyana', abilities: { Q: { drop: [1] }, R: { patch: { 0: { hitShare: 0.8 } } } } } satisfies ChampionOverride;
