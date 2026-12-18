import type { UiItem } from '@/engine/view';
import { STAT, STAT_GROUPS, type StatGroup } from './stats';

const NICKNAMES: Record<string, string> = {
  bork: 'Blade of The Ruined King', botrk: 'Blade of The Ruined King', ie: 'Infinity Edge', ldr: "Lord Dominik's Regards",
  bc: 'Black Cleaver', dcap: "Rabadon's Deathcap", rabadons: "Rabadon's Deathcap", tri: 'Trinity Force', triforce: 'Trinity Force',
  zhonyas: "Zhonya's Hourglass", ga: 'Guardian Angel', pd: 'Phantom Dancer', rfc: 'Rapid Firecannon', bt: 'Bloodthirster',
  qss: 'Quicksilver Sash', fh: 'Frozen Heart', mercs: "Mercury's Treads", tabis: 'Plated Steelcaps', swifties: 'Boots of Swiftness',
  sorcs: "Sorcerer's Shoes", zerkers: "Berserker's Greaves", lucids: 'Ionian Boots of Lucidity', rageblade: "Guinsoo's Rageblade",
  dd: "Death's Dance", mr: '', // "mr" is a stat word, never a nickname
};

export const itemStatGroups = (item: UiItem): Set<StatGroup> => {
  const out = new Set<StatGroup>();
  for (const [s] of item.stats) { const g = STAT[s]?.group; if (g) out.add(g); }
  return out;
};

export interface Matcher { score: (item: UiItem) => number; reading?: string }

/**
 * Forgiving item search: a name fragment, a nickname ("bork"), or a stat word
 * ("lethality", "haste", "anti heal"). `reading` says how the query was understood.
 */
export function makeMatcher(query: string): Matcher {
  const n = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!n) return { score: () => 1 };
  const nick = NICKNAMES[n];
  if (nick) {
    const target = nick.toLowerCase();
    return { reading: `${n} = ${nick}`, score: (i) => (i.name.toLowerCase() === target ? 5 : 0) };
  }
  if (/^(anti ?heal|grievous( wounds)?)$/.test(n)) {
    return { reading: 'anti-heal (Grievous Wounds)', score: (i) => (i.passives.some((p) => /grievous wounds/i.test(p.text) || /grievous/i.test(p.name)) ? 2 : 0) };
  }
  const group = STAT_GROUPS.find((g) => g.words.includes(n));
  const nameScore = (i: UiItem): number => {
    const name = i.name.toLowerCase();
    if (name.startsWith(n)) return 4;
    if (name.split(/[\s'-]+/).some((w) => w.startsWith(n))) return 3;
    if (name.includes(n)) return 2;
    return i.search.includes(n) ? 1 : 0;
  };
  if (group) {
    return {
      reading: `stat: ${group.label.toLowerCase()}`,
      score: (i) => Math.max(nameScore(i), i.stats.some(([s]) => STAT[s]?.group === group.id) ? 2 : 0),
    };
  }
  return { score: nameScore };
}
