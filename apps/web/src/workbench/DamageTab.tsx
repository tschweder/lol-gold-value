/**
 * Workbench · Damage (lazy, mounted only while shown): "Over a fight" (the played pixel dummy and the model's DPS)
 * and "One cast each" (ability cards); Expert adds the combo and the dummy and caster panels. Level, items and runes
 * come from the loadout — they are not repeated here.
 */
import type { ChampionKit } from '@/engine';
import { useQuery } from '@/state/url';
import { useExpert } from '@/state/expert';
import { Tabs, TabPanel } from '@/components/Tabs';
import { DpsPanel } from '@/damage/DpsPanel';
import { DummyPanel } from '@/damage/DummyPanel';
import { CasterPanel } from '@/damage/CasterPanel';
import { AbilityCards } from '@/damage/AbilityCards';
import { ComboPanel } from '@/damage/ComboPanel';
import { useDamageReport } from '@/damage/useDamageReport';
import '@/damage/damage.css';

type View = 'fight' | 'cast' | 'combo';

export default function DamageTab({ kit }: { kit: ChampionKit }) {
  const expert = useExpert();
  const { params, set } = useQuery();
  const { st, runes, req, report, curHp } = useDamageReport(kit);
  const raw = params.get('dv');
  const dv: View = raw === 'cast' ? 'cast' : raw === 'combo' && expert ? 'combo' : 'fight';
  if ('error' in report) return <div className="empty empty--error" role="alert"><p className="empty__title">The calculator could not value this setup</p><p className="empty__body">{report.error}</p></div>;
  const views: { id: View; title: string; sum: string; testid: string }[] = [
    { id: 'fight', title: 'Over a fight', sum: 'DPS, time to kill', testid: 'dv-fight' },
    { id: 'cast', title: 'One cast each', sum: 'every ability once', testid: 'dv-cast' },
    ...(expert ? [{ id: 'combo' as View, title: 'Combo', sum: 'your sequence', testid: 'dv-combo' }] : []),
  ];
  const main = (
    <div className="wbd__main">
      <Tabs label="Damage views" className="dsecs wbd__views" idPrefix="dv-" panelId="dvpanel" value={dv} onChange={(v) => set({ dv: v === 'fight' ? null : v })} tabs={views} />
      <TabPanel id="dvpanel" labelledBy={`dv-${dv}`}>
        {dv === 'fight' && <DpsPanel kit={kit} req={req} maxHp={st.target.maxHealth} curHp={curHp} st={st} report={report} />}
        {dv === 'cast' && <AbilityCards kit={kit} st={st} report={report} curHp={curHp} />}
        {dv === 'combo' && <ComboPanel report={report} curHp={curHp} kit={kit} maxHp={st.target.maxHealth} combo={st.combo} setCombo={st.setCombo} />}
      </TabPanel>
    </div>
  );
  if (!expert) return <section className="wbd" aria-label={`${kit.name}: damage`} data-testid="wb-damage">{main}</section>;
  return (
    <section className="wbd wbd--expert" aria-label={`${kit.name}: damage`} data-testid="wb-damage">
      {main}
      <aside className="wbd__side">
        {/* over a fight, the pixel dummy panel is the dummy's settings */}
        {dv !== 'fight' && <DummyPanel st={st} report={report} />}
        <CasterPanel kit={kit} st={st} report={report} runes={runes} show={{ level: false, runes: false }} />
      </aside>
    </section>
  );
}
