import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '../../..');
export const PATCH = '16.23.1';

export const P = {
  raw: path.join(ROOT, 'data/raw'),
  srItems: path.join(ROOT, 'data/research/sr-items.json'),
  championAssessment: path.join(ROOT, 'data/research/champion-assessment.json'),
  ddragonChampions: path.join(ROOT, 'data/raw/ddragon/champion.json'),
  ddragonItems: path.join(ROOT, 'data/raw/ddragon/item.json'),
  ddragonChampionFull: path.join(ROOT, 'data/raw/ddragon/championFull.json'),
  wikiStatValues: path.join(ROOT, 'data/reference/wiki-stat-gold-values.json'),
  itemsOut: path.join(ROOT, 'data/generated/items.json'),
  kitsFile: path.join(ROOT, 'data/generated/champion-kits.json'),
  statValues: path.join(ROOT, 'data/model/stat-values.json'),
  scenarios: path.join(ROOT, 'data/model/scenarios.json'),
  modelsDir: path.join(ROOT, 'packages/models/src/items'),
  modelsIndex: path.join(ROOT, 'packages/models/src/index.ts'),
  // runes (docs/SPEC-runes.md): runes.json is written by packages/runes; one RuneModel file per rune and shard
  runesFile: path.join(ROOT, 'data/generated/runes.json'),
  runeModelsDir: path.join(ROOT, 'packages/models/src/runes'),
  runeModelsIndex: path.join(ROOT, 'packages/models/src/runes/index.ts'),
  runeModelsOut: path.join(ROOT, 'data/generated/rune-models.json'),
  iconItems: path.join(ROOT, 'apps/web/public/img/item'),
  iconChampions: path.join(ROOT, 'apps/web/public/img/champion'),
  iconSpells: path.join(ROOT, 'apps/web/public/img/spell'),
  iconPassives: path.join(ROOT, 'apps/web/public/img/passive'),
  reconDir: path.join(ROOT, 'scripts/recon'),
};

export function kebab(name: string): string {
  return name
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function modelFileName(id: number, name: string): string {
  return `${id}-${kebab(name)}.ts`;
}
