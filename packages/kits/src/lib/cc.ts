// Crowd control, self-shield and dash evidence per ability (rune / item encodings: requires { hasImmobilize, hasSelfShield, hasDash }).
// Two sources, read as data only:
//   - the wiki ability templates (wiki-cache/<Champion>/<slot><n>.wikitext): the effect keywords of the description fields
//     ({{tip|stun}}, {{tip|airborne|knocks up}} ...), skipping keywords that only name a condition ("against airborne targets")
//   - the bin spell tags of the slot's root spell object (Trait_ImmobilizingCCSpell, Trait_KnockBack, Trait_PlayerSelectedDashDirection,
//     PositiveEffect_Teleport, Trait_Shield ...)
// Disagreements are settled by hand in src/cc-overrides.ts (listed in REVIEW.md).
import fs from 'node:fs';
import path from 'node:path';
import { parseFields } from '../../scripts/wiki-lib.ts';

export type CC = 'stun' | 'root' | 'knockup' | 'knockback' | 'pull' | 'suppression' | 'charm' | 'fear' | 'taunt' | 'sleep' | 'polymorph' | 'silence' | 'slow' | 'blind' | 'ground';
export const IMMOBILIZE: ReadonlySet<CC> = new Set(['stun', 'root', 'knockup', 'knockback', 'pull', 'suppression', 'charm', 'fear', 'taunt', 'sleep', 'polymorph']);
export const CC_ORDER: CC[] = ['stun', 'root', 'knockup', 'knockback', 'pull', 'suppression', 'charm', 'fear', 'taunt', 'sleep', 'polymorph', 'silence', 'slow', 'blind', 'ground'];

export interface WikiEvidence { cc: Set<CC>; dash: boolean; blink: boolean; shield: boolean; shieldSelf: boolean; templates: string[] }
export interface BinEvidence { immobilize: boolean; knockback: boolean; dash: boolean; blink: boolean; shield: boolean; tags: string[] }

/** words just before a keyword that make it a condition, not an effect the ability applies */
const CONDITION = /(against|vs\.?|versus|affected by|while|if|when|already|immune to|immunity to|cannot be|can't be|that are|who are|being|by any|remove|removes|removing|cleanse|cleanses|ignores?|bonus damage to|instead of|non-|un-|reduc\w*|duration of|after|from|each|whenever|or)\s*(an?\s+|the\s+|all\s+|any\s+|enemy\s+|enemies\s+|champions?\s+|targets?\s+|units?\s+|\w+'s\s+)*$/i;

function keywordOf(a: string, disp: string): CC | 'dash' | 'blink' | 'shield' | null {
  const k = a.toLowerCase().trim(), d = disp.toLowerCase();
  if (/^stun/.test(k)) return 'stun';
  if (/^(root|snare)/.test(k)) return 'root';
  if (k === 'airborne') {
    if (/\bpull/.test(d)) return 'pull';
    if (/\bup\b|knockup|knock-up/.test(d)) return 'knockup';
    if (/back|aside|away|knocking|knocked|knocks|knockback/.test(d)) return 'knockback';
    return null; // plain "airborne" / "displacement": a condition or a generic word
  }
  if (/^knock ?up/.test(k)) return 'knockup';
  if (/^knock ?back/.test(k)) return 'knockback';
  if (/^pull/.test(k)) return 'pull';
  if (/^suppress/.test(k)) return 'suppression';
  if (/^charm/.test(k)) return 'charm';
  if (/^(fear|flee|terrif)/.test(k)) return 'fear';
  if (/^taunt/.test(k)) return 'taunt';
  if (/^(sleep|drowsy)/.test(k)) return 'sleep';
  if (/^polymorph/.test(k)) return 'polymorph';
  if (/^silence/.test(k)) return 'silence';
  if (/^slow(s|ed|ing)?$/.test(k)) return 'slow';
  if (/^blind/.test(k)) return 'blind';
  if (/^ground(ed)?$/.test(k)) return 'ground';
  if (/^(dash|dashes|dashing|lunge|lunges|lunging|leap|leaps)$/.test(k)) return 'dash';
  if (/^blinks?$|^blinking$/.test(k)) return 'blink';
  if (/^shields?$/.test(k)) return 'shield';
  return null;
}

export function wikiEvidence(cacheDir: string, files: string[]): WikiEvidence {
  const ev: WikiEvidence = { cc: new Set(), dash: false, blink: false, shield: false, shieldSelf: false, templates: [] };
  for (const f of files) {
    const p = path.join(cacheDir, f);
    if (!fs.existsSync(p)) continue;
    ev.templates.push(f);
    const fields = parseFields(fs.readFileSync(p, 'utf8'));
    const text = Object.entries(fields).filter(([k]) => /^description\d*$/.test(k)).map(([, v]) => v).join(' \n ');
    let condEnd = -1; // end of the last keyword that was a condition: a list after it ("while grounded or polymorphed") is one too
    for (const m of text.matchAll(/\{\{tip\|([^|{}]+)(?:\|([^|{}]+))?[^{}]*\}\}/gi)) {
      const kw = keywordOf(m[1], m[2] ?? m[1]);
      const between = condEnd >= 0 ? text.slice(condEnd, m.index!).replace(/'''?/g, '') : 'x';
      if (condEnd >= 0 && /^[\s,]*(,|or|and|nor|\/)?\s*$/i.test(between)) { condEnd = m.index! + m[0].length; continue; }
      condEnd = -1;
      if (!kw) continue;
      const before = text.slice(Math.max(0, m.index! - 60), m.index!).replace(/\{\{[^{}]*\}\}/g, ' ').replace(/'''?/g, '');
      if (CONDITION.test(before)) { condEnd = m.index! + m[0].length; continue; }
      if (kw === 'dash') ev.dash = true;
      else if (kw === 'blink') ev.blink = true;
      else if (kw === 'shield') {
        ev.shield = true;
        const sentence = text.slice(Math.max(0, text.lastIndexOf('.', m.index!) + 1), text.indexOf('.', m.index!) + 1 || undefined);
        if (/\b(you|your|himself|herself|itself|themselves|self|him|her|them)\b|'''[A-Z]/.test(sentence) && !/\ballied champion\b(?![^.]*\b(himself|herself|themselves|yourself|or self)\b)/i.test(sentence)) ev.shieldSelf = true;
      } else ev.cc.add(kw);
    }
  }
  return ev;
}

export function binEvidence(tags: string[]): BinEvidence {
  const t = new Set(tags);
  return {
    immobilize: t.has('Trait_ImmobilizingCCSpell') || t.has('Trait_ImmobilizingCCAbility') || t.has('Trait_SwapsIntoImmobilizingCCAbility') || t.has('Trait_KnockBack'),
    knockback: t.has('Trait_KnockBack'),
    dash: t.has('Trait_PlayerSelectedDashDirection') || t.has('PositiveEffect_MoveBlock'),
    blink: t.has('PositiveEffect_Teleport'),
    shield: t.has('Trait_Shield') || t.has('Trait_PassiveShield'),
    tags,
  };
}
