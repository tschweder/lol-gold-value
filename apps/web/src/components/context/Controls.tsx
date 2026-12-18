/** Context controls shared by the context chip and the workbench loadout: confidence grades and playstyle. */
import { useCtx } from '@/state/app';
import { useQuery, type GradeMode } from '@/state/url';
import { Segmented } from '../ui';

const GRADE_OPTIONS: { value: GradeMode; label: string; title: string }[] = [
  { value: 'a', label: 'A', title: 'Only grade A: pure arithmetic' },
  { value: 'ab', label: 'A+B', title: 'Grades A and B: no judgment calls in the numbers' },
  { value: 'all', label: 'All', title: 'Grades A, B and C — C values are estimates' },
];

export function GradeControl() {
  const ctx = useCtx();
  const { set } = useQuery();
  return (
      <div className="ctx__group ctx__grades">
        <span className="label" title="A = arithmetic, B = modelled, C = estimate">Grades</span>
        <Segmented size="sm" label="Confidence grades included" value={ctx.grade} onChange={(g) => set({ g: g === 'all' ? null : g })} options={GRADE_OPTIONS} />
      </div>
  );
}

/** The playstyle slider (only with a champion) and its one-line explanation. */
export function PlaystyleControl() {
  const ctx = useCtx();
  const { set } = useQuery();
  return (
    <>
      {ctx.kit && ctx.playstyle && (
        <div className="ctx__group ctx__play" data-testid="playstyle" data-neutral={ctx.playstyle.neutral} data-default={ctx.playstyle.isDefault}>
          <span className="label" id="ctx-play" title={`How much of ${ctx.kit.name}’s job is damage rather than staying alive. Stats for the other job are discounted on items built for it — never boosted.`}>Playstyle</span>
          <span className="play__end">alive</span>
          <span className="play__track">
            <input type="range" min={0} max={100} step={5} value={Math.round(ctx.playstyle.share * 100)} disabled={ctx.playstyle.neutral} aria-labelledby="ctx-play" data-testid="playstyle-slider"
              aria-valuetext={`${Math.round(ctx.playstyle.share * 100)}% damage, ${100 - Math.round(ctx.playstyle.share * 100)}% staying alive`}
              style={{ ['--fill' as string]: `${Math.round(ctx.playstyle.share * 100)}%` }}
              onChange={(e) => { const v = Number(e.target.value); set({ play: Math.abs(v / 100 - ctx.playstyle!.defaultShare) < 0.005 ? null : v }); }} />
            <span className="play__tick" style={{ left: `${ctx.playstyle.defaultShare * 100}%` }} title={`Default for ${ctx.kit.name}: ${Math.round(ctx.playstyle.defaultShare * 100)}% damage (${ctx.playstyle.basis})`} aria-hidden />
          </span>
          <span className="play__end">damage</span>
          <output className="num play__value" data-testid="playstyle-value">{ctx.playstyle.neutral ? 'off' : `${Math.round(ctx.playstyle.share * 100)}%`}{ctx.playstyle.isDefault && <small> default</small>}</output>
          {!ctx.playstyle.isDefault && <button type="button" className="btn btn--ghost btn--sm" onClick={() => set({ play: null })} data-testid="playstyle-reset" title={`Back to ${ctx.kit.name}’s default (${Math.round(ctx.playstyle.defaultShare * 100)}% damage)`}>Reset</button>}
          <button type="button" className="chip chip--sm" aria-pressed={ctx.playstyle.neutral} onClick={() => set({ play: ctx.playstyle!.neutral ? null : 'neutral' })} data-testid="playstyle-neutral" title="Role-agnostic numbers: nothing is discounted for playstyle">No role weighting</button>
        </div>
      )}
      {ctx.kit && ctx.playstyle && (
        <p className="ctx__playnote" data-testid="playstyle-note">
          {ctx.playstyle.neutral
            ? <>Playstyle weighting is off: every stat counts as if {ctx.kit.name} wanted damage and survivability alike.</>
            : <>Playstyle: {ctx.kit.name}’s job is counted as <span className="num">{Math.round(ctx.playstyle.share * 100)}%</span> damage, <span className="num">{100 - Math.round(ctx.playstyle.share * 100)}%</span> staying alive{ctx.playstyle.isDefault && ctx.playstyle.basis ? <> — the default from <span data-testid="playstyle-basis">{ctx.playstyle.basis}</span></> : null}. On an item built for the other job, that side’s value is scaled down, never up.</>}
        </p>
      )}
    </>
  );
}
