import { useCallback, useMemo } from 'react';
import type { ChampionKit, Scenario } from '@/engine';
import type { ComboToken, DummyTarget } from '@/engine/damage';
import type { AppView } from '@/engine/view';
import { useApp, useCtx } from '@/state/app';
import { useQuery, type Patch } from '@/state/url';
import { clamp } from '@/lib/format';

export type Slot = 'Q' | 'W' | 'E' | 'R';
export const SLOTS: Slot[] = ['Q', 'W', 'E', 'R'];
export type CritMode = 'none' | 'expected' | 'always';

export interface DummyPreset { id: string; label: string; group: string; target: DummyTarget }

/** Practice dummy plus the twelve scenario targets (stage × target kind), in stage order. */
export function dummyPresets(view: AppView): DummyPreset[] {
  const out: DummyPreset[] = [{ id: 'practice', label: 'Practice dummy', group: 'Practice', target: { maxHealth: 1000, armor: 0, magicResist: 0 } }];
  for (const ph of view.phases) for (const tg of view.targets) {
    const s: Scenario | undefined = view.scenarioById.get(`${ph.id}-${tg.id}`);
    if (!s) continue;
    out.push({ id: s.id, label: `${ph.title} — ${tg.label.toLowerCase()}`, group: ph.title, target: { maxHealth: s.target.maxHealth, armor: s.target.armor, magicResist: s.target.magicResist } });
  }
  return out;
}

export interface FieldDef { key: keyof DummyTarget; param: string; label: string; min: number; max: number; step: number; unit?: string }
export const FIELDS: FieldDef[] = [
  { key: 'maxHealth', param: 'd.hp', label: 'Max health', min: 1, max: 30000, step: 100 },
  { key: 'bonusHealth', param: 'd.bhp', label: 'of which bonus health', min: 0, max: 30000, step: 50 },
  { key: 'currentHealthPercent', param: 'd.cur', label: 'Current health', min: 1, max: 100, step: 5, unit: '%' },
  { key: 'armor', param: 'd.ar', label: 'Armor', min: -100, max: 1000, step: 5 },
  { key: 'magicResist', param: 'd.mr', label: 'Magic resist', min: -100, max: 1000, step: 5 },
  { key: 'damageReductionPercent', param: 'd.dr', label: 'Damage reduction', min: 0, max: 90, step: 5, unit: '%' },
];
const DEFAULTS: Partial<DummyTarget> = { bonusHealth: 0, currentHealthPercent: 100, damageReductionPercent: 0 };

/** Legal rank limits at a level: R from 6/11/16, a basic ability at most ceil(level/2), at most `level` points. */
export function rankCaps(kit: ChampionKit, level: number): Record<Slot, number> {
  const r = Math.min(kit.abilities.R.maxRank, level >= 16 ? 3 : level >= 11 ? 2 : level >= 6 ? 1 : 0);
  const b = (s: Slot) => Math.min(kit.abilities[s].maxRank, Math.ceil(level / 2));
  return { Q: b('Q'), W: b('W'), E: b('E'), R: r };
}
/** Clamp ranks into the legal limits for this level (each to its cap, then the total to the level). */
export function legalRanks(kit: ChampionKit, level: number, ranks: Record<Slot, number>): Record<Slot, number> {
  const caps = rankCaps(kit, level);
  const out = { ...ranks };
  for (const s of SLOTS) out[s] = clamp(Math.round(out[s] || 0), 0, caps[s]);
  let over = SLOTS.reduce((t, s) => t + out[s], 0) - level;
  for (const s of ['E', 'W', 'Q', 'R'] as Slot[]) { while (over > 0 && out[s] > 0) { out[s]--; over--; } }
  return out;
}

const TOKENS = new Set(['Q', 'W', 'E', 'R', 'A']);

export function useDamageState(kit: ChampionKit | undefined) {
  const { view } = useApp();
  const ctx = useCtx();
  const { params, set } = useQuery();
  const presets = useMemo(() => dummyPresets(view), [view]);

  // the dummy: a preset (default: the context scenario's target), with any field overridden → "Custom"
  const dt = params.get('dt');
  const preset = presets.find((p) => p.id === dt) ?? presets.find((p) => p.id === ctx.scenarioId) ?? presets[0];
  const overrides: Partial<Record<keyof DummyTarget, number>> = {};
  for (const f of FIELDS) {
    const raw = params.get(f.param);
    if (raw === null || raw === '' || !Number.isFinite(Number(raw))) continue;
    overrides[f.key] = clamp(Number(raw), f.min, f.max);
  }
  const base: DummyTarget = { ...DEFAULTS, ...preset.target } as DummyTarget;
  const target: DummyTarget = { ...base, ...overrides } as DummyTarget;
  if ((target.bonusHealth ?? 0) > target.maxHealth) target.bonusHealth = target.maxHealth;
  const isCustom = Object.keys(overrides).length > 0;

  const setField = useCallback((f: FieldDef, value: number) => {
    const v = clamp(Math.round(value / (f.step >= 1 ? 1 : f.step)) * (f.step >= 1 ? 1 : f.step), f.min, f.max);
    set({ [f.param]: v === (base as unknown as Record<string, number>)[f.key] ? null : v });
  }, [set, base]);
  const resetDummy = useCallback(() => { const p: Patch = {}; for (const f of FIELDS) p[f.param] = null; set(p); }, [set]);
  const setPreset = useCallback((id: string) => { const p: Patch = { dt: id }; for (const f of FIELDS) p[f.param] = null; set(p); }, [set]);

  const crit: CritMode = params.get('crit') === 'none' || params.get('crit') === 'always' ? (params.get('crit') as CritMode) : 'expected';
  const setCrit = useCallback((c: CritMode) => set({ crit: c === 'expected' ? null : c }), [set]);

  // ranks: four digits (Q W E R); absent = the engine's default for the level; always clamped to the legal limits
  const level = ctx.level;
  const ranksRaw = params.get('ranks');
  const ranks = useMemo(() => {
    if (!kit || !ranksRaw || !/^\d{4}$/.test(ranksRaw)) return null;
    const [q, w, e, r] = ranksRaw.split('').map(Number);
    return legalRanks(kit, level, { Q: q, W: w, E: e, R: r });
  }, [kit, ranksRaw, level]);
  const setRanks = useCallback((r: Record<Slot, number> | null) => set({ ranks: r ? SLOTS.map((s) => r[s]).join('') : null }), [set]);

  const comboRaw = params.get('combo');
  // absent = the engine's default combo; "-" = an empty custom combo
  const combo = useMemo(() => (comboRaw === null ? null : comboRaw === '-' ? [] : (comboRaw.toUpperCase().split('').filter((c) => TOKENS.has(c)).slice(0, 24) as ComboToken[])), [comboRaw]);
  const setCombo = useCallback((c: ComboToken[] | null) => set({ combo: c === null ? null : c.length ? c.join('') : '-' }), [set]);

  const setLevel = useCallback((n: number) => {
    const lvl = clamp(Math.round(n), 1, 18);
    const presetLevel = view.scenarioById.get(ctx.scenarioId)?.level;
    set({ lvl: lvl === presetLevel ? null : lvl });
  }, [set, view, ctx.scenarioId]);

  // stacks on the target per slot (Darius R, Tristana E): `stk.<slot>`; absent = the engine's usual case
  const stacks = useMemo(() => {
    const out: Partial<Record<'P' | Slot, number>> = {};
    for (const s of ['P', ...SLOTS] as ('P' | Slot)[]) { const v = params.get(`stk.${s}`); if (v !== null && v !== '' && Number.isFinite(Number(v))) out[s] = clamp(Math.round(Number(v)), 0, 99); }
    return out;
  }, [params]);
  const setStacks = useCallback((slot: 'P' | Slot, v: number | null) => set({ [`stk.${slot}`]: v }), [set]);

  return { presets, preset, target, base, isCustom, setField, resetDummy, setPreset, crit, setCrit, level, setLevel, ranks, setRanks, combo, setCombo, stacks, setStacks };
}
