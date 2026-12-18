/**
 * /guide — the user-facing guide (src/guide/guide.md), one merged list of known limitations, and — collapsed — the
 * full model (packages/engine/docs/model.md), stat prices, scenario presets and data sources. Old /methodology#x
 * links land here (the model's sections keep their ids with a `model-` prefix; the appendix opens for them).
 */
import { useEffect, useMemo, useState } from 'react';
import modelDoc from '@model-doc?raw';
import guideDoc from './guide.md?raw';
import { useApp } from '@/state/app';
import { renderMarkdown } from '@/lib/markdown';
import { useMeta } from '@/lib/meta';
import { GradeBadge, StatTag } from '@/components/ui';
import { cx, fmtNum } from '@/lib/format';
import { statMeta } from '@/lib/stats';

export const RIOT_DISCLAIMER = 'Gold Value isn’t endorsed by Riot Games and doesn’t reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.';

const LIMITS_SHOWN = 12;
/** Old methodology anchors that have a new home. */
const LEGACY: Record<string, string> = { limitations: 'known-limitations' };

/** The model's own "Known limitations" bullets: bold lead + first sentence (so guide and model cannot disagree). */
function modelLimits(): { lead: string; rest: string }[] {
  const m = /^##\s+.*known limitations.*$/im.exec(modelDoc);
  if (!m) return [];
  const body = modelDoc.slice(m.index + m[0].length).split(/^##\s/m)[0];
  const plain = (t: string) => t.replace(/[`*]/g, '');
  return body.split(/^- /m).slice(1).map((b) => b.replace(/\s+/g, ' ').trim()).map((b) => {
    const lm = /^\*\*(.+?)\*\*\s*(.*)$/.exec(b);
    const lead = lm ? lm[1] : b.split(/(?<=\.)\s/)[0];
    const rest = (lm ? lm[2] : b.slice(lead.length)).split(/(?<=[.!?])\s+(?=[A-Z])/)[0] ?? '';
    return { lead: plain(lead).replace(/\.$/, ''), rest: plain(rest) };
  });
}

function openTarget(raw: string) {
  const id = LEGACY[raw] ?? raw;
  const el = document.getElementById(id) ?? document.getElementById(`model-${id}`);
  if (!el) return;
  const det = el.closest('details');
  if (det && !det.open) det.open = true;
  requestAnimationFrame(() => el.scrollIntoView());
}

export default function GuidePage() {
  const { view } = useApp();
  const guide = useMemo(() => renderMarkdown(guideDoc, { skipTitle: true }), []);
  const model = useMemo(() => renderMarkdown(modelDoc, { skipTitle: true, idPrefix: 'model-' }), []);
  const limits = useMemo(() => {
    const general = [
      { lead: 'Gold efficiency is a heuristic, not a tier list', rest: 'It says what a bundle of stats would cost elsewhere, not whether the item wins games.' },
      { lead: 'Passive values depend on assumptions', rest: 'Uptime, procs per fight and stacks are defaults you can move in Expert; values marked est. are judgment calls.' },
      { lead: 'One scenario at a time', rest: 'A value that looks good against a tank can look poor against a squishy target — switch the target before drawing conclusions.' },
      { lead: `Levels 1–18, Summoner’s Rift and patch ${view.patch} only`, rest: '' },
    ];
    return [...general, ...modelLimits()];
  }, [view.patch]);
  const toc = useMemo(() => [
    ...guide.headings.filter((h) => h.level === 2).map((h) => ({ id: h.id, text: h.text })),
    { id: 'known-limitations', text: 'Known limitations' },
    { id: 'appendix', text: 'Appendix: the full model' },
    { id: 'legal', text: 'Legal' },
  ], [guide]);
  const [active, setActive] = useState(toc[0]?.id ?? '');
  useMeta({ title: 'Guide — how Gold Value works', description: 'How to read Gold Value: the workbench, efficiency against the class median, champion fit and playstyle, damage over a fight, estimates and Expert mode, match analysis, and the known limitations — with the full model in an appendix.' });

  useEffect(() => {
    const els = toc.map((t) => document.getElementById(t.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: '-10% 0px -70% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [toc]);
  // Deep links (also old /methodology#… ones) land on the section, opening the appendix when it holds it.
  useEffect(() => {
    if (location.hash) openTarget(decodeURIComponent(location.hash.slice(1)));
    const on = () => openTarget(decodeURIComponent(location.hash.slice(1)));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const prices = [...view.statPrices].sort((a, b) => a.channel.localeCompare(b.channel) || statMeta(a.stat).label.localeCompare(statMeta(b.stat).label));

  return (
    <div className="page page--method">
      <div className="wrap method">
        <nav className="toc" aria-label="On this page">
          <details open>
            <summary className="label">On this page</summary>
            <ol>
              {toc.map((t) => <li key={t.id}><a href={`#${t.id}`} className={cx(active === t.id && 'is-active')} aria-current={active === t.id ? 'location' : undefined}>{t.text}</a></li>)}
            </ol>
          </details>
        </nav>
        <article className="prose">
          <p className="label">Guide · patch {view.patch}</p>
          <h1>How Gold Value works</h1>
          {guide.nodes}

          <h2 id="known-limitations">Known limitations</h2>
          <div className="limits" data-testid="limits">
            <p className="label"><span className="tag">beta</span> Every number is a model, not match data</p>
            <ul>{limits.slice(0, LIMITS_SHOWN).map((l, i) => <li key={i} title={l.rest}><strong>{l.lead}</strong>{l.rest ? <> — {l.rest}</> : null}</li>)}</ul>
            {limits.length > LIMITS_SHOWN && (
              <details className="limits__more">
                <summary>…and {limits.length - LIMITS_SHOWN} more</summary>
                <ul>{limits.slice(LIMITS_SHOWN).map((l, i) => <li key={i}><strong>{l.lead}</strong>{l.rest ? <> — {l.rest}</> : null}</li>)}</ul>
              </details>
            )}
            <p className="small">Grades: <GradeBadge grade="A" verbose /> arithmetic · <GradeBadge grade="B" verbose /> modelled · <GradeBadge grade="C" /> a judgment call.</p>
          </div>

          <details className="appendix" id="appendix" data-testid="appendix">
            <summary><span className="appendix__title">Appendix: the full model, stat prices, scenario presets and data sources</span></summary>
            {model.nodes}
              <h2 id="live-stat-prices">Stat prices in this patch</h2>
              <p>Gold per point for every stat the engine prices. “Wiki anchor” prices come straight from the cheapest basic item that grants only that stat; “derived” prices are obtained by subtraction from a composite item. Stats the wiki does not price are priced by the model (shown here at the default preset; the engine recomputes them for the scenario at hand).</p>
              <div className="md-table" tabIndex={0} role="region" aria-label="Stat prices">
                <table className="ledger">
                  <thead><tr><th scope="col">Stat</th><th scope="col" className="r">Gold / point</th><th scope="col">Channel</th><th scope="col">Source</th><th scope="col">Derivation</th></tr></thead>
                  <tbody>
                    {prices.map((p) => (
                      <tr key={p.stat}>
                        <th scope="row"><StatTag stat={p.stat} /> {statMeta(p.stat).label}{statMeta(p.stat).unit ? ' (per 1%)' : ''}</th>
                        <td className="r num">{p.goldPerPoint ? fmtNum(p.goldPerPoint, 2) : '—'}</td>
                        <td>{p.channel}</td>
                        <td>{p.pricing === 'fixed' ? (p.source === 'wiki-anchor' ? 'wiki anchor' : p.source) : p.pricing === 'none' ? 'not valued' : p.pricing === 'gold-income' ? 'gold income' : 'model'}</td>
                        <td className="dim">{p.derivation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h2 id="scenario-presets">Scenario presets</h2>
              <p>The fight every damage, shield and penetration value is measured in. Pick one with the target and stage in the workbench (or “change” on the Items page); the level can be moved independently.</p>
              <div className="md-table" tabIndex={0} role="region" aria-label="Scenario presets">
                <table className="ledger">
                  <thead><tr><th scope="col">Preset</th><th scope="col" className="r">Level</th><th scope="col" className="r">Target HP</th><th scope="col" className="r">Armor</th><th scope="col" className="r">MR</th><th scope="col" className="r">Fight</th><th scope="col" className="r">Between fights</th><th scope="col" className="r">Loadout budget</th></tr></thead>
                  <tbody>
                    {view.scenarios.map((s) => (
                      <tr key={s.id}>
                        <th scope="row">{s.label}</th>
                        <td className="r num">{s.level}</td><td className="r num">{fmtNum(s.target.maxHealth)}</td><td className="r num">{s.target.armor}</td><td className="r num">{s.target.magicResist}</td>
                        <td className="r num">{s.fightDuration} s</td><td className="r num">{s.fightInterval} s</td><td className="r num">{fmtNum(s.baselineGold)} g</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <h2 id="data-sources">Data sources</h2>
              <ul>
                <li><strong>Items</strong> — the {view.items.length} Summoner’s Rift items of patch {view.patch}: costs, stats and passive constants are read from the game’s own data files (via CommunityDragon), cross-checked against Riot’s Data Dragon.</li>
                <li><strong>Champions</strong> — base stats, cooldowns, costs and damage ratios for all {view.kits.length} champions from the same game data, with a small set of documented hand corrections where the data cannot express a mechanic.</li>
                <li><strong>Stat prices</strong> — re-derived from current item costs using the League of Legends Wiki’s method. The wiki’s published table is used only as a test oracle; none of its content is shipped.</li>
                <li><strong>Icons</strong> — item and champion icons from Riot’s Data Dragon, served from this site. The site makes no third-party requests.</li>
              </ul>
            </details>

          <h2 id="legal">Legal</h2>
          <p>{RIOT_DISCLAIMER}</p>
          <p>Fonts: Archivo and IBM Plex Mono, both under the SIL Open Font License, self-hosted.</p>
        </article>
      </div>
    </div>
  );
}
