import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Gwen/A Thousand Cuts (bin PercentHealth1000Cuts: 1% + 1% per 100 AP of max health on-hit; also applied by the centre
// of Snip Snip! and by every Needlework needle), Snip Snip! (2-6 snips), Skip 'n Slash (on-hit bonus for 4 s), Needlework (1 + 3 + 5 needles).
export default {
  id: 'Gwen',
  passive: { trigger: 'onHit', parts: [dmg('magic', 'P:PercentHealth1000Cuts', { ratioOf: 'targetMaxHealth' })] },
  abilities: {
    Q: { mix: [{ of: [[0, 3], [1, 1]] }], notes: ['4 snips (3 + final) at average stacks; centre %-health bonus not added'] },
    E: { mix: [{ of: [[0, 4]] }], notes: ['on-hit bonus for 4 attacks during the buff'] },
    R: { patch: { 0: { hitShare: 0.75 }, 1: { hitShare: 0.75 }, 2: { hitShare: 0.75 } }, addParts: [dmg('magic', 'P:PercentHealth1000Cuts', { ratioOf: 'targetMaxHealth', scale: 9, hitShare: 0.75 })], notes: ['all three casts (9 needles), each needle applying A Thousand Cuts'] },
  },
} satisfies ChampionOverride;
