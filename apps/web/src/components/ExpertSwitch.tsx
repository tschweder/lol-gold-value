/**
 * The Simple / Expert switch (top bar, `x`) and the "Custom assumptions" chip: in Simple, a link that carries
 * Expert-only parameters still counts them — the chip says how many, and offers to show them or reset them.
 */
import { useMemo } from 'react';
import { setExpert, toggleExpert, useExpert } from '@/state/expert';
import { useQuery, type Patch } from '@/state/url';
import { Kbd, useHotkey } from './ui';

/** URL parameters that only Expert can set (assumptions the Simple view does not show). */
export const isExpertParam = (k: string): boolean =>
  /^(t|rt|stk|d)\./.test(k) || ['play', 'g', 'fm', 'prio', 'ranks', 'combo', 'crit', 'kill'].includes(k);

export function ExpertSwitch() {
  const expert = useExpert();
  useHotkey('x', (e) => { e.preventDefault(); toggleExpert(); });
  return (
    <button type="button" role="switch" aria-checked={expert} className="xswitch" onClick={toggleExpert} data-testid="expert-switch"
      title={expert ? 'Expert: every detail, formula and assumption. Switch off for the simple view (X)' : 'Simple view. Switch on Expert for every detail, formula and assumption (X)'}>
      <span className="xswitch__track" aria-hidden><span className="xswitch__thumb" /></span>
      <span className="xswitch__label">Expert</span>
      <span className="hide-mobile"><Kbd>X</Kbd></span>
    </button>
  );
}

export function CustomAssumptionsChip() {
  const expert = useExpert();
  const { params, set } = useQuery();
  const keys = useMemo(() => [...new Set([...params.keys()].filter(isExpertParam))], [params]);
  if (expert || keys.length === 0) return null;
  const reset = () => { const p: Patch = {}; for (const k of keys) p[k] = null; set(p); };
  return (
    <div className="wrap"><p className="xchip" role="status" data-testid="custom-assumptions">
      <span>Custom assumptions <span className="num">({keys.length})</span></span>
      <button type="button" className="link" onClick={() => setExpert(true)} data-testid="custom-show">Show</button>
      <button type="button" className="link" onClick={reset} data-testid="custom-reset">Reset</button>
    </p></div>
  );
}
