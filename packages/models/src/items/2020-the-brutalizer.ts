import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// The Brutalizer (2020) - epic, 1337 g
// Stats: attackDamage 25, abilityHaste 10, lethality 5

const model: ItemModel = {
  itemId: 2020,
  name: 'The Brutalizer',
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  referenceUsers: HINT.adAssassin,
  passives: [],
};

export default model;
