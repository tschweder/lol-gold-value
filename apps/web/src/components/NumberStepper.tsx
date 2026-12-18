/** A number field with − / + steppers (Enter or blur commits; ↑ ↓ step). */
import { useEffect, useRef, useState } from 'react';
import { clamp } from '@/lib/format';

export function NumberStepper({ value, min, max, step, onChange, labelledBy, testid, unit }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; labelledBy: string; testid?: string; unit?: string }) {
  const [text, setText] = useState(String(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setText(String(Math.round(value * 100) / 100)); }, [value]);
  const commit = (t: string) => { const n = Number(t); if (t.trim() !== '' && Number.isFinite(n)) onChange(clamp(n, min, max)); else setText(String(value)); };
  return (
    <span className="stepper dstep" role="group" aria-labelledby={labelledBy} data-testid={testid}>
      <button type="button" className="stepper__btn" onClick={() => onChange(clamp(value - step, min, max))} disabled={value <= min} aria-label="Decrease">−</button>
      <input className="stepper__value num" type="text" inputMode="decimal" value={text} aria-labelledby={labelledBy}
        onFocus={() => { focused.current = true; }}
        onBlur={(e) => { focused.current = false; commit(e.target.value); }}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit((e.target as HTMLInputElement).value);
          else if (e.key === 'ArrowUp') { e.preventDefault(); onChange(clamp(value + step, min, max)); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); onChange(clamp(value - step, min, max)); }
        }} />
      {unit && <span className="dstep__unit">{unit}</span>}
      <button type="button" className="stepper__btn" onClick={() => onChange(clamp(value + step, min, max))} disabled={value >= max} aria-label="Increase">+</button>
    </span>
  );
}
