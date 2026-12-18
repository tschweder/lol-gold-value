import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Yorick/Dark Procession (the number is the wall's hit count), Eulogy of the Isles (summons the Maiden of the Mist:
// her attacks deal 50-100 + 30% bonus AD; Yorick's attacks on her target deal %-max-health damage; "1050-2700" is her health).
export default {
  id: 'Yorick',
  parseQuality: 'partial',
  notes: ['Mist Walkers (ghouls raised from graves) and their attacks are not modelled'],
  abilities: {
    W: { parts: [], notes: ['terrain wall: no parts'] },
    R: { mix: [{ of: [[1, 6]] }, { of: [[2, 5]] }], approx: 'Maiden counted as six of her attacks plus the mark bonus on five of Yorick\'s attacks' },
  },
} satisfies ChampionOverride;
