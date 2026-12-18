import { dmg } from '../src/lib/override.ts';
import type { ChampionOverride } from '../src/lib/override.ts';
// Evidence: wiki Jayce — Hammer and Cannon stance each have their own Q/W/E with separate cooldowns; the bin slot spells are the
// Hammer versions (To the Skies!, Lightning Field, Thundering Blow). Cannon versions live in JayceShockBlast (Damage /
// EmpoweredDamage through the gate, x1.4, cooldown 8 s), JayceHyperCharge (3 attacks at 70-110% AD) and JayceAccelerationGate.
// Both stances' abilities are counted once per (Hammer) cooldown.
export default {
  id: 'Jayce',
  parseQuality: 'partial',
  notes: ['stance champion: each slot carries the Hammer and the Cannon ability together on the Hammer cooldown (Cannon Q is 8 s at every rank, Cannon W 13-6.6 s); real rotations are bounded by the 6 s stance swap'],
  abilities: {
    Q: { mix: [{ of: [[0, 1]] }], parts: [dmg('physical', [['JayceShockBlast:Damage', 0.5], ['JayceShockBlast:EmpoweredDamage', 0.5]], { hitShare: 0.7 })], approx: 'To the Skies! + Shock Blast (half of them through the Acceleration Gate) per cooldown' },
    W: { mix: [{ of: [[0, 1]], hitShare: 0.6 }], parts: [dmg('physical', 'JayceHyperCharge:ActualDamage', { scale: 3, canCrit: true, hitShare: 0.9 })], approx: 'Lightning Field (60% uptime) + three Hyper Charge attacks per cooldown' },
    E: { trusted: true, notes: ['Thundering Blow; Acceleration Gate is utility'] },
    R: { notes: ['stance swap (6 s): no parts'] },
  },
} satisfies ChampionOverride;
