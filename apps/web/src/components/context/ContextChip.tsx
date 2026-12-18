/**
 * The context of the Items, item and champion pages, as one compact line: "for [Jinx ▾ ×] · Mid game vs bruiser
 * [change]". "change" opens the level, stage and target (Expert adds grades and playstyle) — a popover on wide
 * screens, a sheet on phones. (Replaces the global context bar; the workbench's loadout is its own context.)
 */
import { useState } from 'react';
import { useApp, useCtx } from '@/state/app';
import { useQuery } from '@/state/url';
import { openChampionPicker } from '@/state/ui';
import { useSetScenario } from '@/state/scenario';
import { useExpert } from '@/state/expert';
import { ChampIcon, Kbd, Segmented, useIsMobile } from '../ui';
import { Popover } from '../Popover';
import { Sheet } from '../Sheet';
import { clamp } from '@/lib/format';
import { GradeControl, PlaystyleControl } from './Controls';

export function LevelControl() {
  const { view } = useApp();
  const ctx = useCtx();
  const { set } = useQuery();
  const setLevel = (n: number) => {
    const lvl = clamp(n, 1, 18);
    const presetLevel = view.scenarioById.get(ctx.scenarioId)?.level;
    set({ lvl: lvl === presetLevel ? null : lvl });
  };
  return (
      <div className="ctx__group">
        <span className="label" id="ctx-lvl">Level</span>
        <div className="stepper" role="group" aria-labelledby="ctx-lvl">
          <button type="button" className="stepper__btn" onClick={() => setLevel(ctx.level - 1)} disabled={ctx.level <= 1} aria-label="Level down">−</button>
          <input
            className="stepper__value num" type="number" min={1} max={18} value={ctx.level} aria-label="Champion level" inputMode="numeric"
            onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n) && n >= 1) setLevel(Math.round(n)); }}
          />
          <button type="button" className="stepper__btn" onClick={() => setLevel(ctx.level + 1)} disabled={ctx.level >= 18} aria-label="Level up">+</button>
        </div>
      </div>
  );
}

export function FightControl() {
  const { view } = useApp();
  const ctx = useCtx();
  const { phaseChoice, setPhase, setTarget, onBuild } = useSetScenario();
  // On the build page the stage can follow the build's cost ("Auto"); the option names what it resolved to.
  const phaseOptions = [
    ...(onBuild ? [{ value: 'auto', label: ctx.phaseAuto ? `Auto · ${view.phases.find((p) => p.id === ctx.phase)?.label ?? ctx.phase}` : 'Auto', title: 'Follow the build: the stage whose standard budget is nearest the build’s cost' }] : []),
    ...view.phases.map((p) => ({ value: p.id, label: p.label, title: `${p.title} — level ${p.level}, ${p.baselineGold.toLocaleString('en-US')} g standard budget` })),
  ];
  return (
      <div className="ctx__group ctx__fight">
        <span className="label">Fight</span>
        <Segmented size="sm" label="Game stage" value={onBuild && phaseChoice === 'auto' ? 'auto' : ctx.phase} onChange={setPhase} options={phaseOptions} />
        <span className="ctx__vs">vs</span>
        <Segmented size="sm" label="Target" value={ctx.target} onChange={setTarget}
          options={view.targets.map((t) => ({ value: t.id, label: t.label }))} />
      </div>
  );
}

function ContextControls() {
  const ctx = useCtx();
  const expert = useExpert();
  return (
    <div className="ctx ctx--stacked" data-testid="context-controls">
      <LevelControl />
      <FightControl />
      {expert && <GradeControl />}
      {expert && <PlaystyleControl />}
      <p className="ctx__target num" title="The enemy this scenario fights, and the gold a champion is assumed to have spent">
        vs {ctx.scenario.target.maxHealth.toLocaleString('en-US')} HP · {ctx.scenario.target.armor} AR · {ctx.scenario.target.magicResist} MR · {ctx.scenario.baselineGold.toLocaleString('en-US')} g budget
      </p>
    </div>
  );
}

export function ContextChip() {
  const { view } = useApp();
  const ctx = useCtx();
  const { set } = useQuery();
  const mobile = useIsMobile();
  const [sheet, setSheet] = useState(false);
  const phaseTitle = view.phases.find((p) => p.id === ctx.phase)?.title ?? ctx.phase;
  const target = view.targets.find((t) => t.id === ctx.target)?.label.toLowerCase() ?? ctx.target;
  return (
    <div className="cchip" data-testid="context-chip" aria-label="Evaluation context">
      <span className="cchip__for">for</span>
      <button type="button" className="champ-chip" onClick={openChampionPicker} aria-haspopup="dialog" data-testid="champion-button" title="Pick a champion (C)">
        {ctx.kit ? <ChampIcon kit={ctx.kit} size={22} /> : <span className="champ-chip__none" aria-hidden>∅</span>}
        <span className="champ-chip__name">{ctx.kit ? ctx.kit.name : 'Any champion'}</span>
        <span aria-hidden className="cchip__caret">▾</span>
        <span className="hide-mobile"><Kbd>C</Kbd></span>
      </button>
      {ctx.kit && <button type="button" className="btn btn--ghost btn--sm btn--icon" onClick={() => set({ champ: null, rp: null })} aria-label="Clear champion (generic values)" title="Clear champion" data-testid="cchip-clear">×</button>}
      <span className="cchip__fight" data-testid="cchip-fight">· {phaseTitle}{ctx.levelOverridden ? `, level ${ctx.level}` : ''} vs {target}{ctx.grade !== 'all' ? ` · grades ${ctx.grade === 'ab' ? 'A+B' : 'A'}` : ''}</span>
      {mobile ? (
        <>
          <button type="button" className="link cchip__change" onClick={() => setSheet(true)} data-testid="cchip-open">change</button>
          {sheet && <Sheet title="Context" ariaLabel="Evaluation context" onClose={() => setSheet(false)} testid="cchip-popover"><ContextControls /></Sheet>}
        </>
      ) : (
        <Popover label="change" title="Context" testid="cchip" buttonClass="link cchip__change" align="left"><ContextControls /></Popover>
      )}
    </div>
  );
}
