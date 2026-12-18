/**
 * The champion sheet: stat fit, playstyle, offense by source, default runes, ultimate, durability, caveats and the
 * ability table — the champion page's body, also shown in the workbench's Stats tab (Expert).
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { AbilityKit, ChampionKit, StatKey } from '@/engine';
import { useApp, useCtx } from '@/state/app';
import { carriedSearch, useQuery } from '@/state/url';
import { Est, SectionLabel, StatTag } from '@/components/ui';
import { DivergingBar, ShareBar } from '@/components/bars';
import { cx, fmtFit, fmtGold, fmtNum, fmtPct, toneArrow, toneOf, toneWord } from '@/lib/format';
import { statMeta } from '@/lib/stats';
import { Help } from '@/components/Popover';
import { DefaultRunes } from '@/runes/DefaultRunes';

const ESTIMATE = /assumed|assumption|judgment|estimate/i;

const RATIO_NAME: Record<string, string> = { maxHealth: 'max health', bonusHealth: 'bonus health', ad: 'AD', bonusAd: 'bonus AD', ap: 'AP' };
const span = (xs: number[], scale = 1, unit = ''): string => {
  const v = xs.map((x) => Math.round(x * scale * 10) / 10);
  return v.every((x) => x === v[0]) ? `${v[0]}${unit}` : `${v.join(' / ')}${unit}`;
};
/** "15 / 18 / 21 health", "5% current health", "6.8 / 6.6 / … % max health" — abilities that are paid for in health. */
function healthCost(a: AbilityKit): string {
  const h = a.healthCost;
  if (!h) return '';
  const parts: string[] = [];
  if (h.base?.some((x) => x > 0)) parts.push(span(h.base));
  if (h.percentCurrent?.some((x) => x > 0)) parts.push(`${span(h.percentCurrent, 1, '%')} current`);
  for (const r of h.ratios ?? []) parts.push(`${span(Array.isArray(r.coeff) ? r.coeff : [r.coeff], 100, '%')} ${RATIO_NAME[r.stat] ?? r.stat}`);
  return parts.length ? `${parts.join(' + ')} health` : '';
}

const QUALITY = {
  full: { label: 'Kit fully parsed', tone: 'ok', text: 'Every ability was read from the game data.' },
  partial: { label: 'Partially parsed', tone: 'warn', text: 'Some ability formulas could not be read — treat these weights as approximate.' },
  fallback: { label: 'Class fallback', tone: 'warn', text: 'Ability data could not be parsed; this profile falls back to the class archetype.' },
} as const;

export function ChampionSheet({ kit }: { kit: ChampionKit }) {
  const { engine } = useApp();
  const ctx = useCtx();
  const { params } = useQuery();
  const search = carriedSearch(params);
  const profile = useMemo(() => {
    try { return engine.championProfile(kit.id, ctx.scenario); } catch { return null; }
  }, [engine, kit, ctx.scenario]);
  if (!profile) return null;
  const fits = (Object.entries(profile.statFit) as [StatKey, NonNullable<(typeof profile.statFit)[StatKey]>][]).sort((a, b) => b[1].fit - a[1].fit);
  const src = profile.offense.bySource;
  const sources = [
    { key: 'autos', label: 'Autos', name: 'Basic attacks', value: src.autos },
    ...(['Q', 'W', 'E', 'R'] as const).map((s) => ({ key: s, label: s, name: kit.abilities[s]?.name ?? s, value: src[s] })),
    { key: 'passive', label: 'P', name: kit.passive?.name ?? 'Passive', value: src.passive },
  ];
  const total = profile.offense.total || 1;
  const q = QUALITY[profile.parseQuality];
  const u = profile.ultimate;
  const uh = profile.statFit.ultimateHaste;
  const SLOT_NAME: Record<string, string> = { Q: 'Q', W: 'W', E: 'E', R: 'R', passive: 'passive' };
  const overrides = [...new Set([...kit.overridesApplied, ...profile.caveats.filter((c) => /^Override:/.test(c)).map((c) => c.replace(/^Override:\s*/, ''))])];
  const slotCount = new Map<string, number>();
  for (const o of overrides) { const k = SLOT_NAME[o.split(/[.\[]/)[0]] ?? 'other'; slotCount.set(k, (slotCount.get(k) ?? 0) + 1); }
  const overrideSlots = [...slotCount].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(', ');
  return (
    <div className="champ-sheet" data-testid="champion-sheet">
          <div className="champ-grid2">
            <section aria-label="Stat fit">
              <SectionLabel aside="1.00 = worth as much per point as to the stat’s typical buyer">Stat fit</SectionLabel>
              <table className="ledger fit-table" data-testid="fit-table">
                <thead><tr><th scope="col">Stat</th><th scope="col" className="r">Fit</th><th scope="col" className="col-div"><span className="div-head" title="Left of the line: worth less for this champion. Right: worth more."><span>◂ less</span><span>more ▸</span></span></th><th scope="col" className="r col-raw" title="Fit before clamping to 0–2.5">Raw fit</th><th scope="col" className="r col-raw" title={`Gold one point of the stat is worth to ${kit.name} in this scenario`}>g / pt here</th><th scope="col" className="r col-raw" title="Gold one point is worth to the stat’s typical buyer — the reference the fit is measured against">g / pt typical</th></tr></thead>
                <tbody>
                  {fits.map(([stat, f]) => {
                    const tone = toneOf(f.fit);
                    return (
                      <tr key={stat} className={cx(tone === 'par' && 'is-par')} data-stat={stat}>
                        <th scope="row"><span className="fit-name"><StatTag stat={stat} /> {statMeta(stat).label}{ESTIMATE.test(f.reason) && <Est title="Rests on a judgment value — the reason below says which" />}</span><span className="fit-reason">{f.reason}</span></th>
                        <td className={cx('r num', `tone-${tone}`)} data-testid="fit-value">{fmtFit(f.fit)} <span className="weight-word">{toneArrow(tone)} {toneWord(tone)}</span></td>
                        <td className="col-div"><DivergingBar fit={f.fit} /></td>
                        <td className="r num dim col-raw">{fmtNum(f.unclamped, 2)}</td>
                        <td className="r num dim col-raw">{f.reference ? fmtNum(f.elasticity, 2) : '—'}</td>
                        <td className="r num dim col-raw">{f.reference ? fmtNum(f.reference, 2) : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="help-line"><Help title="About fit" label="About fit" testid="champfit-help" align="left"><p>Fit = gold per point for {kit.name} ÷ gold per point for the stat’s typical buyer, clamped to 0–2.5. These are {kit.name}’s own fits before any item’s playstyle weighting; on an off-role item the same stat reads lower (the item page says so).</p></Help></div>
            </section>

            <aside className="champ-side">
              <section aria-label="Playstyle">
                <SectionLabel aside={kit.buildStyle ? `build style: ${kit.buildStyle}` : undefined}>Playstyle</SectionLabel>
                <dl className="statgrid" data-testid="champ-playstyle">
                  <div><dt>Default job split</dt><dd className="num">{fmtPct(profile.offenseShareDefault)}<small> damage</small> · {fmtPct(1 - profile.offenseShareDefault)}<small> staying alive</small></dd></div>
                </dl>
                <p className="muted small">Default from <span data-testid="champ-playstyle-basis">{profile.offenseShareBasis}</span>. It decides how much an off-role stat counts on items built for the other job (survivability on a carry, damage on a tank). Change it with the Playstyle control (Expert): in the workbench’s loadout, or under “change” next to the champion on this page — where role weighting can also be switched off.</p>
              </section>

              <section aria-label="Offense by source">
                <SectionLabel aside={<><span className="num">{fmtGold(profile.offense.total)}</span> damage per fight</>}>Offense by source</SectionLabel>
                <ShareBar parts={sources} />
                <table className="ledger src-table">
                  <tbody>
                    {sources.map((s) => (
                      <tr key={s.key} className={cx(s.value <= 0 && 'is-par')}>
                        <th scope="row"><span className={cx('src-key', `share__seg--${s.key}`)}>{s.label}</span> {s.name}</th>
                        <td className="r num">{s.value > 0 ? fmtGold(s.value) : '—'}</td>
                        <td className="r num">{fmtPct(s.value / total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="help-line"><Help title="About this split" label="About this split" testid="offense-help" align="left"><p>Expected post-mitigation damage to the scenario target over one {ctx.scenario.fightDuration} s fight, at the standard loadout for level {ctx.level}.</p></Help></div>
              </section>

              <DefaultRunes championId={kit.id} champName={kit.name} />

              <section aria-label="Ultimate">
                <SectionLabel aside={kit.abilities.R?.name}>Ultimate</SectionLabel>
                <dl className="statgrid">
                  <div><dt>Cooldown</dt><dd className="num">{u.isToggle ? 'toggle' : `${fmtNum(u.cooldown, 0)} s`}</dd></div>
                  <div><dt>Ready for</dt><dd className="num">{fmtPct(u.availability)}<small> of fights</small></dd></div>
                  <div><dt>Share of output</dt><dd className="num">{fmtPct(u.shareOfOffense)}</dd></div>
                  <div><dt>Ultimate haste fit</dt><dd className={cx('num', uh ? `tone-${toneOf(uh.fit)}` : undefined)}>{uh ? fmtFit(uh.fit) : '—'}</dd></div>
                </dl>
                <p className="muted small">{uh?.reason ?? ''} Fights are {ctx.scenario.fightInterval} s apart in this scenario.</p>
                {u.utilityShare > 0 && (
                  <p className="callout" data-testid="utility-ult">
                    <Est /> <strong>{fmtPct(u.utilityShare)} of {kit.name}’s output is credited to the ultimate’s utility</strong> — crowd control, zoning or protection that is not damage, healing or shielding, so the model cannot compute it. {u.utilityRationale ? <>Why: {u.utilityRationale}.</> : null} It is included in “share of output” above and is what ultimate haste buys beyond the ultimate’s own numbers.
                  </p>
                )}
              </section>

              <section aria-label="Durability">
                <SectionLabel>Durability</SectionLabel>
                <dl className="statgrid">
                  <div><dt>Effective health</dt><dd className="num">{fmtGold(profile.effectiveHealth)}</dd></div>
                  <div><dt>Incoming mix</dt><dd className="num small">{fmtPct(ctx.scenario.incoming.physical)} phys · {fmtPct(ctx.scenario.incoming.magic)} magic</dd></div>
                </dl>
              </section>

              <section aria-label="Caveats">
                <SectionLabel>Caveats &amp; data quality</SectionLabel>
                <p className={cx('callout', q.tone === 'warn' && 'callout--warn')}><strong>{q.label}.</strong> {q.text}</p>
                <ul className="notes">
                  {(kit.notes ?? []).map((c, i) => <li key={`n${i}`}>{c}</li>)}
                  {profile.caveats.filter((c) => !/^Override:/.test(c)).map((c, i) => <li key={i}>{c}</li>)}
                  {(['Q', 'W', 'E', 'R'] as const).flatMap((sl) => (kit.abilities[sl]?.notes ?? []).map((n, i) => <li key={`${sl}${i}`}><strong>{sl}</strong> ({kit.abilities[sl].name}): {n}</li>))}
                  {(kit.passive?.notes ?? []).map((n, i) => <li key={`p${i}`}><strong>Passive</strong>: {n}</li>)}
                  {overrides.length > 0 && <li>{overrides.length} hand correction{overrides.length === 1 ? '' : 's'} to the game data ({overrideSlots}), each documented with its evidence in the kit source.</li>}
                </ul>
                <p className="muted small"><Link to={{ pathname: '/guide', search, hash: '#known-limitations' }}>Known limitations of the model →</Link></p>
              </section>
            </aside>
          </div>

          <section aria-label="Abilities">
            <SectionLabel aside="as read from the game data">Abilities</SectionLabel>
            <div className="md-table">
              <table className="ledger abil-table">
                <thead><tr><th scope="col">Slot</th><th scope="col">Ability</th><th scope="col" className="r">Cooldown by rank</th><th scope="col" className="r">Cost</th><th scope="col">Notes</th></tr></thead>
                <tbody>
                  {(['Q', 'W', 'E', 'R'] as const).map((s) => {
                    const a = kit.abilities[s];
                    if (!a) return null;
                    const flags = [a.isToggle && 'toggle', a.charges && `${a.charges.max} charges`, a.targeting !== 'single' && a.targeting, a.parts.length === 0 && 'no damage formula'].filter(Boolean);
                    return (
                      <tr key={s}>
                        <td><span className="src-key">{s}</span></td>
                        <th scope="row">{a.name}</th>
                        <td className="r num">{a.cooldown.length ? a.cooldown.join(' / ') : '—'}</td>
                        <td className="r num" data-testid={`cost-${s}`}>{[a.cost.some((c) => c > 0) ? `${a.cost.join(' / ')} ${a.costType}` : '', healthCost(a)].filter(Boolean).join(' + ') || '—'}</td>
                        <td className="dim">{flags.join(' · ') || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <p className="muted small"><Link to={{ pathname: '/guide', search, hash: '#champion-adjustment' }}>How champion fit is derived →</Link></p>
    </div>
  );
}
