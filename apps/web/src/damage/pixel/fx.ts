/**
 * What every damage event and source looks like on the dummy (docs/SPEC-dummy-runes-items-smite.md §4): the engine
 * tags each event with `procId` (rune:<id>, item:<id>:<effect>, stats:onhit, passive:onhit, toggle:<slot>) and `kind`
 * (hit | proc | dot | active). Each proc is its own floating number with a small icon; some procs also play an effect.
 */
import type { ChampionKit } from '@/engine';
import type { FightSimEvent } from '@/engine/fight';
import type { FightSessionState } from '@/engine/fightSession';

export const RUNE = { electrocute: 8112, lethalTempo: 8008, conqueror: 8010, pta: 8005, firstStrike: 8369, darkHarvest: 8128, comet: 8229, aery: 8214, phaseRush: 8230, hail: 9923, grasp: 8437 } as const;

const B = import.meta.env.BASE_URL;
export const runeIcon = (icon: string) => `${B}img/rune/${icon.split('/').pop()}`;
export const itemIcon = (icon: string) => `${B}img/item/${icon.split('/').pop()}`;

/** `rune:8112` → 8112, `item:3153:on-hit` → 3153 */
export function procTarget(procId?: string): { type: 'rune' | 'item' | 'passive' | 'stats' | 'toggle' | null; id?: number; effect?: string } {
  if (!procId) return { type: null };
  const [type, id, effect] = procId.split(':');
  if (type === 'rune' || type === 'item') return { type, id: Number(id), effect };
  if (type === 'passive' || type === 'stats' || type === 'toggle') return { type, effect: id };
  return { type: null };
}

export interface SourceInfo { label: string; icon?: string; group: 'ability' | 'attack' | 'item' | 'rune' | 'passive' | 'other' }

/** A source key (bySource `source`, or an event's procId / source) → a readable label and its icon. */
export function sourceInfo(key: string, s: FightSessionState, kit: ChampionKit, fallbackLabel?: string): SourceInfo {
  const t = procTarget(key);
  if (t.type === 'item') {
    const it = s.items.find((x) => x.id === t.id);
    return { label: it?.name ?? fallbackLabel ?? `Item ${t.id}`, icon: it ? itemIcon(it.icon) : `${B}img/item/${t.id}.png`, group: 'item' };
  }
  if (t.type === 'rune') {
    const r = s.runes.find((x) => x.id === t.id);
    return { label: r?.name ?? fallbackLabel ?? `Rune ${t.id}`, icon: r ? runeIcon(r.icon) : `${B}img/rune/${t.id}.png`, group: 'rune' };
  }
  if (key === 'A' || key === 'stats:onhit') return { label: key === 'A' ? 'Basic attacks' : fallbackLabel ?? 'On-hit (stats)', group: 'attack' };
  if (key === 'P' || key === 'passive:onhit') return { label: fallbackLabel ?? kit.passive?.name ?? 'Passive', icon: kit.passive?.icon ? `${B}img/passive/${kit.passive.icon.split('/').pop()}` : undefined, group: 'passive' };
  if (key === 'Q' || key === 'W' || key === 'E' || key === 'R' || t.type === 'toggle') {
    const slot = (t.type === 'toggle' ? t.effect : key) as 'Q' | 'W' | 'E' | 'R';
    const icon = s.abilities[slot]?.icon ?? kit.abilities[slot]?.icon;
    return { label: fallbackLabel ?? `${slot} ${s.abilities[slot]?.name ?? ''}`.trim(), icon: icon ? `${B}img/spell/${icon.split('/').pop()}` : undefined, group: 'ability' };
  }
  return { label: fallbackLabel ?? key, group: 'other' };
}

/** The marker next to an event's floating number: the item or rune icon (procs), else none. */
export function eventIcon(e: FightSimEvent, s: FightSessionState | null, kit: ChampionKit): { icon?: string; label: string } {
  if (!s) return { label: e.what };
  const t = procTarget(e.procId);
  if (t.type === 'item' || t.type === 'rune') { const i = sourceInfo(e.procId!, s, kit, e.what); return { icon: i.icon, label: i.label }; }
  if (t.type === 'passive') { const i = sourceInfo('P', s, kit); return { icon: i.icon, label: i.label }; }
  return { label: e.what };
}

export interface FxSpec { sprite: string; anims: string[]; label: string; ttl?: number; at?: 'center' | 'head' | 'feet' | 'left' }

/** The one-shot effect an event plays on the dummy (procs and actives; plain hits and DoT ticks play none). */
export function fxForEvent(e: FightSimEvent, label: string): FxSpec | null {
  if (e.kind !== 'proc' && e.kind !== 'active') return null;
  const t = procTarget(e.procId);
  if (t.type === 'rune') {
    switch (t.id) {
      case RUNE.electrocute: return { sprite: 'rune.electrocute', anims: ['burst'], label: 'Electrocute', at: 'center' };
      case RUNE.pta: return { sprite: 'rune.press-the-attack', anims: ['mark3', 'burst'], label: 'Press the Attack', at: 'center' };
      case RUNE.firstStrike: return { sprite: 'rune.first-strike-coin', anims: ['spin'], label: 'First Strike', ttl: 560, at: 'head' };
      case RUNE.darkHarvest: return { sprite: 'rune.dark-harvest-soul', anims: ['float'], label: 'Dark Harvest', ttl: 900, at: 'head' };
      case RUNE.comet: return { sprite: 'rune.arcane-comet', anims: ['fall', 'impact'], label: 'Arcane Comet', at: 'head' };
      case RUNE.aery: return { sprite: 'rune.summon-aery', anims: ['fly'], label: 'Summon Aery', ttl: 620, at: 'left' };
      case RUNE.grasp: return { sprite: 'rune.grasp-ring', anims: ['ready'], label: 'Grasp of the Undying', ttl: 420, at: 'center' };
      default: return { sprite: 'item.proc-flash', anims: ['flash'], label, at: 'center' };
    }
  }
  if (t.type === 'item') {
    if (t.effect === 'spellblade') return { sprite: 'item.spellblade-ring', anims: ['glow'], label: `${label} (Spellblade)`, ttl: 420, at: 'center' };
    return { sprite: 'item.proc-flash', anims: ['flash'], label, at: 'center' };
  }
  return null;
}

export const isShard = (id: number) => id >= 5000 && id < 6000;
