import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Serrated Dirk (3134) - epic, 1000 g
// Stats: attackDamage 20, lethality 10

const model: ItemModel = {
  itemId: 3134,
  name: 'Serrated Dirk',
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  referenceUsers: HINT.adAssassin,
  passives: [],
};

export default model;
