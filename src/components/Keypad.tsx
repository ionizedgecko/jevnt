import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { num, parseNum } from '../logic/format';
import { BAR_STEP, type Scale, stepWeight } from '../logic/weights';
import { Sheet } from './Sheet';

interface Props {
  title: string; unit: string; value: number | null; scale: Scale; decimals: boolean;
  onSave: (n: number) => void; onClose: () => void;
  /** Endre vektsteget for øvelsen. Mangler når vektene regnes ut fra skivene. */
  onStep?: (step: number) => void;
  /** Øvelsen kan gjøres uten vekt. Da er «Uten vekt» et eget valg. */
  onBare?: () => void;
  /** Skivene for vekten som er skrevet inn. `pick` skriver inn en annen vekt. */
  plates?: (kg: number | null, pick: (kg: number) => void) => ComponentChildren;
}

const STEPS = [0.5, 1, 1.25, 2, 2.5, 5, 10];
/** Stegene som kan velges. På en stang må steget gå opp med skiver på begge sider. */
export const stepsFor = (scale: Scale) => ('bar' in scale ? STEPS.filter((s) => s >= BAR_STEP) : STEPS);

export function Keypad({ title, unit, value, scale, decimals, onSave, onClose, onStep, onBare, plates }: Props) {
  const [text, setText] = useState(value === null ? '' : num(value));
  const [fresh, setFresh] = useState(true);
  const [steps, setSteps] = useState(false);
  const current = parseNum(text);

  const press = (key: string) => {
    const base = fresh ? '' : text;
    if (key === ',' && base.includes(',')) return;
    if (base.replace(',', '').length >= 5) return;
    setText(key === ',' && base === '' ? '0,' : base + key);
    setFresh(false);
  };
  const erase = () => { setText(fresh ? '' : text.slice(0, -1)); setFresh(false); };
  const step = (dir: 1 | -1) => { setText(num(stepWeight(scale, current ?? 0, dir))); setFresh(true); };

  return (
    <Sheet title={title} onClose={onClose}>
      <div class="row">
        <button class="step" aria-label="Mindre" onClick={() => step(-1)}>−</button>
        <output class="keypad-value grow" aria-live="polite">{text || '–'} <small>{unit}</small></output>
        <button class="step" aria-label="Mer" onClick={() => step(1)}>+</button>
      </div>
      {onBare && <button class="wide" aria-pressed={current === 0} onClick={onBare}>Uten vekt</button>}
      {plates?.(current, (n) => { setText(num(n)); setFresh(true); })}
      {onStep && 'step' in scale && !steps && (
        <button class="plain small" onClick={() => setSteps(true)}>Vektsteg: {num(scale.step)} kg. Endre</button>
      )}
      {onStep && 'step' in scale && steps && (
        <div class="chips" role="group" aria-label="Vektsteg for øvelsen">
          {stepsFor(scale).map((s) => <button key={s} aria-pressed={s === scale.step} onClick={() => { onStep(s); setSteps(false); }}>{num(s)}</button>)}
        </div>
      )}
      <div class="keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => <button key={k} onClick={() => press(k)}>{k}</button>)}
        {decimals ? <button aria-label="Komma" onClick={() => press(',')}>,</button> : <span />}
        <button onClick={() => press('0')}>0</button>
        <button aria-label="Slett siffer" onClick={erase}>⌫</button>
      </div>
      <button class="primary wide" disabled={current === null} onClick={() => current !== null && onSave(current)}>Bruk</button>
    </Sheet>
  );
}
