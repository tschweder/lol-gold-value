/** The target dummy: preset, every field, and what it takes after mitigation. */
import type { DamageReport } from '@/engine/damage';
import { NumberStepper } from '@/components/NumberStepper';
import { cx, fmtGold, fmtNum, fmtPct } from '@/lib/format';
import { FIELDS, type FieldDef, type useDamageState } from './state';

export function DummyPanel({ st, report }: { st: ReturnType<typeof useDamageState>; report: DamageReport }) {
  const groups = [...new Set(st.presets.map((p) => p.group))];
  const m = report.mitigation;
  const dr = st.target.damageReductionPercent ?? 0;
  return (
    <section className="dpanel" aria-label="Target dummy" data-testid="dummy">
      <header className="dpanel__head">
        <h3>Target dummy</h3>
        {st.isCustom ? <span className="tag" data-testid="dummy-custom">custom</span> : <span className="tag">preset</span>}
        {st.isCustom && <button type="button" className="btn btn--ghost btn--sm" onClick={st.resetDummy} data-testid="dummy-reset">Reset</button>}
      </header>
      <label className="dfield dfield--wide">
        <span className="dfield__label">Preset</span>
        <select className="dselect" value={st.preset.id} onChange={(e) => st.setPreset(e.target.value)} data-testid="dummy-preset">
          {groups.map((g) => <optgroup key={g} label={g}>{st.presets.filter((p) => p.group === g).map((p) => <option key={p.id} value={p.id}>{p.label} · {fmtGold(p.target.maxHealth)} HP, {p.target.armor} AR, {p.target.magicResist} MR</option>)}</optgroup>)}
        </select>
      </label>
      {FIELDS.map((f: FieldDef) => {
        const v = (st.target[f.key] as number | undefined) ?? 0;
        const changed = v !== ((st.base[f.key] as number | undefined) ?? 0);
        return (
          <div className={cx('dfield x-only', changed && 'is-changed')} key={f.param}>
            <span className="dfield__label" id={`df-${f.param}`}>{changed && <span className="tun__dot" aria-hidden />}{f.label}</span>
            <NumberStepper labelledBy={`df-${f.param}`} value={v} min={f.min} max={f.key === 'bonusHealth' ? st.target.maxHealth : f.max} step={f.step} unit={f.unit} onChange={(n) => st.setField(f, n)} testid={`dummy-${f.param}`} />
          </div>
        );
      })}
      <p className="dmit" data-testid="mitigation">
        Takes <strong className="num dt-physical">{fmtPct(m.physical)}</strong> of physical and <strong className="num dt-magic">{fmtPct(m.magic)}</strong> of magic damage{dr > 0 ? <>, <strong className="num">{fmtPct(1 - dr / 100)}</strong> of true damage</> : <>; true damage in full</>}.
        <span className="dmit__sub"> After your penetration: <span className="num">{fmtNum(m.effectiveArmor, 0)}</span> effective armor, <span className="num">{fmtNum(m.effectiveMagicResist, 0)}</span> effective magic resist.</span>
      </p>
    </section>
  );
}
