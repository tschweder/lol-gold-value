import type { ItemModel } from '../types.ts';
import { HINT } from '../hints.ts';

// Blighting Jewel (4630) - epic, 1100 g
// Stats: abilityPower 25, magicPenPercent 13
// Item limit groups: VoidPen (with Terminus, Cryptbloom, Bloodletter's Curse, Void Staff)

const model: ItemModel = {
  itemId: 4630,
  name: 'Blighting Jewel',
  reviewedPatch: '16.23.1',
  textHash: '4f53cda18c2b',
  referenceUsers: HINT.mage,
  passives: [],
};

export default model;
