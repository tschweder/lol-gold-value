// buildStyle (ADDITIVE, release-fixlist D6): how a champion is actually itemised. Selects the engine's standard-loadout template.
//
// Evidence, in the order it is trusted (all from the raw snapshot — nothing remembered):
//   rec   the game's own recommended items: bin `ItemRecommendationOverrideSet` of the champion, Summoner's Rift context (map 11);
//         when the champion has no Rift override, the ARAM / Arena overrides are used and marked as weaker. The generic
//         "{ad33a648}" mode set is ignored (it is one template per class, identical for e.g. Tryndamere and Master Yi).
//         Items are classified by their stats in data/generated/items.json (crit chance -> crit; attack speed without crit or
//         health -> on-hit; lethality -> lethality; heal-and-shield power or support mana regen -> enchanter; health / resistances
//         without damage -> tank; ability power -> AP; attack damage with health or resistances -> bruiser).
//         The first recommended range weighs 3, the second 2, later ranges 1; boots, starters and items no longer in the game are skipped.
//   kit   the kit itself: AP share of ability + passive damage at a neutral stat line (100 AP vs 100 bonus AD), parts that scale
//         with critical strike chance (canCrit), a persistent on-hit passive, ally heals / shields.
//   class Data Dragon tags, wiki class (Module:ChampionData `role`), client `tacticalInfo.damageType`, bin tool data role.
// The decision rule is `decideStyle` below; champions where the sources disagree are settled by hand in src/buildstyle-decisions.ts,
// each with the reason, and are listed in REVIEW.md.
import fs from 'node:fs';
import path from 'node:path';
import type { ChampionKit, EffectPart } from '../types.ts';
import { RAW, ROOT, readJson } from './util.ts';

export type BuildStyle = NonNullable<ChampionKit['buildStyle']>;
export type ItemCat = 'crit' | 'onhit' | 'lethality' | 'enchanter' | 'tank' | 'ap' | 'apHealth' | 'bruiser' | 'ad';

interface ItemRow { id: number; name: string; class: string; stats: Record<string, number>; tags: string[] }
let _items: Map<number, ItemRow> | null = null;
function items(): Map<number, ItemRow> {
  if (_items) return _items;
  const p = path.join(ROOT, 'data', 'generated', 'items.json');
  _items = new Map((fs.existsSync(p) ? readJson(p).items : []).map((i: ItemRow) => [i.id, i]));
  return _items;
}
export function itemCategory(it: ItemRow): ItemCat | null {
  const s = it.stats ?? {};
  if (it.class !== 'legendary') return null;
  const ad = s.attackDamage ?? 0, ap = s.abilityPower ?? 0, hp = s.health ?? 0, res = (s.armor ?? 0) + (s.magicResist ?? 0);
  if ((s.healShieldPowerPercent ?? 0) > 0 || ((s.baseManaRegenPercent ?? 0) >= 100 && ad === 0)) return 'enchanter';
  if ((s.critChancePercent ?? 0) > 0 || it.tags.includes('CriticalStrike')) return 'crit';      // the tag catches Yun Tal Wildarrows (crit granted by its passive)
  if ((s.attackSpeedPercent ?? 0) >= 25 && hp === 0) return 'onhit';
  if ((s.lethality ?? 0) > 0) return 'lethality';
  if (ad === 0 && ap === 0 && !it.tags.includes('Damage') && !it.tags.includes('SpellDamage') && (hp > 0 || res > 0)) return 'tank';
  if (ap > 0 && ad === 0) return hp > 0 || res > 0 ? 'apHealth' : 'ap';
  if (ad > 0 && (hp > 0 || res > 0)) return 'bruiser';
  if (ad === 0 && ap === 0 && it.tags.includes('Damage')) return 'bruiser';      // Sterak's Gage: health + base-AD passive
  if (ad > 0) return 'ad';
  return null;
}

export interface RecEvidence {
  source: 'rift' | 'aram' | 'arena' | 'none';
  items: string[];                         // names, in recommendation order (boots and starters skipped)
  removedItems: number;                    // recommended ids that are no longer in the item table (the override is older than the item set)
  share: Record<ItemCat, number>;          // weighted share of the classified items
  apGoldShare: number | null;              // AP gold / (AP + AD gold) over the recommended items
}
export function recommendations(bin: any): RecEvidence {
  const empty = (): Record<ItemCat, number> => ({ crit: 0, onhit: 0, lethality: 0, enchanter: 0, tank: 0, ap: 0, apHealth: 0, bruiser: 0, ad: 0 });
  const set: any = Object.values(bin).find((v: any) => v && v.__type === 'ItemRecommendationOverrideSet');
  const pick = (pred: (c: any) => boolean) => (set?.mOverrides ?? []).filter((o: any) => (o.mOverrideContexts ?? []).some(pred));
  let source: RecEvidence['source'] = 'none';
  // Rift: the default (position-less) override when there is one, else the per-position overrides
  let ovs: any[] = pick((c) => c.mMapID === 11 && c.mModeNameStringId === 'CLASSIC' && c.mPosition === undefined);
  if (!ovs.length) ovs = pick((c) => c.mMapID === 11 && String(c.mPosition ?? '').toLowerCase() !== 'utility');
  if (!ovs.length) ovs = pick((c) => c.mMapID === 11);
  ovs = ovs.filter((o: any) => (o.mRecItemRanges ?? []).length > 0);
  if (ovs.length) source = 'rift';
  else if ((ovs = pick((c) => c.mMapID === 12 && c.mModeNameStringId === 'ARAM')).length) source = 'aram';
  else if ((ovs = pick((c) => c.mMapID === 30)).length) source = 'arena';
  const share = empty();
  const names: string[] = [];
  let removed = 0, total = 0, apGold = 0, adGold = 0;
  for (const o of ovs) {
    let rangeNo = 0;
    for (const range of o.mRecItemRanges ?? []) {
      const rows: ItemRow[] = [];
      for (const ref of range.items ?? []) {
        const raw = Number(String(ref).replace('Items/', ''));
        const it = items().get(raw > 100000 ? raw % 10000 : raw);
        if (!it) { if (raw > 2999 && raw % 10000 > 2999) removed++; continue; }
        if (it.class !== 'legendary') continue;
        rows.push(it);
      }
      if (!rows.length) continue;
      const w = (rangeNo === 0 ? 3 : rangeNo === 1 ? 2 : 1) / ovs.length;
      rangeNo++;
      for (const it of rows) {
        const cat = itemCategory(it);
        if (!names.includes(it.name)) names.push(it.name);
        if (!cat) continue;
        share[cat] += w / rows.length; total += w / rows.length;
        apGold += (it.stats.abilityPower ?? 0) * 20 * w / rows.length;
        adGold += (it.stats.attackDamage ?? 0) * 35 * w / rows.length;
      }
    }
  }
  if (total > 0) for (const k of Object.keys(share) as ItemCat[]) share[k] = Math.round((share[k] / total) * 100) / 100;
  if (total === 0) source = 'none';
  return { source, items: names, removedItems: removed, share, apGoldShare: apGold + adGold > 0 ? Math.round((apGold / (apGold + adGold)) * 100) / 100 : null };
}

export interface KitEvidence { apShare: number | null; critParts: number; critPassive: boolean; onHitPassive: boolean; allySupportParts: number; damageParts: number }
/**
 * AP share of what the kit gains from 100 AP versus 100 bonus AD in a 10 s fight: every part weighted by its casts
 * (1 + 10 s / cooldown at max rank, at most 6; ultimates once), basic attacks included (0.7 attacks per second x autoUptime,
 * 100% AD each, plus the on-hit passive on each of them).
 * critParts = parts that scale with critical strike chance; critPassive = the passive's own text grants or scales with crit chance.
 */
export function kitEvidence(kit: Pick<ChampionKit, 'abilities' | 'passive' | 'base' | 'autoUptime'>, passiveText = ''): KitEvidence {
  let ap = 0, ad = 0, crit = 0, ally = 0, dmg = 0;
  const attacks = 0.7 * kit.autoUptime * 10;
  const visit = (p: EffectPart, times: number) => {
    if (p.kind !== 'damage') { if (p.recipient === 'ally') ally++; return; }
    dmg++;
    if (p.canCrit) crit++;
    const w = times * (p.hitShare ?? 1) * (p.perSecond ? Math.min(p.duration ?? 3, 5) : 1);
    for (const r of p.ratios) {
      const c = Array.isArray(r.coeff) ? r.coeff[r.coeff.length - 1] : r.coeff;
      if (r.stat === 'ap') ap += c * 100 * w;
      else if (r.stat === 'bonusAd' || r.stat === 'ad' || r.stat === 'baseAd') ad += c * 100 * w;
      for (const cs of r.coeffScaling ?? []) {
        // "+x% of max health per 100 AP": worth about 20 damage per 1% against a 2000 HP target
        const k = (Array.isArray(cs.coeff) ? cs.coeff[cs.coeff.length - 1] : cs.coeff) * 100 * 2000 * w;
        if (cs.stat === 'ap') ap += k; else if (cs.stat === 'bonusAd' || cs.stat === 'ad') ad += k;
      }
    }
  };
  ad += attacks * 100;
  for (const s of ['Q', 'W', 'E', 'R'] as const) {
    const a = kit.abilities[s];
    const cd = a.charges ? a.charges.recharge[a.charges.recharge.length - 1] : a.cooldown[a.cooldown.length - 1];
    const times = s === 'R' && !a.isToggle && cd >= 20 ? 1 : a.isToggle ? 1 : Math.min(6, 1 + 10 / Math.max(cd, 1));
    a.parts.forEach((p) => visit(p, times));
  }
  const pt = kit.passive?.trigger;
  kit.passive?.parts.forEach((p) => visit(p, pt === 'onHit' ? attacks : pt === 'perSecond' ? 10 : 3));
  ap = Math.max(0, ap); ad = Math.max(0, ad);
  return {
    apShare: ap + ad > 0 ? Math.round((ap / (ap + ad)) * 100) / 100 : null, critParts: crit,
    critPassive: /critical strike chance|crit chance/i.test(passiveText.replace(/<[^>]+>/g, ' ')),
    onHitPassive: pt === 'onHit', allySupportParts: ally, damageParts: dmg,
  };
}

export interface ClassEvidence { tags: string[]; attackType: 'melee' | 'ranged'; wikiClass: string | null; wikiAdaptive: string | null; clientDamageType: string | null; toolRole: string | null; gameFlagAdaptive: 'physical' | 'magic' }
let _wiki: Record<string, { cls: string | null; adaptive: string | null }> | null = null;
function wikiModule(): Record<string, { cls: string | null; adaptive: string | null }> {
  if (_wiki) return _wiki;
  _wiki = {};
  const p = path.join(RAW, 'wiki', 'ChampionData.lua');
  if (!fs.existsSync(p)) return _wiki;
  const blocks = fs.readFileSync(p, 'utf8').split(/\n  \["[^"]+"\] = \{/);
  for (const body of blocks.slice(1)) {
    const api = /\["apiname"\]\s*=\s*"([^"]+)"/.exec(body)?.[1];
    if (!api) continue;
    const role = /\["role"\]\s*=\s*\{([^}]*)\}/.exec(body)?.[1];
    _wiki[api] = { cls: role ? role.replace(/"/g, '').replace(/\s+/g, '').replace(/,/g, '+') : null, adaptive: /\["adaptivetype"\]\s*=\s*"([^"]+)"/.exec(body)?.[1] ?? null };
  }
  return _wiki;
}
export function classEvidence(id: string, dd: any, root: any, client: any, attackType: 'melee' | 'ranged'): ClassEvidence {
  const w = wikiModule()[id] ?? wikiModule()[dd.id];
  return {
    tags: dd.tags, attackType,
    wikiClass: w?.cls ?? null, wikiAdaptive: w?.adaptive ?? null,
    clientDamageType: client?.tacticalInfo?.damageType ?? null,
    toolRole: root?.characterToolData?.roles ?? null,
    gameFlagAdaptive: root?.mAdaptiveForceToAbilityPowerWeight ? 'magic' : 'physical',
  };
}

export interface StyleEvidence { rec: RecEvidence; kit: KitEvidence; cls: ClassEvidence }
export interface StyleDecision { style: BuildStyle; adaptive: 'physical' | 'magic'; by: 'rec' | 'kit+class'; why: string; votes: { rec: BuildStyle | null; kit: BuildStyle } }

/** What the recommended items alone say (null when there are none). */
export function styleFromRec(e: StyleEvidence): BuildStyle | null {
  const r = e.rec;
  if (r.source === 'none') return null;
  const s = r.share;
  // plain AD items (Eclipse, hydras, Manamune ...) side with lethality for champions whose first tag is Assassin, else with bruiser
  const leth = s.lethality + (e.cls.tags[0] === 'Assassin' ? s.ad : 0);
  const bru = s.bruiser + (e.cls.tags[0] === 'Assassin' ? 0 : s.ad);
  if (s.enchanter >= 0.25 && s.enchanter >= s.tank - 0.1) return 'enchanter';
  if (s.tank >= 0.45) return 'tank';
  if (s.crit >= 0.35 && s.crit >= s.onhit) return 'crit';
  if (s.onhit >= 0.3 && s.onhit >= bru) return 'onhit';
  if (s.crit >= 0.3) return 'crit';
  if ((r.apGoldShare ?? 0) >= 0.6) return apStyle(e);
  if (leth >= 0.3 && leth >= bru) return 'lethality';
  if (s.tank >= 0.3 && e.cls.tags[0] === 'Tank') return 'tank';
  return 'bruiser';
}
/** An AP build is 'ap-bruiser' for champions whose first Data Dragon tag is Fighter or Tank (they stand in melee range and buy AP with health), else 'mage'. */
export const apStyle = (e: StyleEvidence): BuildStyle => (e.cls.tags[0] === 'Fighter' || e.cls.tags[0] === 'Tank' ? 'ap-bruiser' : 'mage');
/** What the kit and the class data alone say. */
export function styleFromKit(e: StyleEvidence, archetype: ChampionKit['archetype']): BuildStyle {
  // AP kit: the kit gains more from AP than from AD AND the game calls the champion a magic-damage dealer (client damage type or adaptive flag)
  const magicClass = e.cls.clientDamageType === 'kMagic' || e.cls.gameFlagAdaptive === 'magic';
  const magicBoth = e.cls.clientDamageType === 'kMagic' && e.cls.gameFlagAdaptive === 'magic';
  const apKit = e.kit.apShare === null ? magicClass : (e.kit.apShare >= 0.6 && magicClass) || (e.kit.apShare >= 0.35 && magicBoth);
  const critKit = e.kit.critParts >= 1 || e.kit.critPassive;
  if (archetype === 'enchanter') return 'enchanter';
  if (archetype === 'tank') return 'tank';
  if (archetype === 'marksman') return apKit ? (e.kit.onHitPassive ? 'onhit' : 'mage') : 'crit';
  if (archetype === 'mage') return apKit || magicClass ? 'mage' : 'lethality';
  if (archetype === 'assassin') return apKit ? 'mage' : 'lethality';
  // fighter
  if (apKit) return apStyle(e);
  if (critKit && /Skirmisher/.test(e.cls.wikiClass ?? '')) return 'crit';
  return 'bruiser';
}
const AP_STYLES: BuildStyle[] = ['mage', 'ap-bruiser', 'enchanter'];
export function decideStyle(e: StyleEvidence, archetype: ChampionKit['archetype'], currentAdaptive: 'physical' | 'magic'): StyleDecision {
  const rec = styleFromRec(e), kit = styleFromKit(e, archetype);
  // the Rift recommendation is the game's own statement; weaker sources (ARAM / Arena sets) only decide when they agree with the kit
  const useRec = rec !== null && (e.rec.source === 'rift' || rec === kit);
  const style = useRec ? rec! : kit;
  return { style, adaptive: adaptiveFor(style, e, currentAdaptive), by: useRec ? 'rec' : 'kit+class', why: useRec ? `recommended items (${e.rec.source})` : `kit and class (${rec === null ? 'no recommended items in the bin' : `recommended items only for ${e.rec.source}, and they say ${rec}`})`, votes: { rec, kit } };
}
/**
 * adaptive = the damage type of the standard build (what adaptive force turns into once items are bought): magic for the AP
 * styles, physical for crit / lethality / bruiser, by the recommended items (and the client damage type on a tie) for on-hit;
 * tank and enchanter keep the first pass's value (game flag, or the kit ratios for AP-only kits).
 */
export function adaptiveFor(style: BuildStyle, e: StyleEvidence, currentAdaptive: 'physical' | 'magic'): 'physical' | 'magic' {
  if (style === 'mage' || style === 'ap-bruiser') return 'magic';
  if (style === 'crit' || style === 'lethality' || style === 'bruiser') return 'physical';
  if (style === 'onhit') {
    const a = e.rec.apGoldShare;
    if (a !== null && e.rec.source === 'rift') return a >= 0.55 ? 'magic' : a <= 0.4 ? 'physical' : e.cls.clientDamageType === 'kMagic' ? 'magic' : 'physical';
    return e.cls.clientDamageType === 'kMagic' || e.cls.gameFlagAdaptive === 'magic' ? 'magic' : 'physical';
  }
  return currentAdaptive;
}
