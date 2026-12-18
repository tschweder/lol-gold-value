// Hand-made rune encodings for the engine's rune tests (docs/SPEC-runes.md §2) - NOT the real encodings, which live in
// packages/models/src/runes/ (written by the encoding agents). Every number is read from runes.fixture.json (the bin
// values of data/generated/runes.json), so nothing here is a remembered rune number. Each one exercises one engine
// path: stat shards (flat, level-scaled, adaptive force), an `afterHits` keystone (Electrocute, Press the Attack),
// activation amplifiers (Press the Attack, First Strike), a health-window proc (Dark Harvest), a health-window
// amplifier (Cut Down) and stats that stack with hits (Conqueror).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RuneData, RuneModel } from '../../src/index.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
export const RUNE_FIXTURE: RuneData = JSON.parse(fs.readFileSync(path.join(here, 'runes.fixture.json'), 'utf8')) as RuneData;

const rec = (id: number) => { const r = RUNE_FIXTURE.runes.find((x) => x.id === id); if (!r) throw new Error(`rune ${id} not in the fixture`); return r; };
const val = (id: number, key: string) => { const v = rec(id).values.find((x) => x.key === key); if (!v) throw new Error(`rune ${id}: no value ${key}`); return v as Record<string, unknown>; };
const num = (id: number, key: string) => val(id, key).value as number;
const perLevel = (id: number, key: string) => val(id, key).perLevel as number[];
const ratios = (id: number, key: string) => (val(id, key).ratios as { stat: 'ap' | 'bonusAd'; coeff: number }[]).map((r) => ({ stat: r.stat, coeff: r.coeff }));
const head = (id: number) => ({ runeId: id, name: rec(id).name, reviewedPatch: '16.23.1', textHash: rec(id).textHash });

export const RUNE_MODELS_FIXTURE: RuneModel[] = [
  { ...head(5005), effects: [{ id: 'as', label: 'Attack speed', grade: 'A', type: 'stat', stats: { attackSpeedPercent: num(5005, 'StatGain') }, uptime: 1 }] },
  { ...head(5008), effects: [{ id: 'af', label: 'Adaptive force', grade: 'A', type: 'stat', stats: {}, adaptiveForce: num(5008, 'StatGain2'), uptime: 1 }] },
  { ...head(5001), effects: [{ id: 'hp', label: 'Health (by level)', grade: 'A', type: 'stat', stats: { health: { base: perLevel(5001, 'HealthByLevel') } }, uptime: 1 }] },
  { ...head(5011), effects: [{ id: 'hp', label: 'Health', grade: 'A', type: 'stat', stats: { health: num(5011, 'StatGain') }, uptime: 1 }] },
  {
    ...head(8112),
    effects: [{ id: 'proc', label: 'Electrocute', grade: 'A', type: 'damage', damageType: 'adaptive',
      amount: { base: perLevel(8112, 'TotalDamage'), ratios: ratios(8112, 'TotalDamage') },
      trigger: { kind: 'afterHits', hits: 3, from: 'attacksOrAbilities', cooldown: num(8112, 'Cooldown') } }],
  },
  {
    ...head(8005),
    tunables: { ampUptime: { label: 'Share of the fight amplified', default: 0.5, min: 0, max: 1, step: 0.05, help: 'fixture assumption' } },
    effects: [
      { id: 'proc', label: 'Press the Attack', grade: 'A', type: 'damage', damageType: 'adaptive', amount: { base: perLevel(8005, 'DamageByLevel') },
        trigger: { kind: 'afterHits', hits: num(8005, 'HitsRequired'), from: 'attacks', cooldown: num(8005, 'Cooldown') } },
      { id: 'amp', label: 'Exposed: damage amplified', grade: 'B', type: 'damageAmp', percent: num(8005, 'BonusPercentDamage') * 100, appliesTo: 'all',
        uptime: { $t: 'ampUptime' }, activation: { afterHits: num(8005, 'HitsRequired'), from: 'attacks' } },
    ],
  },
  {
    ...head(8369),
    tunables: { uptime: { label: 'Share of the fight amplified', default: 0.3, min: 0, max: 1, step: 0.05, help: 'fixture assumption' } },
    effects: [
      { id: 'amp', label: 'First Strike: extra damage', grade: 'B', type: 'damageAmp', percent: num(8369, 'DamageAmp') * 100, appliesTo: 'all',
        uptime: { $t: 'uptime' }, activation: { afterHits: 1, from: 'attacksOrAbilities', includesTrigger: true } },
      { id: 'gold', label: 'Gold', grade: 'C', type: 'ignored', reason: 'fixture: gold not encoded' },
    ],
  },
  {
    ...head(8128),
    effects: [
      { id: 'proc', label: 'Dark Harvest', grade: 'B', type: 'damage', damageType: 'adaptive',
        amount: { base: perLevel(8128, 'TotalDamage'), ratios: ratios(8128, 'TotalDamage') },
        trigger: { kind: 'afterHits', hits: 1, from: 'attacksOrAbilities', cooldown: num(8128, 'Cooldown') },
        onlyBelowTargetHealthPercent: num(8128, 'HarvestThreshold') * 100 },
      { id: 'souls', label: 'Souls', grade: 'C', type: 'ignored', reason: 'fixture: souls not encoded' },
    ],
  },
  {
    ...head(8017),
    effects: [{ id: 'amp', label: 'Cut Down', grade: 'A', type: 'damageAmp', percent: num(8017, 'BonusPercentDamage') * 100, appliesTo: 'all', uptime: 1,
      onlyAboveTargetHealthPercent: num(8017, 'EnemyHealthPercentageThreshold') * 100 }],
  },
  {
    ...head(8010),
    tunables: { fullShare: { label: 'Share of damage dealt at full stacks', default: 0.5, min: 0, max: 1, step: 0.05, help: 'fixture assumption' } },
    effects: [
      { id: 'af', label: 'Adaptive force per stack', grade: 'B', type: 'stat', stats: {}, adaptiveForce: { base: perLevel(8010, 'AdaptivePerStackByLevel') }, uptime: 1,
        stacks: { max: num(8010, 'MaxStacks'), ramp: { stacks: num(8010, 'MaxStacks'), hitsPerStack: 0.5, hits: 'attacksOrAbilities' } }, requires: { attackType: 'melee' } },
      { id: 'heal', label: 'Heal at full stacks', grade: 'B', type: 'heal', amount: { base: 0 }, trigger: { kind: 'always' },
        percentOfDamageDealt: num(8010, 'HealingPercent') * 100, effectiveness: { $t: 'fullShare' }, requires: { attackType: 'melee' } },
    ],
  },
];
