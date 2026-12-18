import { data, engine, sc } from './h.ts';
import { rotate } from 'packages/engine/src/rotation.ts';
const args = process.argv.slice(2); const scen = args.find((a) => a.includes('-')) ?? 'mid-bruiser';
const S = sc(scen);
const rates = engine.debug.exchangeRates(S);
console.log(`scenario ${S.id} GPO ${rates.GPO.toFixed(2)} GPE ${rates.GPE.toFixed(2)} medianO ${rates.meanO.toFixed(0)} medianE ${rates.meanE.toFixed(0)}  => ${(rates.GPO * 100 / rates.meanO).toFixed(3)} g per damage, ${(rates.GPE * 100 / rates.meanE).toFixed(3)} g per EHP`);
for (const c of args.filter((a) => a !== scen)) {
  const kit: any = data.kits.find((k: any) => k.id.toLowerCase() === c.toLowerCase());
  const lo = engine.debug.loadout(kit.id, S); const r = lo.rotation; const d = r.d;
  const ur = kit.abilities.R.utilityShare ? rotate(kit, S.level, lo.bag, S, { utilityRef: 0 }).O : 0;
  const rot = (bag: any) => rotate(kit, S.level, bag, S, { utilityRef: ur });
  const w = (k: string, v: number) => ({ ...lo.bag, [k]: (lo.bag[k] ?? 0) + v });
  const dAD = rot(w('attackDamage', 10)).O - r.O, dAP = rot(w('abilityPower', 20)).O - r.O, dHP = rot(w('health', 150)).E - r.E, dAS = rot(w('attackSpeedPercent', 10)).O - r.O, dAH = rot(w('abilityHaste', 5)).O - r.O;
  console.log(`\n== ${kit.name} [${kit.archetype}/${lo.variant}, ${kit.attackType}, autoUptime ${kit.autoUptime}, ${kit.resource}] loadout ${Object.entries(lo.bag).map(([k, v]: any) => `${k} ${v.toFixed(0)}`).join(', ')}`);
  console.log(`   AD ${d.AD.toFixed(0)} (base ${d.baseAD.toFixed(0)}) AP ${d.AP.toFixed(0)} AS ${d.attackSpeed.toFixed(2)} crit ${(d.critChance * 100).toFixed(0)}% HP ${d.health.toFixed(0)} (base ${d.baseHealth.toFixed(0)}) armor ${d.armor.toFixed(0)} MR ${d.mr.toFixed(0)} mana ${d.mana.toFixed(0)} MS ${d.moveSpeed.toFixed(0)} leth ${d.lethality.toFixed(0)} apen ${d.armorPenPercent.toFixed(0)}% mpen ${d.magicPenFlat.toFixed(0)}/${d.magicPenPercent.toFixed(0)}%`);
  console.log(`   O ${r.O.toFixed(0)} (dmg ${r.damage.toFixed(0)}, allyHS ${r.allyHealShield.toFixed(0)}, util ${r.utility.toFixed(0)}) E ${r.E.toFixed(0)} rawHealth ${r.rawHealth.toFixed(0)} ehpMult ${r.ehpMult.toFixed(2)} selfHS ${r.selfHealShield.toFixed(0)} vamp ${r.vampHealing.toFixed(0)}`);
  console.log(`   attacks ${r.attacks.toFixed(2)} onHit ${r.onHitApplications.toFixed(2)} casts ${r.casts.toFixed(2)} dmgCasts ${r.damagingCasts.toFixed(2)} abilityHits ${r.abilityHits.toFixed(2)} avgTargets ${r.avgAbilityTargets.toFixed(2)}/${r.avgCastTargets.toFixed(2)} physMult ${r.physicalMult.toFixed(3)} magMult ${r.magicMult.toFixed(3)} manaFactor ${r.manaFactor.toFixed(2)}`);
  console.log(`   bySource ${Object.entries(r.bySource).map(([k, v]: any) => `${k} ${v.toFixed(0)}`).join(' ')}   physDealt ${r.physicalDealt.toFixed(0)} attackDealt ${r.attackDealt.toFixed(0)}`);
  console.log(`   abilities ${(['Q', 'W', 'E', 'R'] as const).map((s) => { const u = r.abilities[s]; return `${s}: r${u.rank} cd ${u.cooldown.toFixed(1)} casts ${u.casts.toFixed(2)} tg ${u.targets}${s === 'R' ? ` avail ${u.availability.toFixed(2)}` : ''}`; }).join(' | ')}`);
  console.log(`   +10 AD → +${dAD.toFixed(1)} dmg → ${(350 / dAD).toFixed(2)} g/dmg | +20 AP → +${dAP.toFixed(1)} → ${(400 / dAP).toFixed(2)} g/dmg | +10% AS → +${dAS.toFixed(1)} → ${(250 / dAS).toFixed(2)} g/dmg | +5 AH → +${dAH.toFixed(1)} → ${(250 / dAH).toFixed(2)} | +150 HP → +${dHP.toFixed(0)} E → ${(400 / dHP).toFixed(3)} g/EHP (2.667 g per raw HP)`);
}
