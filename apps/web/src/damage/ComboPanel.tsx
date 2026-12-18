/** The manual combo: a sequence of casts against the dummy, step by step, editable by keyboard. */
import { useRef, useState, type KeyboardEvent } from 'react';
import type { ChampionKit } from '@/engine';
import type { ComboToken, DamageReport } from '@/engine/damage';
import { Kbd } from '@/components/ui';
import { Help } from '@/components/Popover';
import { RuneIcon } from '@/runes/RuneEditor';
import { clamp, cx, fmtNum } from '@/lib/format';
import { dmg, TOKEN_NAME } from './shared';

export function ComboPanel({ report, curHp, maxHp, combo, setCombo, kit }: { report: DamageReport; curHp: number; maxHp: number; combo: ComboToken[] | null; setCombo: (c: ComboToken[] | null) => void; kit: ChampionKit }) {
  const seq = report.combo.sequence as ComboToken[];
  const [sel, setSel] = useState<number | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const focusChip = (i: number) => requestAnimationFrame(() => listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-chip]')[i]?.focus());
  const edit = (next: ComboToken[], focus?: number) => { setCombo(next); if (focus !== undefined) { setSel(focus); focusChip(focus); } };
  const remove = (i: number) => edit(seq.filter((_, j) => j !== i), Math.max(0, Math.min(i, seq.length - 2)));
  const move = (i: number, d: number) => { const j = i + d; if (j < 0 || j >= seq.length) return; const n = [...seq]; [n[i], n[j]] = [n[j], n[i]]; edit(n, j); };
  const onKey = (e: KeyboardEvent, i: number) => {
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(i); }
    else if (e.shiftKey && e.key === 'ArrowLeft') { e.preventDefault(); move(i, -1); }
    else if (e.shiftKey && e.key === 'ArrowRight') { e.preventDefault(); move(i, 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); focusChip(Math.max(0, i - 1)); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); focusChip(Math.min(seq.length - 1, i + 1)); }
  };
  const ability = (t: string) => report.abilities.find((a) => a.slot === t);
  const typeOf = (t: string): string => {
    if (t === 'A') return 'physical';
    const a = ability(t);
    const by: Record<string, number> = {};
    for (const l of a?.lines ?? []) if (l.kind === 'damage') by[l.damageType ?? 'true'] = (by[l.damageType ?? 'true'] ?? 0) + l.afterMitigation;
    return Object.entries(by).sort((x, y) => y[1] - x[1])[0]?.[0] ?? 'none';
  };
  const c = report.combo;
  const killAt = c.steps.findIndex((s) => s.remainingHealth <= 0 && !s.afterKill);
  const overkill = c.overkill ?? Math.max(0, c.total - curHp);
  const tokenAt = (i: number) => seq[i] ?? c.steps[i]?.what ?? '';
  const runeIds = new Map((report.runeProcs ?? []).map((p) => [p.name, p.runeId]));
  const procsAt = (i: number) => (c.steps[i]?.what ?? '').split(' + ').filter((w) => runeIds.has(w));
  const isToggle = (t: string) => t !== 'A' && !!ability(t)?.toggle && (ability(t)?.totalAfterMitigation ?? 0) < 0.5;
  const togglesOn = [...new Set(seq.filter(isToggle))];
  void kit;
  const pct = (v: number) => `${clamp((v / maxHp) * 100, 0, 100)}%`;
  let before = curHp;
  return (
    <section className="dcombo" aria-label="Combo against the dummy" data-testid="combo">
      <div className="dcombo__head">
        <h3>Combo</h3>
        <p className="dcombo__result" aria-live="polite">
          <strong className="num" data-testid="combo-total">{dmg(c.total)}</strong> damage — <span className="num">{fmtNum(c.percentOfCurrentHealth, 0)}%</span> of the dummy’s <span className="num">{dmg(curHp)}</span> health
          {togglesOn.length > 0 && <span className="dcombo__toggles" data-testid="combo-toggles"> · {togglesOn.map((t) => `${ability(t)?.name} on: ${dmg(ability(t)?.toggle?.damagePerSecond ?? 0)} per second, not in the total`).join('; ')}</span>}
          {c.kills ? <span className="dcombo__kill" data-testid="combo-kills"> · kills on step {killAt + 1} ({c.steps[killAt]?.what}){overkill > 0.5 && <>, <span className="num">{dmg(overkill)}</span> overkill</>}</span> : <span className="dim" data-testid="combo-left"> · leaves <span className="num">{dmg(curHp - c.total)}</span></span>}
        </p>
      </div>
      <div className="dhp" role="img" aria-label={`Dummy health ${dmg(curHp)} of ${dmg(maxHp)}; the combo deals ${dmg(c.total)}${c.kills ? ' and kills it' : ''}`} data-testid="dummy-bar">
        <span className="dhp__missing" style={{ left: pct(curHp), width: `calc(100% - ${pct(curHp)})` }} />
        <span className="dhp__left" style={{ width: pct(Math.max(0, curHp - c.total)) }} />
        {c.steps.map((s, i) => {
          const from = before; before = s.remainingHealth;
          if (from <= 0 || s.afterKill) return null;
          return <span key={i} className={cx('dhp__seg', `dt-bg-${typeOf(tokenAt(i))}`)} style={{ left: pct(s.remainingHealth), width: pct(from - s.remainingHealth) }} title={`${i + 1}. ${s.what}: ${dmg(s.damage)}`}><span className="dhp__tok">{tokenAt(i)}</span></span>;
        })}
        {c.kills && <span className="dhp__kill" data-testid="kill-marker" title="Dead"><span>✕ kills</span></span>}
      </div>
      <div className="dcombo__edit">
        <ol className="dchips" ref={listRef} aria-label="Combo sequence (Delete removes, Shift+arrows reorder)">
          {seq.map((t, i) => (
            <li key={`${i}-${t}`}>
              <button type="button" data-chip className={cx('dchip', `dt-bd-${typeOf(t)}`, sel === i && 'is-selected', c.steps[i]?.afterKill && 'is-after')} onClick={() => setSel(sel === i ? null : i)} onKeyDown={(e) => onKey(e, i)}
                aria-pressed={sel === i} aria-label={`Step ${i + 1}: ${c.steps[i]?.what ?? t}, ${dmg(c.steps[i]?.damage ?? 0)} damage${c.steps[i]?.afterKill ? ', after the dummy is dead' : ''}`} title={c.steps[i]?.what} data-testid="combo-chip">
                <span className="dchip__tok">{t}</span>{procsAt(i).map((w) => <span key={w} className="dchip__rune" title={`${w} fires on this step`} data-testid="combo-rune-proc" data-rune={runeIds.get(w)}><RuneIcon id={runeIds.get(w)!} size={16} title={w} /></span>)}<span className="num dchip__dmg">{isToggle(t) ? `${dmg(ability(t)?.toggle?.damagePerSecond ?? 0)}/s` : dmg(c.steps[i]?.damage ?? 0)}</span>
              </button>
            </li>
          ))}
          {seq.length === 0 && <li className="muted small">Empty — add steps.</li>}
        </ol>
        {sel !== null && sel < seq.length && (
          <span className="dchips__tools" data-testid="chip-tools">
            <button type="button" className="btn btn--sm" onClick={() => move(sel, -1)} disabled={sel === 0} aria-label="Move step left">◂</button>
            <button type="button" className="btn btn--sm" onClick={() => move(sel, 1)} disabled={sel >= seq.length - 1} aria-label="Move step right">▸</button>
            <button type="button" className="btn btn--sm" onClick={() => remove(sel)} aria-label="Remove step" data-testid="chip-remove">Remove</button>
          </span>
        )}
        <span className="dchips__add" role="group" aria-label="Add a step">
          {(['Q', 'W', 'E', 'R', 'A'] as ComboToken[]).map((t) => {
            const a = ability(t);
            const off = t !== 'A' && (!a || a.rank === 0);
            return <button key={t} type="button" className="btn btn--sm dchip-add" disabled={off || seq.length >= 24} onClick={() => edit([...seq, t])} title={off ? 'Not learned at this level' : isToggle(t) ? `Turn ${a?.name} on (shown per second, not added)` : `Add ${TOKEN_NAME[t] ?? a?.name}`} data-testid={`add-${t}`}>+ {t}{isToggle(t) ? ' on' : ''}</button>;
          })}
          {combo !== null && <button type="button" className="btn btn--ghost btn--sm" onClick={() => { setSel(null); setCombo(null); }} data-testid="combo-default">Default combo</button>}
        </span>
      </div>
      <div className="help-line dcombo__hint"><Help title="How the combo works" label="How the combo works" testid="combo-help" align="left"><p>Select a step: <Kbd>Del</Kbd> removes it, <Kbd>Shift</Kbd> <Kbd>←</Kbd> <Kbd>→</Kbd> moves it. Each step is one cast at the dummy’s health at that moment (executes and missing-health damage follow it); cooldowns and resources are not checked. A toggle step turns the toggle on: its damage is per second and not added.</p></Help></div>
    </section>
  );
}
