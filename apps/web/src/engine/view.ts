/**
 * Read-model of the app data for the UI: lookups, a flat item shape with the
 * icon URL and a search haystack, scenario phases/targets, and stat prices.
 */
import type { AppData, ChampionKit, Channel, ItemModel, ItemRecord, RuneModel, Scenario, StatKey, StatValue } from './contract';
import { buildRuneView, type RuneView } from '@/runes/model';

export interface UiPassive { ref: string; name: string; kind: 'passive' | 'active'; unique: boolean; text: string; cooldown: number | null }
export interface UiItem {
  id: number; name: string; cls: string; cost: number; combineCost: number; purchasable: boolean;
  /** false = free upgrade, transform-only or free item: its efficiency is not a shop comparison (see costNote) */
  rankable: boolean; costNote?: string; freeUpgradeOf?: number; transformOf?: number;
  stats: [StatKey, number][]; tags: string[]; buildsFrom: number[]; buildsInto: number[];
  iconUrl: string; plaintext?: string; passives: UiPassive[];
  /** lower-cased haystack for search */
  search: string;
}

const base = import.meta.env.BASE_URL;

function toUiItem(rec: ItemRecord): UiItem {
  const passives = rec.passives.map((p): UiPassive => ({
    ref: p.ref, name: p.name || rec.name, kind: p.kind === 'active' ? 'active' : 'passive', unique: p.unique !== false,
    text: p.text ?? '', cooldown: typeof p.cooldown === 'number' ? p.cooldown : null,
  }));
  return {
    id: rec.id, name: rec.name, cls: rec.class, cost: rec.cost.total, combineCost: rec.cost.combine,
    purchasable: rec.purchasable !== false, rankable: rec.rankable !== false,
    ...(rec.costNote ? { costNote: rec.costNote } : {}),
    ...(typeof rec.freeUpgradeOf === 'number' ? { freeUpgradeOf: rec.freeUpgradeOf } : {}),
    ...(typeof rec.transformOf === 'number' ? { transformOf: rec.transformOf } : {}),
    stats: (Object.entries(rec.stats ?? {}) as [StatKey, number][]).filter(([, v]) => typeof v === 'number' && v !== 0),
    tags: rec.tags ?? [], buildsFrom: rec.buildsFrom ?? [], buildsInto: rec.buildsInto ?? [],
    iconUrl: `${base}img/item/${(rec.icon || `${rec.id}.png`).split('/').pop()}`,
    ...(rec.plaintext ? { plaintext: rec.plaintext } : {}),
    passives,
    search: `${rec.name} ${passives.map((p) => p.name).join(' ')}`.toLowerCase(),
  };
}

export interface StatPrice { stat: StatKey; goldPerPoint: number; source: string; derivation: string; channel: Channel; pricing: NonNullable<StatValue['pricing']> }

export interface AppView {
  patch: string;
  items: UiItem[];
  itemById: Map<number, UiItem>;
  modelById: Map<number, ItemModel>;
  kits: ChampionKit[];
  kitById: Map<string, ChampionKit>;
  scenarios: Scenario[];
  scenarioById: Map<string, Scenario>;
  /** distinct phases / targets parsed from preset ids such as "mid-bruiser" */
  phases: { id: string; label: string; /** "Mid game", "Full build" — from the preset's own label */ title: string; level: number; baselineGold: number }[];
  targets: { id: string; label: string }[];
  defaultScenarioId: string;
  statPrices: StatPrice[];
  /** rune lookups (absent without runes.json) and the rune models by rune id (for tunables) */
  runes?: RuneView;
  runeModelById: Map<number, RuneModel>;
}

const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

export function buildView(data: AppData): AppView {
  const items = data.items.map(toUiItem);
  const kits = [...data.kits].sort((a, b) => a.name.localeCompare(b.name));
  const phases: AppView['phases'] = [];
  const targets: AppView['targets'] = [];
  for (const s of data.scenarios) {
    const [ph, tg] = s.id.split('-');
    if (ph && !phases.some((p) => p.id === ph)) phases.push({ id: ph, label: cap(ph), title: s.label.split(/\s*[(,]|\s+vs\s/)[0] || `${cap(ph)} game`, level: s.level, baselineGold: s.baselineGold });
    if (tg && !targets.some((t) => t.id === tg)) targets.push({ id: tg, label: cap(tg) });
  }
  // Presets arrive with the default first: show phases by level, targets from soft to hard.
  phases.sort((a, b) => a.level - b.level);
  const hardness = (id: string) => Math.min(...data.scenarios.filter((s) => s.id.split('-')[1] === id).map((s) => s.target.maxHealth * (1 + s.target.armor / 100)));
  targets.sort((a, b) => hardness(a.id) - hardness(b.id));
  const scenarioById = new Map(data.scenarios.map((s) => [s.id, s]));
  return {
    patch: data.patch, items, itemById: new Map(items.map((i) => [i.id, i])),
    modelById: new Map(data.models.map((m) => [m.itemId, m])),
    kits, kitById: new Map(kits.map((k) => [k.id, k])),
    scenarios: data.scenarios, scenarioById, phases, targets,
    runes: buildRuneView(data.runes), runeModelById: new Map((data.runeModels ?? []).map((m) => [m.runeId, m])),
    defaultScenarioId: scenarioById.has('mid-bruiser') ? 'mid-bruiser' : data.scenarios[0].id,
    statPrices: (Object.entries(data.statValues ?? {}) as [StatKey, StatValue][]).map(([stat, v]) => ({
      stat, goldPerPoint: v.pricing && v.pricing !== 'fixed' ? v.modelGoldPerPoint ?? v.goldPerPoint : v.goldPerPoint,
      source: v.source, derivation: v.derivation, channel: v.channel, pricing: v.pricing ?? 'fixed',
    })),
  };
}

export const championIconUrl = (kit: Pick<ChampionKit, 'icon' | 'id'>): string => `${base}img/champion/${(kit.icon || `${kit.id}.png`).split('/').pop()}`;

/**
 * Scenario for a preset with the holder level overridden. INTERPRETATION: SPEC §5
 * ties `baselineGold` to the level, so when the level is moved off the preset's
 * own level we interpolate the budget linearly between the presets' (level, gold) points.
 */
export function scenarioAt(view: AppView, id: string, level?: number): Scenario {
  const preset = view.scenarioById.get(id) ?? view.scenarioById.get(view.defaultScenarioId)!;
  if (!level || level === preset.level) return preset;
  const pts = view.phases.map((p) => [p.level, p.baselineGold] as const);
  let gold = preset.baselineGold;
  if (pts.length >= 2) {
    let i = pts.findIndex((p) => p[0] >= level);
    if (i <= 0) i = i === 0 ? 1 : pts.length - 1;
    const [l0, g0] = pts[i - 1]; const [l1, g1] = pts[i];
    gold = Math.max(300, Math.round(g0 + ((g1 - g0) * (level - l0)) / (l1 - l0)));
  }
  return { ...preset, id: `${preset.id}@${level}`, label: `${preset.label.replace(/\s*\(level \d+\)/i, '')}, level ${level}`, level, baselineGold: gold };
}

