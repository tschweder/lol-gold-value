/** The caster: level, ability ranks, crit mode, items, runes and the resulting stats. */
import type { ReactNode } from 'react';
import type { ChampionKit } from '@/engine';
import type { DamageReport } from '@/engine/damage';
import type { RuneState } from '@/state/app';
import { NumberStepper } from '@/components/NumberStepper';
import { Segmented } from '@/components/ui';
import { Help } from '@/components/Popover';
import { RuneEditor } from '@/runes/RuneEditor';
import { fmtNum } from '@/lib/format';
import { legalRanks, rankCaps, SLOTS, type Slot, type useDamageState } from './state';
import { dmg } from './shared';

/**
 * `header`: what the panel's head shows (the champion's name by default); `items`: the items block (the caller owns
 * the slots and the picker); `show`: which loadout controls appear here (the workbench owns level, items and runes).
 */
export function CasterPanel({ kit, st, report, runes, header, items, show = { level: true, runes: true } }: {
  kit: ChampionKit; st: ReturnType<typeof useDamageState>; report: DamageReport; runes: RuneState | null;
  header?: ReactNode; items?: ReactNode; show?: { level?: boolean; runes?: boolean };
}) {
  return (
    <section className="dpanel" aria-label="Caster">
      <header className="dpanel__head">{header ?? <><h3>{kit.name}</h3><span className="muted small">the caster</span></>}</header>
      {show.level && (
        <div className="dfield">
          <span className="dfield__label" id="dmg-lvl">Level</span>
          <NumberStepper labelledBy="dmg-lvl" value={st.level} min={1} max={18} step={1} onChange={st.setLevel} testid="dmg-level" />
        </div>
      )}
      <div className="x-only"><Ranks kit={kit} level={st.level} ranks={report.ranks} custom={!!st.ranks} setRanks={st.setRanks} /></div>
      <div className="dfield dfield--wide x-only">
        <span className="dfield__label">Crits</span>
        <Segmented size="sm" label="Crit handling" value={st.crit} onChange={st.setCrit} options={[{ value: 'none', label: 'None' }, { value: 'expected', label: 'Expected', title: 'Weighted by crit chance' }, { value: 'always', label: 'Always' }]} />
      </div>
      {items}
      {show.runes && <RuneEditor runes={runes} champName={kit.name} compact />}
      <div className="x-only"><CasterStats report={report} /></div>
    </section>
  );
}

function Ranks({ kit, level, ranks, custom, setRanks }: { kit: ChampionKit; level: number; ranks: Record<Slot, number>; custom: boolean; setRanks: (r: Record<Slot, number> | null) => void }) {
  const caps = rankCaps(kit, level);
  const used = SLOTS.reduce((t, s) => t + ranks[s], 0);
  const change = (s: Slot, d: number) => setRanks(legalRanks(kit, level, { ...ranks, [s]: ranks[s] + d }));
  return (
    <div className="dranks" data-testid="ranks">
      <div className="dranks__head"><span className="dfield__label">Ability ranks <Help title="Ability ranks" testid="ranks-help" align="left"><p>R unlocks at 6, 11 and 16; a basic ability can have at most half your level (rounded up) in ranks.</p></Help></span><span className="num small dim" data-testid="rank-points">{used} / {level} points</span>{custom && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setRanks(null)} data-testid="ranks-default">Default</button>}</div>
      <div className="dranks__grid">
        {SLOTS.map((s) => (
          <div className="drank" key={s} data-slot={s}>
            <span className="src-key" title={kit.abilities[s].name}>{s}</span>
            <button type="button" className="stepper__btn" aria-label={`${s} rank down`} disabled={ranks[s] <= 0} onClick={() => change(s, -1)} data-testid={`rank-${s}-down`}>−</button>
            <span className="num drank__value" data-testid={`rank-${s}`}>{ranks[s]}</span>
            <button type="button" className="stepper__btn" aria-label={`${s} rank up`} disabled={ranks[s] >= caps[s] || used >= level} onClick={() => change(s, 1)} data-testid={`rank-${s}-up`}>+</button>
            <span className="drank__max dim">/ {caps[s]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CasterStats({ report }: { report: DamageReport }) {
  const s = report.stats;
  const eff = s.critChancePercentEffective ?? s.critChancePercent ?? 0;
  const rawCrit = s.critChancePercentRaw ?? eff;
  const rows: [string, string, string?][] = [
    ['AD', `${dmg(s.attackDamage ?? 0)}`, s.bonusAttackDamage ? `${dmg(s.baseAttackDamage ?? (s.attackDamage ?? 0) - s.bonusAttackDamage)} base + ${dmg(s.bonusAttackDamage)} bonus` : undefined],
    ['AP', dmg(s.abilityPower ?? 0)],
    ['Attack speed', fmtNum(s.attackSpeed ?? 0, 2)],
    ['Crit chance', rawCrit > eff + 0.05 ? `${dmg(rawCrit)}% → ${dmg(eff)}%` : `${dmg(eff)}%`, rawCrit > eff + 0.05 ? `${dmg(rawCrit - eff)}% over the 100% cap does nothing` : undefined],
    ['Armor pen', s.lethality ? `${dmg(s.lethality)} lethality` : s.armorPenPercent ? `${dmg(s.armorPenPercent)}%` : '0', s.lethality ? `= ${fmtNum(s.armorPenFlat ?? s.lethality, 0)} flat${s.armorPenPercent ? `, + ${dmg(s.armorPenPercent)}%` : ''}` : undefined],
    ['Magic pen', s.magicPenFlat ? `${dmg(s.magicPenFlat)} flat` : s.magicPenPercent ? `${dmg(s.magicPenPercent)}%` : '0', s.magicPenFlat && s.magicPenPercent ? `+ ${dmg(s.magicPenPercent)}%` : undefined],
    ['Ability haste', dmg(s.abilityHaste ?? 0), s.ultimateHaste ? `+${dmg(s.ultimateHaste)} on the ultimate` : undefined],
  ];
  return (
    <dl className="dstats" data-testid="caster-stats">
      {rows.map(([k, v, sub]) => <div key={k} data-stat={k}><dt>{k}</dt><dd className="num">{v}{sub && <small>{sub}</small>}</dd></div>)}
    </dl>
  );
}
