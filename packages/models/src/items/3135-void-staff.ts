import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Void Staff (3135) - legendary, 3000 g
// Stats: abilityPower 95, magicPenPercent 40
// Item limit groups: VoidPen (with Terminus, Cryptbloom, Blighting Jewel, Bloodletter's Curse)

const model: ItemModel = {
  itemId: 3135,
  name: 'Void Staff',
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  referenceUsers: HINT.mage,
  passives: [],
};

export default model;
