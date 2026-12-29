import { useState } from 'preact/hooks';
import { num, parseNum } from '../logic/format';
import { platesFor, type Scale, stepWeight } from '../logic/weights';
import { Sheet } from './Sheet';

interface Props {
  title: string; unit: string; value: number | null; scale: Scale; decimals: boolean;
  onSave: (n: number) => void; onClose: () => void;
  /** Endre vektsteget for øvelsen. Mangler når vektene regnes ut fra skivene. */
  onStep?: (step: number) => void;
}

export const STEPS = [0.5, 1, 1.25, 2, 2.5, 5, 10];

export function Keypad({ title, unit, value, scale, decimals, onSave, onClose, onStep }: Props) {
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

  const plates = current === null ? null : platesFor(scale, current);
  const loads = 'loads' in scale ? scale.loads : null;
  return (
    <Sheet title={title} onClose={onClose}>
      <div class="row">
        <button class="big" aria-label="Mindre" onClick={() => step(-1)}>−</button>
        <output class="keypad-value grow" aria-live="polite">{text || '–'} <small>{unit}</small></output>
        <button class="big" aria-label="Mer" onClick={() => step(1)}>+</button>
      </div>
      {loads && current !== null && (
        <p class="small muted" style="text-align:center">
          {plates
            ? plates.length ? `På hver side: ${group(plates)}` : 'Uten skiver'
            : `Kan ikke bygges med skivene dine. Nærmeste under: ${num(loads.findLast((l) => l.kg <= current)?.kg ?? loads[0]!.kg)} kg`}
        </p>
      )}
      {onStep && 'step' in scale && !steps && (
        <button class="plain small" onClick={() => setSteps(true)}>Vektsteg: {num(scale.step)} kg. Endre</button>
      )}
      {onStep && 'step' in scale && steps && (
        <div class="chips" role="group" aria-label="Vektsteg for øvelsen">
          {STEPS.map((s) => <button key={s} aria-pressed={s === scale.step} onClick={() => { onStep(s); setSteps(false); }}>{num(s)}</button>)}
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

function group(plates: number[]): string {
  const counts = new Map<number, number>();
  for (const p of plates) counts.set(p, (counts.get(p) ?? 0) + 1);
  return [...counts].map(([kg, n]) => `${n} × ${num(kg)} kg`).join(' + ');
}
