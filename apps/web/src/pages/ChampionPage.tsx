import { useMemo } from 'react';
import { ContextChip } from '@/components/context/ContextChip';
import { useMeta } from '@/lib/meta';
import { Link, useParams } from 'react-router-dom';
import type { AbilityKit, StatKey } from '@/engine';
import { useApp, useCtx } from '@/state/app';
import { carriedSearch, useQuery } from '@/state/url';
import { ChampIcon, EmptyState, SectionLabel, StatTag , Skeleton } from '@/components/ui';
import { DivergingBar, ShareBar } from '@/components/bars';
import { cx, fmtFit, fmtGold, fmtNum, fmtPct, toneArrow, toneOf, toneWord } from '@/lib/format';
import { statMeta } from '@/lib/stats';
import { Help } from '@/components/Popover';
import { ChampionSheet } from '@/champion/ChampionSheet';

const QUALITY = {
  full: { label: 'Kit fully parsed', tone: 'ok', text: 'Every ability was read from the game data.' },
  partial: { label: 'Partially parsed', tone: 'warn', text: 'Some ability formulas could not be read — treat these weights as approximate.' },
  fallback: { label: 'Class fallback', tone: 'warn', text: 'Ability data could not be parsed; this profile falls back to the class archetype.' },
} as const;

export default function ChampionPage() {
  const { id = '' } = useParams();
  const { view, engine } = useApp();
  const ctx = useCtx();
  const { params, set } = useQuery();
  const kit = view.kitById.get(id) ?? view.kits.find((k) => k.id.toLowerCase() === id.toLowerCase());
  const search = carriedSearch(params);
  useMeta({
    title: kit ? `${kit.name} — which stats and items are worth the most` : 'Champion not found',
    description: kit ? `How much each stat is worth to ${kit.name}: fit per stat with the reason, damage by source, ultimate cooldown and availability, and the caveats of the model.` : undefined,
    noindex: !kit,
  });

  const profile = useMemo(() => {
    if (!kit) return null;
    try { return engine.championProfile(kit.id, ctx.scenario); } catch { return null; }
  }, [engine, kit, ctx.scenario]);

  if (!kit || !profile) {
    return (
      <div className="page page--champ"><div className="wrap">
        <EmptyState title="Champion not found" action={<Link className="btn" to={{ pathname: '/items', search }}>Back to all items</Link>}>
          There is no champion “{id}” in patch {view.patch}. Pick one with the champion button (C).
        </EmptyState>
      </div></div>
    );
  }

  const q = QUALITY[profile.parseQuality];
  const isContext = ctx.championId === kit.id;

  return (
    <div className="page page--champ">
      <div className="wrap">
        <nav className="crumbs" aria-label="Breadcrumb"><Link to={{ pathname: '/items', search }}>Items</Link><span aria-hidden>/</span><span>Champions</span><span aria-hidden>/</span><span aria-current="page">{kit.name}</span></nav>
        <header className="champ-head">
          <ChampIcon kit={kit} size={88} />
          <div className="champ-head__text">
            <p className="label"><>Champion profile · {ctx.scenario.label}{/level/i.test(ctx.scenario.label) ? '' : `, level ${ctx.level}`}</></p>
            <h1>{kit.name}</h1>
            <p className="champ-head__meta">
              {kit.tags.map((t) => <span className="tag" key={t}>{t}</span>)}{!kit.tags.some((t) => t.toLowerCase() === kit.archetype) && <span className="tag">plays as {kit.archetype}</span>}
              <span className="tag">{kit.attackType} · {kit.attackRange}</span><span className="tag">{kit.adaptive} damage</span><span className="tag">{kit.usesMana ? 'mana' : kit.resource === 'None' ? 'no resource' : kit.resource}</span>
              <span className="tag" title={q.text} data-testid="kit-quality">{q.label}</span>
            </p>
          </div>
          <div className="champ-head__actions">
            <Link className="btn btn--primary" to={{ pathname: '/', search: carriedSearch(params, { champ: kit.id }) }} data-testid="open-workbench">Open in workbench</Link>
            <Link className="btn btn--ghost" to={{ pathname: '/items', search: carriedSearch(params, { champ: kit.id }) }}>Items for {kit.name}</Link>
          </div>
        </header>
        <ContextChip />

        <ChampionSheet kit={kit} />
      </div>
    </div>
  );
}
