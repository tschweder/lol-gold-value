import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Zac/Stretching Strikes (two hits), Let's Bounce! (4 bounces; repeat hits on the same target deal 50%).
// Health costs (wiki cost lines): Stretching Strikes 8%, Unstable Matter 4%, Elastic Slingshot 4% of CURRENT health
// (the half refund of a cancelled Slingshot and the health from picked-up blobs are not modelled).
export default { id: 'Zac', abilities: { Q: { healthCost: { percentCurrent: [8, 8, 8, 8, 8] }, patch: { 1: { hitShare: 0.7 } } },
  W: { healthCost: { percentCurrent: [4, 4, 4, 4, 4] } }, E: { healthCost: { percentCurrent: [4, 4, 4, 4, 4] } }, R: { mix: [{ of: [[0, 1], [1, 3]], hitShare: 0.7 }] } } } satisfies ChampionOverride;
