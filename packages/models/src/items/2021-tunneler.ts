import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Tunneler (2021) - epic, 1150 g
// Stats: health 250, attackDamage 15

const model: ItemModel = {
  itemId: 2021,
  name: 'Tunneler',
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  referenceUsers: HINT.fighter,
  passives: [],
};

export default model;
