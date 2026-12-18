/** The three tabs of a player's analysis: Items (the point of the feature), Timeline, Totals. */
import { useMemo, useState, type ReactNode } from 'react';
import { useApp } from '@/state/app';
import { useQuery } from '@/state/url';
import { Gold, Segmented } from '@/components/ui';
import { cx, fmtPct } from '@/lib/format';
import type { AnalysisResult } from './analysis';
import type { DamageByType, MatchItemContribution, MatchPayload, MatchRuneContribution, Mitigation } from './contract';
import { RuneIcon, RuneSummary } from '@/runes/RuneEditor';
import { fmtMs, itemEvents } from './riot';
import { Help } from '@/components/Popover';
import { Estimate, ItemById, Measured, MethodPopover, TypeBar, TypeSplit, dsum, fmtN } from './parts';

type Metric = 'damage' | 'mitigated' | 'healing';
const msum = (m: Mitigation) => m.armor + m.mr + m.other;

// ───────────── method text (SPEC-match §2) ─────────────

function MethodText() {
  return (
    <ol className="mmethod">
      <li><strong>Measured first.</strong> Riot reports your damage to champions and damage taken per minute and per type, the stats your champion actually had each minute, and when you bought, sold or combined each item.</li>
      <li><strong>Pieces.</strong> The game is cut at every minute, item change, level-up and skill point; each minute’s measured damage is spread over its pieces by duration.</li>
      <li><strong>Your actual stats.</strong> The fight model runs on your items’ stats plus whatever Riot’s totals show beyond them (runes, shards, champion passives, stacks, buffs) — so it sees your real attack damage, ability power, resistances and penetration. That extra part counts as base &amp; kit. Level and ability ranks are your real ones.</li>
      <li><strong>Target.</strong> The enemy team’s real average armor, magic resist and health at that moment.</li>
      <li><strong>Damage.</strong> Each stat’s share = how much of each damage type the model loses without it, scaled so all stats together claim exactly what they add over the bare champion (the workbench’s rule). An item gets its part of each stat plus its passives’ own damage (procs, amplifiers, penetration). Those fractions are applied to Riot’s <em>measured</em> damage; base &amp; kit is the rest — every minute and the whole game add up to Riot’s numbers exactly.</li>
      <li><strong>Mitigation.</strong> Armor: physical damage taken × your effective armor ÷ 100 (after the enemies’ penetration); magic resist likewise. Each item gets its part of your resistance; shields and damage reduction from item models are added. Riot’s “damage self-mitigated” is shown beside it — Riot does not document what it counts, so the two differ.</li>
      <li><strong>Healing.</strong> Life steal, omnivamp and physical vamp from items × the damage you dealt, plus item heal effects; Riot’s healing from map sources is taken off first. If the model exceeds Riot’s total it is scaled down (a note says so); the remainder is “kit, runes, potions, other”.</li>
      <li><strong>Model value in this build</strong> is the item’s gold valuation for this champion from the rest of Gold Value, in the build it sat in — a yardstick next to its cost. It is not gold you earned and it does not shrink for an item you owned only briefly: check the time owned.</li>
      <li><strong>Item actives</strong> (Hydra, Rocketbelt, Stridebreaker, Knight’s Vow, Redemption …) are the only damage Riot names per item, and only in death recaps: shown as measured, as a lower bound.</li>
    </ol>
  );
}

function Steps({ it }: { it: MatchItemContribution }) {
  // The gold-value step is left out: the value is the item's valuation in the build it sat in (see the column), and the
  // step's wording about time-weighting does not match the number it describes.
  const steps = (it.steps ?? []).filter((s) => !/^gold value/i.test(s.label));
  if (!steps.length) return null;
  return (
    <details className="msteps">
      <summary>steps</summary>
      <ol>{steps.map((s, i) => <li key={i}><span>{s.label}</span>{s.value !== undefined && s.value !== '' && <span className="num"> {typeof s.value === 'number' ? fmtN(s.value) : s.value}{s.unit ? ` ${s.unit}` : ''}</span>}{s.formula && <span className="msteps__f">{s.formula}</span>}</li>)}</ol>
    </details>
  );
}

const spanText = (it: MatchItemContribution, end: number) => {
  // Two copies owned over the same span (two Amplifying Tomes) read as one span ×2.
  const parts: { t: string; k: number }[] = [];
  for (const s of it.owned) {
    const t = `${fmtMs(s.from)}–${s.to >= end - 1500 ? 'end' : fmtMs(s.to)}`;
    const last = parts.at(-1);
    if (last && last.t === t) last.k++; else parts.push({ t, k: 1 });
  }
  return parts.map((p) => (p.k > 1 ? `${p.t} (×${p.k})` : p.t)).join(', ');
};
const ownedMinutes = (it: MatchItemContribution) => (it.ownedMs ?? it.owned.reduce((a, s) => a + s.to - s.from, 0)) / 60000;
const fmtMinutes = (m: number) => `${m < 10 ? (Math.round(m * 10) / 10).toFixed(1) : Math.round(m)} min`;

// ───────────── Items ─────────────

export function ItemsTab({ result }: { result: AnalysisResult }) {
  const { params, set } = useQuery();
  const a = result.analysis;
  const metric: Metric = params.get('m') === 'mitigated' ? 'mitigated' : params.get('m') === 'healing' ? 'healing' : 'damage';
  const rows = useMemo(() => {
    const val = (it: MatchItemContribution) => (metric === 'damage' ? dsum(it.damage) : metric === 'mitigated' ? msum(it.mitigated) : it.healing + it.shielding);
    return [...a.items].sort((x, y) => Number(!!x.notModelled) - Number(!!y.notModelled) || val(y) - val(x) || x.owned[0].from - y.owned[0].from);
  }, [a.items, metric]);
  const baseVal = metric === 'damage' ? dsum(a.baseAndKit.damage) : metric === 'mitigated' ? msum(a.baseAndKit.mitigated) : a.baseAndKit.healing + a.baseAndKit.shielding;
  const itemsVal = a.items.reduce((s, it) => s + (metric === 'damage' ? dsum(it.damage) : metric === 'mitigated' ? msum(it.mitigated) : it.healing + it.shielding), 0);
  const runeList = a.runes ?? [];
  const runeVal = (r: MatchRuneContribution) => (metric === 'damage' ? dsum(r.damage) : metric === 'mitigated' ? msum(r.mitigated) : r.healing + r.shielding);
  const runesVal = runeList.reduce((s, r) => s + runeVal(r), 0);
  const runesSum = {
    damage: runeList.reduce((d, r) => ({ physical: d.physical + r.damage.physical, magic: d.magic + r.damage.magic, true: d.true + r.damage.true }), { physical: 0, magic: 0, true: 0 }),
    mitigated: runeList.reduce((m, r) => ({ armor: m.armor + r.mitigated.armor, mr: m.mr + r.mitigated.mr, other: m.other + r.mitigated.other }), { armor: 0, mr: 0, other: 0 }),
    healing: runeList.reduce((x, r) => x + r.healing, 0), shielding: runeList.reduce((x, r) => x + r.shielding, 0),
  };
  const scale = Math.max(1, itemsVal + runesVal + baseVal);
  const md = a.measured;
  const measuredLine: Record<Metric, ReactNode> = {
    damage: <>measured damage to champions <strong className="num" data-testid="measured-total">{fmtN(md.damageToChampions.total)}</strong> <Measured /></>,
    mitigated: <>modelled mitigation <strong className="num" data-testid="mit-model">{fmtN(a.modelMitigation.total)}</strong> <Estimate title="Our estimate from Riot’s measured damage taken and your actual resists" /> · Riot’s “damage self-mitigated” <strong className="num" data-testid="mit-riot">{fmtN(md.damageSelfMitigated)}</strong> <Measured /></>,
    healing: <>measured healing <strong className="num">{fmtN(md.totalHeal - md.healFromMapSources)}</strong>{md.healFromMapSources > 0 && <span className="faint"> (without {fmtN(md.healFromMapSources)} from map sources)</span>}{(md.healsOnTeammates + md.shieldsOnTeammates) > 0 && <> + on teammates <strong className="num">{fmtN(md.healsOnTeammates + md.shieldsOnTeammates)}</strong></>} <Measured /></>,
  };

  return (
    <div className="mitems" data-testid="items-tab">
      <div className="mitems__bar">
        <Segmented<Metric> label="What the bars show" size="sm" value={metric} onChange={(v) => set({ m: v === 'damage' ? null : v })}
          options={[{ value: 'damage', label: 'Damage dealt' }, { value: 'mitigated', label: 'Damage mitigated' }, { value: 'healing', label: 'Healing & shielding' }]} />
        <MethodPopover title="How the per-item numbers are estimated"><MethodText /></MethodPopover>
      </div>
      <p className="mitems__sum" data-testid="items-sum">
        <span>{measuredLine[metric]}</span>
        <span className="mitems__eq">= items <strong className="num">{fmtN(itemsVal)}</strong> <span className="faint">({fmtPct(itemsVal / scale)})</span>{runeList.length > 0 && <> + runes <strong className="num" data-testid="runes-sum">{fmtN(runesVal)}</strong></>} + {metric === 'healing' ? (runeList.length ? 'kit, potions, other' : 'kit, runes, potions, other') : metric === 'mitigated' ? (runeList.length ? 'base & level' : 'base, level & runes') : 'base & kit'} <strong className="num">{fmtN(baseVal)}</strong> <Estimate /></span>
      </p>

      <div className="mrows" role="table" aria-label="Per item">
        <div className="mrows__head" role="row">
          <span role="columnheader">Item</span>
          <span role="columnheader">Owned</span>
          <span role="columnheader">{metric === 'damage' ? 'Damage to champions' : metric === 'mitigated' ? 'Damage prevented' : 'Healing & shielding'} <Estimate /></span>
          <span role="columnheader" className="r">Damage <Estimate /></span>
          <span role="columnheader" className="r">Mitigated <Estimate /></span>
          <span role="columnheader" className="r">Heal/shield <Estimate /></span>
          <span role="columnheader" className="r" title="The item’s gold valuation for this champion in the build it sat in (the rest of Gold Value’s model) — not gold earned, and not reduced for a short time owned">Model value in this build / cost</span>
          <span role="columnheader" className="r">Active <Measured /></span>
        </div>
        {rows.map((it) => <ItemRow key={`${it.itemId}-${it.owned[0]?.from}`} it={it} metric={metric} scale={scale} end={a.durationMs} />)}
        {runeList.length > 0 && (
          <div className="mrow2 mrow2--runes" role="row" data-testid="row-runes">
            <span role="cell" className="mrow2__item">{a.runePage ? <RuneIcon id={a.runePage.perks[0]} size={36} /> : <span className="mrow2__baseicon" aria-hidden>◇</span>}<span><strong>Runes</strong><span className="small muted">the page below, together</span></span></span>
            <span role="cell" className="mrow2__owned faint">whole game</span>
            <span role="cell" className="mrow2__bar"><MetricBar metric={metric} damage={runesSum.damage} mitigated={runesSum.mitigated} heal={runesSum.healing} shield={runesSum.shielding} scale={scale} /><span className="num mrow2__val">{fmtN(runesVal)} <span className="faint">{fmtPct(runesVal / scale)}</span></span></span>
            <span role="cell" className="r num mrow2__fig" data-label="Damage">{fmtN(dsum(runesSum.damage))}</span>
            <span role="cell" className="r num mrow2__fig" data-label="Mitigated">{fmtN(msum(runesSum.mitigated))}</span>
            <span role="cell" className="r num mrow2__fig" data-label="Heal/shield">{fmtN(runesSum.healing + runesSum.shielding)}</span>
            <span role="cell" className="r mrow2__fig faint" data-label="Model value / cost">free</span>
            <span role="cell" className="r mrow2__fig faint" data-label="Active">—</span>
          </div>
        )}
        <div className="mrow2 mrow2--base" role="row" data-testid="row-base">
          <span role="cell" className="mrow2__item mrow2__item--base"><span className="mrow2__baseicon" aria-hidden>◇</span><span><strong>{metric === 'healing' ? 'Kit, runes, potions, other' : metric === 'mitigated' ? 'Base, level & runes' : 'Base & kit'}</strong><span className="small muted">{metric === 'damage' ? 'your champion’s own stats, abilities and runes' : metric === 'mitigated' ? 'resists from base stats, levels and runes' : 'everything that is not an item'}</span></span></span>
          <span role="cell" className="mrow2__owned faint">whole game</span>
          <span role="cell" className="mrow2__bar"><MetricBar metric={metric} damage={a.baseAndKit.damage} mitigated={a.baseAndKit.mitigated} heal={a.baseAndKit.healing} shield={a.baseAndKit.shielding} scale={scale} base /><span className="num mrow2__val">{fmtN(baseVal)} <span className="faint">{fmtPct(baseVal / scale)}</span></span></span>
          <span role="cell" className="r num mrow2__fig" data-label="Damage">{fmtN(dsum(a.baseAndKit.damage))}</span>
          <span role="cell" className="r num mrow2__fig" data-label="Mitigated">{fmtN(msum(a.baseAndKit.mitigated))}</span>
          <span role="cell" className="r num mrow2__fig" data-label="Heal/shield">{fmtN(a.baseAndKit.healing + a.baseAndKit.shielding)}</span>
          <span role="cell" className="r mrow2__fig faint" data-label="Model value / cost">—</span>
          <span role="cell" className="r mrow2__fig faint" data-label="Active">—</span>
        </div>
      </div>
      {metric === 'mitigated' && <p className="small muted mitems__why" data-testid="mit-why">The two mitigation figures differ because Riot does not document what “self-mitigated” counts; ours counts armor and magic resist (after the enemies’ penetration) plus item shields and damage reduction, from Riot’s measured damage taken.</p>}
      <RunesBlock result={result} />
      <div className="help-line"><Help title="About the bars" label="About the bars" testid="bars-help" align="left"><p>Bars of all rows together fill exactly the measured total{metric === 'mitigated' ? ' (for mitigation: our modelled total, which Riot does not measure per type)' : ''}. Items are listed once per time owned; an item sold and bought again shows both spans.</p></Help></div>
    </div>
  );
}

const SLOT = (i: number) => (i === 0 ? 'keystone' : i <= 3 ? `primary ${i}` : i <= 5 ? `secondary ${i - 3}` : `shard ${i - 5}`);
const Basis = ({ b }: { b: 'measured' | 'estimate' }) => (b === 'measured' ? <Measured title="Riot’s end-of-game number for this rune" /> : <Estimate />);

function RunesBlock({ result }: { result: AnalysisResult }) {
  const a = result.analysis;
  if (!a.runePage && !a.runes?.length) return <p className="muted small" data-testid="no-rune-page">This game carries no rune page for the player.</p>;
  const rows = [...(a.runes ?? [])].sort((x, y) => x.slot - y.slot);
  return (
    <section className="mrunes" aria-label="Rune page" data-testid="match-runes">
      <div className="section-label"><h3>Runes — the page they played</h3><span className="section-label__aside"><Measured title="The page is Riot’s record of the game" /> page · values: <Measured /> where Riot reports them, else <Estimate /></span></div>
      {a.runePage && <p className="mrunes__page"><RuneSummary page={a.runePage} size={26} /></p>}
      <div className="mtable-scroll">
        <table className="ledger mrunes__table" data-testid="rune-rows">
          <thead><tr><th scope="col">Rune</th><th scope="col" className="r">Damage</th><th scope="col" className="r">Healing</th><th scope="col" className="r">Shielding</th><th scope="col" className="r">Mitigated</th><th scope="col">Riot’s end-of-game numbers</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.runeId}-${r.slot}`} data-testid="match-rune-row" data-rune={r.runeId} className={cx(r.confidence === 'not-modelled' && 'is-par')}>
                <th scope="row"><span className="rname"><RuneIcon id={r.runeId} size={24} /><span>{r.name}<span className="small faint">{SLOT(r.slot)}{r.confidence === 'not-modelled' ? ' · not modelled' : ''}</span></span></span></th>
                <td className="r"><span className="num">{fmtN(dsum(r.damage))}</span> {dsum(r.damage) > 0 && <Basis b={r.basis.damage} />}</td>
                <td className="r"><span className="num">{fmtN(r.healing)}</span> {r.healing > 0 && <Basis b={r.basis.healing} />}</td>
                <td className="r"><span className="num">{fmtN(r.shielding)}</span> {r.shielding > 0 && <Basis b={r.basis.shielding} />}</td>
                <td className="r"><span className="num">{fmtN(msum(r.mitigated))}</span> {msum(r.mitigated) > 0 && <Basis b={r.basis.mitigated} />}</td>
                <td className="small muted mrunes__vars">{r.measured?.values.filter((v) => v.value !== 0 || v.meaning).map((v) => `${v.label} ${fmtN(v.value)}`).join(' · ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function MetricBar({ metric, damage, mitigated, heal, shield, scale, base }: { metric: Metric; damage: DamageByType; mitigated: Mitigation; heal: number; shield: number; scale: number; base?: boolean }) {
  const pct = (v: number) => `${Math.max(0, (v / scale) * 100)}%`;
  if (metric === 'damage') return <TypeBar d={damage} scale={scale} className={cx('mbar--row', base && 'mbar--base')} />;
  if (metric === 'mitigated') return (
    <span className={cx('mbar mbar--row', base && 'mbar--base')} role="img" aria-label={`${fmtN(mitigated.armor)} by armor, ${fmtN(mitigated.mr)} by magic resist, ${fmtN(mitigated.other)} other`}>
      <span className="mbar__seg dt-bg-physical" style={{ width: pct(mitigated.armor) }} /><span className="mbar__seg dt-bg-magic" style={{ width: pct(mitigated.mr) }} /><span className="mbar__seg dt-bg-true" style={{ width: pct(mitigated.other) }} />
    </span>
  );
  return (
    <span className={cx('mbar mbar--row', base && 'mbar--base')} role="img" aria-label={`${fmtN(heal)} healing, ${fmtN(shield)} shielding`}>
      <span className="mbar__seg mbar__seg--heal" style={{ width: pct(heal) }} /><span className="mbar__seg mbar__seg--shield" style={{ width: pct(shield) }} />
    </span>
  );
}

function ItemRow({ it, metric, scale, end }: { it: MatchItemContribution; metric: Metric; scale: number; end: number }) {
  const val = metric === 'damage' ? dsum(it.damage) : metric === 'mitigated' ? msum(it.mitigated) : it.healing + it.shielding;
  const nm = it.confidence === 'not-modelled' || !!it.notModelled;
  const act = it.measuredActiveDamage;
  return (
    <div className={cx('mrow2', nm && 'is-nm')} role="row" data-testid="item-row" data-item={it.itemId}>
      <span role="cell" className="mrow2__item">
        <ItemById id={it.itemId} size={36} />
        <span>
          <strong>{it.name}</strong>
          <span className="small muted">cost <Gold value={it.cost} /></span>
          {nm && <span className="tag tag--warn" title={it.notModelled}>not modelled for this patch</span>}
          {it.confidence === 'stats-only' && !nm && <span className="tag" title="Only the item’s stats are modelled — its passive has no model, so its share may be low">stats only</span>}
        </span>
      </span>
      <span role="cell" className={cx('mrow2__owned', ownedMinutes(it) < 5 && 'is-short')} data-testid="row-owned" title={ownedMinutes(it) < 5 ? 'Owned only briefly — its share of the game’s damage is small for that reason' : undefined}>
        <strong className="num">{fmtMinutes(ownedMinutes(it))}</strong>
        <span className="num small muted">{spanText(it, end)}</span>
      </span>
      <span role="cell" className="mrow2__bar">
        {nm ? <span className="small muted">{it.notModelled ?? 'Not modelled for this patch.'}</span> : <>
          <MetricBar metric={metric} damage={it.damage} mitigated={it.mitigated} heal={it.healing} shield={it.shielding} scale={scale} />
          <span className="num mrow2__val" data-testid="row-value">{fmtN(val)} <span className="faint">{fmtPct(val / scale)}</span></span>
        </>}
        {metric === 'damage' && !nm && <TypeSplit d={it.damage} />}
        <Steps it={it} />
      </span>
      <span role="cell" className="r num mrow2__fig" data-label="Damage">{nm ? '—' : fmtN(dsum(it.damage))}</span>
      <span role="cell" className="r num mrow2__fig" data-label="Mitigated" title={`armor ${fmtN(it.mitigated.armor)} · magic resist ${fmtN(it.mitigated.mr)} · other ${fmtN(it.mitigated.other)}`}>{nm ? '—' : fmtN(msum(it.mitigated))}</span>
      <span role="cell" className="r num mrow2__fig" data-label="Heal/shield">{nm ? '—' : fmtN(it.healing + it.shielding)}</span>
      <span role="cell" className="r mrow2__fig" data-label="Model value / cost" data-testid="row-gold">{nm ? '—' : <><Gold value={it.goldValue} /><span className="faint small"> / {fmtN(it.cost)}</span></>}</span>
      <span role="cell" className="r mrow2__fig" data-label="Active" data-testid={act ? 'row-active' : undefined}>
        {act ? <span title={`Named “${it.name}” in ${act.entries} death-recap entr${act.entries === 1 ? 'y' : 'ies'} — recaps only cover the seconds before a death, so this is a lower bound`}>≥ <span className="num">{fmtN(dsum(act))}</span><span className="faint small"> in {act.entries}</span></span> : <span className="faint">—</span>}
      </span>
    </div>
  );
}

// ───────────── Timeline ─────────────

const STATS: { key: string; label: string; scale?: number; digits?: number }[] = [
  { key: 'attackDamage', label: 'Attack damage' }, { key: 'abilityPower', label: 'Ability power' },
  { key: 'bonusAttackSpeed', label: 'Bonus attack speed %' }, { key: 'healthMax', label: 'Max health' },
  { key: 'armor', label: 'Armor' }, { key: 'magicResist', label: 'Magic resist' }, { key: 'abilityHaste', label: 'Ability haste' },
  { key: 'armorPen', label: 'Flat armor pen' }, { key: 'armorPenPercent', label: 'Armor pen %' }, { key: 'magicPen', label: 'Flat magic pen' },
  { key: 'magicPenPercent', label: 'Magic pen %' }, { key: 'lifesteal', label: 'Life steal %' }, { key: 'omnivamp', label: 'Omnivamp %' },
];

export function TimelineTab({ result, payload }: { result: AnalysisResult; payload: MatchPayload }) {
  const { view } = useApp();
  const a = result.analysis;
  const end = a.durationMs;
  const mins = a.perMinute;
  const max = Math.max(1, ...mins.map((x) => dsum(x.measured.dealt)));
  const nice = niceMax(max);
  const shown = new Set(a.items.map((i) => i.itemId));
  const buys = itemEvents(payload.timeline, a.participantId).filter((e) => e.type === 'buy' && shown.has(e.itemId) && (view.itemById.get(e.itemId)?.cost ?? 0) >= 700);
  // lanes for markers that would overlap
  const lanes: number[] = [];
  const markers = buys.map((e) => {
    const x = (e.t / end) * 100;
    let lane = 0;
    while (lanes[lane] !== undefined && x - lanes[lane] < 3.2) lane++;
    lanes[lane] = x;
    return { ...e, x, lane };
  });
  const laneCount = Math.max(1, ...markers.map((mk) => mk.lane + 1));
  const [split, setSplit] = useState(false);
  const itemColor = useMemo(() => new Map(a.items.map((it, i) => [it.itemId, `hsl(${(i * 47 + 30) % 360} 55% 62%)`])), [a.items]);

  return (
    <div className="mtimeline" data-testid="timeline-tab">
      <div className="section-label"><h3>Damage to champions per minute</h3><span className="section-label__aside">{split ? <Estimate title="Each minute’s measured damage split per item by our estimate" /> : <Measured />}</span></div>
      <div className="mitems__bar">
        <Segmented<'type' | 'item'> label="Colour bars by" size="sm" value={split ? 'item' : 'type'} onChange={(v) => setSplit(v === 'item')}
          options={[{ value: 'type', label: 'Damage type (measured)' }, { value: 'item', label: 'Item (estimate)' }]} />
        <span className="mlegend-inline small">{split
          ? <>{a.items.filter((i) => dsum(i.damage) > 0).map((it) => <span key={it.itemId}><i style={{ background: itemColor.get(it.itemId) }} />{it.name}</span>)}{(a.runes?.length ?? 0) > 0 && <span><i className="is-rune" />Runes</span>}<span><i className="is-base" />Base &amp; kit</span></>
          : <><span><i className="dt-bg-physical" />physical</span><span><i className="dt-bg-magic" />magic</span><span><i className="dt-bg-true" />true</span></>}</span>
      </div>
      <div className="mchart" role="img" aria-label={`Damage to champions per minute, peaking at ${fmtN(max)} in one minute; ${markers.length} item purchases marked`} data-testid="dmg-chart">
        <div className="mchart__y" aria-hidden><span className="num">{fmtN(nice)}</span><span className="num">{fmtN(nice / 2)}</span><span className="num">0</span></div>
        <div className="mchart__plot">
          <div className="mchart__grid" aria-hidden><i /><i /><i /></div>
          <div className="mchart__cols">
            {mins.map((x) => {
              const tot = dsum(x.measured.dealt);
              const segs = split
                ? [...x.itemDamage.map((d) => ({ key: String(d.itemId), v: dsum(d.damage), bg: itemColor.get(d.itemId) })), { key: 'runes', v: (x.runeDamage ?? []).reduce((s, d) => s + dsum(d.damage), 0), bg: undefined as string | undefined }, { key: 'base', v: dsum(x.base), bg: undefined as string | undefined }]
                : (['true', 'magic', 'physical'] as const).map((t) => ({ key: t, v: x.measured.dealt[t], bg: undefined as string | undefined }));
              return (
                <span key={x.minute} className="mchart__col" title={`${fmtMs(x.from)}–${fmtMs(x.to)}: ${fmtN(tot)} damage (${fmtN(x.measured.dealt.physical)} physical, ${fmtN(x.measured.dealt.magic)} magic, ${fmtN(x.measured.dealt.true)} true), level ${x.level}`}>
                  <span className="mchart__stack" style={{ height: `${(tot / nice) * 100}%` }}>
                    {segs.filter((s) => s.v > 0).map((s) => <span key={s.key} className={cx('mchart__seg', !split && `dt-bg-${s.key}`, split && s.key === 'base' && 'is-base', split && s.key === 'runes' && 'is-rune')} style={{ flexGrow: s.v, ...(s.bg ? { background: s.bg } : {}) }} />)}
                  </span>
                </span>
              );
            })}
          </div>
          <div className="mchart__x" aria-hidden>{mins.filter((x) => x.minute % 5 === 0).map((x) => <span key={x.minute} style={{ left: `${(x.to / end) * 100}%` }} className="num">{x.minute}′</span>)}</div>
          <div className="mchart__buys" style={{ height: laneCount * 26 + 4 }} data-testid="buy-markers">
            {markers.map((mk, i) => <span key={i} className="mchart__buy" style={{ left: `${mk.x}%`, top: mk.lane * 26 }} title={`${view.itemById.get(mk.itemId)?.name ?? mk.itemId} bought at ${fmtMs(mk.t)}`} data-testid="buy-marker"><ItemById id={mk.itemId} size={22} /></span>)}
          </div>
        </div>
      </div>
      <div className="help-line"><Help title="About the chart" label="About the chart" testid="chart-help" align="left"><p>Riot reports damage once a minute (cumulative); each bar is one minute. Item icons mark completed purchases.</p></Help></div>

      <div className="section-label"><h3>Your stats over the game</h3><span className="section-label__aside"><Measured title="Riot’s championStats: your champion’s total stats each minute (items, levels, runes and buffs together)" /></span></div>
      <div className="mstats" data-testid="stat-charts">
        {STATS.map((s) => {
          const pts = mins.map((x) => (x.actual[s.key] ?? 0) * (s.scale ?? 1));
          if (!pts.some((v) => v > 0)) return null;
          const model = mins.map((x) => (x.model?.[s.key] !== undefined ? x.model[s.key] * (s.scale ?? 1) : null));
          return <StatChart key={s.key} label={s.label} pts={pts} model={model} digits={s.digits ?? 0} marks={markers.map((mk) => mk.x)} times={mins.map((x) => x.to / end)} />;
        })}
      </div>

      <details className="mtable-details">
        <summary>Per-minute numbers</summary>
        <div className="mtable-scroll">
          <table className="ledger mminutes" data-testid="minute-table">
            <thead><tr><th scope="col">Minute</th><th scope="col" className="r">Level</th><th scope="col" className="r">Physical</th><th scope="col" className="r">Magic</th><th scope="col" className="r">True</th><th scope="col" className="r">Taken</th><th scope="col" className="r">Items</th></tr></thead>
            <tbody>{mins.map((x) => <tr key={x.minute}><th scope="row" className="num">{x.minute}</th><td className="r num">{x.level}</td><td className="r num">{fmtN(x.measured.dealt.physical)}</td><td className="r num">{fmtN(x.measured.dealt.magic)}</td><td className="r num">{fmtN(x.measured.dealt.true)}</td><td className="r num">{fmtN(dsum(x.measured.taken))}</td><td className="r num">{x.items.length}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function niceMax(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function StatChart({ label, pts, model, digits, marks, times }: { label: string; pts: number[]; model: (number | null)[]; digits: number; marks: number[]; times: number[] }) {
  const all = [...pts, ...model.filter((v): v is number => v !== null)];
  const hi = Math.max(...all), lo = Math.min(0, ...all);
  const y = (v: number) => 40 - ((v - lo) / Math.max(1e-9, hi - lo)) * 36 - 2;
  const path = (vals: (number | null)[]) => vals.map((v, i) => (v === null ? '' : `${i === 0 || vals[i - 1] === null ? 'M' : 'L'}${(times[i] * 100).toFixed(2)},${y(v).toFixed(2)}`)).join('');
  const f = (v: number) => (digits ? v.toFixed(digits) : fmtN(v));
  const hasModel = model.some((v) => v !== null);
  return (
    <figure className="mstat">
      <figcaption><span>{label}</span><span className="num"><span className="faint">{f(pts[0] ?? 0)} →</span> {f(pts.at(-1) ?? 0)}</span></figcaption>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label={`${label} from ${f(pts[0] ?? 0)} to ${f(pts.at(-1) ?? 0)}`}>
        {marks.map((x, i) => <line key={i} x1={x} x2={x} y1={0} y2={40} className="mstat__mark" />)}
        {hasModel && <path d={path(model)} className="mstat__model" />}
        <path d={path(pts)} className="mstat__line" />
      </svg>
      {hasModel && <span className="mstat__key small faint" title="The engine sheet counts only items and levels — no runes, shards, passives or buffs">— actual ┄ engine sheet</span>}
    </figure>
  );
}

// ───────────── Totals ─────────────

export function TotalsTab({ result }: { result: AnalysisResult }) {
  const a = result.analysis;
  const md = a.measured;
  const row = (label: ReactNode, value: number, sub?: ReactNode, testid?: string) => (
    <tr data-testid={testid}><th scope="row">{label}</th><td className="r num">{fmtN(value)}</td><td className="small muted">{sub}</td></tr>
  );
  return (
    <div className="mtotals" data-testid="totals-tab">
      <section>
        <div className="section-label"><h3>Riot’s numbers for this game</h3><span className="section-label__aside"><Measured /></span></div>
        <table className="ledger mtotals__table" data-testid="measured-table">
          <tbody>
            {row('Damage to champions', md.damageToChampions.total, <TypeSplit d={md.damageToChampions} />, 'm-dealt')}
            {row('Damage taken', md.damageTaken.total, <TypeSplit d={md.damageTaken} />, 'm-taken')}
            {row('Damage self-mitigated', md.damageSelfMitigated, 'Riot’s total; its exact definition is not documented (likely armor, magic resist, shields and damage reduction together)', 'm-mitigated')}
            {row('Healing', md.totalHeal, md.healFromMapSources > 0 ? `incl. ${fmtN(md.healFromMapSources)} from map sources (honeyfruit, fountain)` : 'every heal you applied, to anyone', 'm-heal')}
            {row('Heals on teammates', md.healsOnTeammates)}
            {row('Shields on teammates', md.shieldsOnTeammates)}
            {row('Item-active damage in death recaps', dsum(md.itemActiveDamage), 'a lower bound: recaps only show the moments before a death', 'm-active')}
          </tbody>
        </table>
      </section>

      <section>
        <div className="section-label"><h3>Reconciliation</h3><span className="section-label__aside"><Measured /> = <Estimate /> items + rest</span></div>
        <ul className="mrecon" data-testid="reconciliation">
          {a.reconciliation.map((l) => {
            const scale = Math.max(1, Math.abs(l.items) + Math.abs(l.runes ?? 0) + Math.abs(l.baseAndKit));
            return (
              <li key={l.quantity} data-testid="recon-line">
                <p className="mrecon__text">{l.text}</p>
                <span className="mbar mbar--recon" role="img" aria-label={l.text}><span className="mbar__seg mbar__seg--items" style={{ width: `${(Math.max(0, l.items) / scale) * 100}%` }} /><span className="mbar__seg mbar__seg--runes" style={{ width: `${(Math.max(0, l.runes ?? 0) / scale) * 100}%` }} /><span className="mbar__seg mbar__seg--rest" style={{ width: `${(Math.max(0, l.baseAndKit) / scale) * 100}%` }} /></span>
              </li>
            );
          })}
        </ul>
        <p className="mlegend-inline small"><span><i className="mbar__seg--items" />items (estimate)</span><span><i className="mbar__seg--runes" />runes</span><span><i className="mbar__seg--rest" />base &amp; kit / the rest</span></p>
      </section>

      <section>
        <div className="section-label"><h3>Mitigation: Riot’s total and ours</h3></div>
        <dl className="mcompare">
          <div><dt>Riot “damage self-mitigated” <Measured /></dt><dd className="num">{fmtN(md.damageSelfMitigated)}</dd></div>
          <div><dt>Modelled mitigation (armor, magic resist, item shields &amp; reduction) <Estimate /></dt><dd className="num" data-testid="model-mitigation">{fmtN(a.modelMitigation.total)}</dd><dd className="small muted">armor {fmtN(a.modelMitigation.armor)} · magic resist {fmtN(a.modelMitigation.mr)}{a.modelMitigation.other ? ` · shields & reduction ${fmtN(a.modelMitigation.other)}` : ''}</dd></div>
        </dl>
        <div className="help-line"><Help title="Why the two differ" label="Why the two differ" testid="mitdiff-help" align="left"><p>Riot does not document what “self-mitigated” counts. Ours counts only what armor and magic resist prevented (plus modelled item shields and damage reduction), from Riot’s measured damage taken and your actual resists each minute — so the two differ.</p></Help></div>
      </section>

      {a.statCheck.length > 0 && (
        <section>
          <div className="section-label"><h3>Your actual stats vs the engine’s sheet</h3></div>
          <div className="mtable-scroll"><table className="ledger mstatcheck" data-testid="stat-check"><thead><tr><th scope="col">Stat</th><th scope="col" className="r">Actual (mean)</th><th scope="col" className="r">Engine (mean)</th><th scope="col">Why they differ</th></tr></thead>
            <tbody>{a.statCheck.map((s) => <tr key={s.stat}><th scope="row">{STATS.find((x) => x.key === s.stat)?.label ?? s.stat}</th><td className="r num">{fmtN(s.meanActual)}</td><td className="r num">{fmtN(s.meanModel)}</td><td className="small muted">{s.note}</td></tr>)}</tbody></table></div>
        </section>
      )}
    </div>
  );
}
