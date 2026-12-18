/**
 * The loadout: every input of the workbench, each once, in this order — champion, level, target (stage), six slots,
 * runes, pin as B, notes; Expert adds playstyle and grades. Desktop: a sticky left column. Phones: a strip that opens
 * the same panel in a sheet.
 */
import { useState } from 'react';
import type { BuildValuation } from '@/engine';
import { useApp, useCtx } from '@/state/app';
import { useQuery } from '@/state/url';
import { useBuild } from '@/state/build';
import { useSetScenario } from '@/state/scenario';
import { openChampionPicker } from '@/state/ui';
import { showToast } from '@/state/toast';
import { useExpert } from '@/state/expert';
import { ChampIcon, ItemIcon, Kbd, Segmented } from '@/components/ui';
import { NumberStepper } from '@/components/NumberStepper';
import { Slots } from '@/components/ItemSlots';
import { Help } from '@/components/Popover';
import { Sheet } from '@/components/Sheet';
import { GradeControl, PlaystyleControl } from '@/components/context/Controls';
import { RuneEditor } from '@/runes/RuneEditor';
import { fmtGold } from '@/lib/format';
import { StageControl } from '@/build/results';

export interface LoadoutProps {
  bv: BuildValuation;
  pickSlot: number | null;
  onOpenSlot: (slot: number) => void;
  suppressedBySlot: boolean[];
  overCapBySlot: string[];
  notices: string[];
  cmpIds: number[] | null;
  exampleHint: boolean;
}

export function LoadoutPanel(p: LoadoutProps) {
  const { view } = useApp();
  const ctx = useCtx();
  const { set } = useQuery();
  const build = useBuild();
  const expert = useExpert();
  const { phaseChoice, setPhase, setTarget } = useSetScenario();
  const ids = build.ids;
  const [arrange, setArrange] = useState<number | null>(null);
  const presetLevel = view.scenarioById.get(ctx.scenarioId)?.level;
  const stageTitle = (p.bv.stage?.label ?? ctx.scenario.label).split(/\s*[(,]|\s+vs\s/)[0];
  const auto = phaseChoice === 'auto';

  return (
    <div className="lo" data-testid="loadout">
      {/* 1. champion */}
      <div className="lo__champ" data-testid="lo-champion">
        {ctx.kit ? <ChampIcon kit={ctx.kit} size={48} /> : <span className="champ-card__none lo__none" aria-hidden>∅</span>}
        <div className="lo__champtext">
          <span className="label">Champion</span>
          <strong className="lo__champname" data-testid="lo-champion-name">{ctx.kit?.name ?? 'Any champion'}</strong>
          {!ctx.kit && <span className="small muted">generic values</span>}
        </div>
        <span className="lo__champbtns">
          <button type="button" className="btn btn--sm" onClick={openChampionPicker} data-testid="lo-change">Change <span className="hide-mobile"><Kbd>C</Kbd></span></button>
          {ctx.kit && <button type="button" className="btn btn--ghost btn--sm btn--icon" onClick={() => set({ champ: null, rp: null })} aria-label="Clear champion (generic values)" title="Clear champion" data-testid="lo-clear">×</button>}
        </span>
      </div>

      {/* 2. level */}
      <div className="dfield lo__row">
        <span className="dfield__label" id="lo-lvl">Level</span>
        <NumberStepper labelledBy="lo-lvl" value={ctx.level} min={1} max={18} step={1} onChange={(n) => set({ lvl: n === presetLevel ? null : n })} testid="lo-level" />
      </div>

      {/* 3. target, stage */}
      <div className="lo__row lo__target">
        <span className="dfield__label">Target</span>
        <Segmented size="sm" label="Target" value={ctx.target} onChange={setTarget} options={view.targets.map((t) => ({ value: t.id, label: t.label }))} />
      </div>
      {expert ? (
        <div className="lo__stage" data-testid="lo-stage"><StageControl bv={p.bv} /></div>
      ) : (
        <div className="lo__stageline small" data-testid="lo-stage-line">
          <span>{stageTitle} · {auto ? 'auto' : 'set by you'}</span>
          <Help title="The fight stage" testid="stage-help" align="left">
            <p>{auto ? <>The stage follows the build’s cost: <strong>{stageTitle}</strong> has the standard budget nearest this {fmtGold(p.bv.totals.cost)} g build. Champion fit is judged against champions with that much gold.</> : <>Set by you: <strong>{stageTitle}</strong>.</>} Switch on Expert to choose the stage yourself.</p>
          </Help>
        </div>
      )}

      {/* 4. items */}
      <div className="lo__items">
        <div className="slots-head">
          <span className="label">Items</span>
          <span className="num slots-head__cost"><span className="cost">{fmtGold(p.bv.totals.cost)}</span><span className="unit">g</span></span>
          <span className="slots-head__actions">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => build.undo()} disabled={!build.canUndo} data-testid="undo">Undo</button>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => build.clear()} disabled={!ids.length}>Clear</button>
          </span>
        </div>
        <Slots ids={ids} active={p.pickSlot} suppressed={p.suppressedBySlot} overCap={p.overCapBySlot} onOpen={p.onOpenSlot} arrange={arrange} onSelect={setArrange} />
        {arrange !== null ? (
          <div className="arrange" data-testid="arrange">
            <button type="button" className="btn btn--sm" onClick={() => { build.move(arrange, arrange - 1); setArrange(arrange - 1); }} disabled={arrange <= 0} data-testid="move-left">◂ Move left</button>
            <button type="button" className="btn btn--sm" onClick={() => { build.move(arrange, arrange + 1); setArrange(arrange + 1); }} disabled={arrange >= ids.length - 1} data-testid="move-right">Move right ▸</button>
            <button type="button" className="btn btn--sm btn--primary" onClick={() => setArrange(null)}>Done</button>
          </div>
        ) : ids.length > 1 && <button type="button" className="btn btn--sm btn--ghost reorder-btn" onClick={() => setArrange(0)} data-testid="reorder">Reorder items</button>}
        {p.exampleHint && <p className="lo__hint small" data-testid="example-hint">Example build — replace any slot.</p>}
      </div>

      {/* 5. runes */}
      <RuneEditor runes={ctx.runes} champName={ctx.kit?.name} compact />

      {/* 6. pin as B */}
      <div className="lo__pin">
        {p.cmpIds === null
          ? <button type="button" className="btn btn--sm" onClick={() => { set({ cmp: ids.join(',') }); showToast('Pinned as build B — keep editing to compare against it'); }} disabled={!ids.length} data-testid="lo-pin">Pin as B</button>
          : <span className="lo__pinned"><span className="label">Pinned B</span><span className="pinned__icons">{p.cmpIds.map((id, i) => { const it = view.itemById.get(id); return it ? <ItemIcon key={i} item={it} size={22} /> : null; })}</span>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => { const a = ids.join(','); build.setAll(p.cmpIds!); set({ cmp: a }); }}>Swap</button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => set({ cmp: null })}>Unpin</button></span>}
      </div>

      {/* 7. notes */}
      {p.notices.length > 0 && (
        <details className="lo__notes" data-testid="lo-notes">
          <summary><span className="num">{p.notices.length}</span> note{p.notices.length === 1 ? '' : 's'}</summary>
          <ul data-testid="build-warnings">{p.notices.map((w, i) => <li key={i}>{w}</li>)}</ul>
        </details>
      )}

      {/* 8. Expert: playstyle and grades */}
      {expert && <div className="lo__expert" data-testid="lo-expert"><PlaystyleControl /><GradeControl /></div>}
    </div>
  );
}

/** Phones: champion, level and the six items in one sticky line; "Edit" opens the panel in a sheet. */
export function LoadoutStrip(p: LoadoutProps & { open: boolean; setOpen: (v: boolean) => void }) {
  const { view } = useApp();
  const ctx = useCtx();
  const build = useBuild();
  return (
    <>
      <button type="button" className="lo-strip" onClick={() => p.setOpen(true)} aria-haspopup="dialog" data-testid="loadout-strip">
        {ctx.kit ? <ChampIcon kit={ctx.kit} size={32} /> : <span className="champ-chip__none" aria-hidden>∅</span>}
        <span className="lo-strip__text"><strong>{ctx.kit?.name ?? 'Any champion'}</strong><span className="num small muted">Lv {ctx.level} · {ctx.target}</span></span>
        <span className="lo-strip__items">{Array.from({ length: 6 }, (_, i) => { const it = view.itemById.get(build.ids[i]); return it ? <ItemIcon key={i} item={it} size={22} /> : <span key={i} className="lo-strip__empty" />; })}</span>
        <span className="ctx-summary__edit">Edit</span>
      </button>
      {p.open && <Sheet title="Loadout" onClose={() => p.setOpen(false)} testid="loadout-sheet"><LoadoutPanel {...p} onOpenSlot={(i) => { p.setOpen(false); p.onOpenSlot(i); }} /></Sheet>}
    </>
  );
}
