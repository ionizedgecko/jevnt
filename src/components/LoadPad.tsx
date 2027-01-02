import type { ComponentChildren } from 'preact';
import { kgUnit } from '../logic/names';
import { bandName, BANDS, bandLevel, isBand, isBare, type Scale } from '../logic/weights';
import type { Exercise } from '../types';
import { Keypad } from './Keypad';
import { Sheet } from './Sheet';
import { cap } from './cardio';

interface Props {
  exercise: Exercise; scale: Scale; value: number | null; onSave: (n: number) => void; onClose: () => void;
  onStep?: (step: number) => void; plates?: (kg: number | null, pick: (kg: number) => void) => ComponentChildren;
}

/** Velg vekt på talltastaturet, eller strikk fra en liste. */
export function LoadPad({ exercise, scale, value, onSave, onClose, onStep, plates }: Props) {
  if (exercise.equipment !== 'strikk') return <Keypad title={`Vekt, ${kgUnit(exercise)}`} unit="kg" decimals value={value} scale={scale} onSave={onSave} onClose={onClose} onBare={isBare(scale) ? () => onSave(0) : undefined} onStep={onStep} plates={plates} />;
  const mine = isBand(scale) && 'loads' in scale ? scale.loads.map((l) => bandName(l.kg)) : BANDS;
  return (
    <Sheet title="Velg strikk" onClose={onClose}>
      <div class="chips" role="group" aria-label="Strikk">{BANDS.filter((b) => mine.includes(b) || (value !== null && bandName(value) === b)).map((b) => <button key={b} aria-pressed={value !== null && bandName(value) === b} onClick={() => onSave(bandLevel(b))}>{cap(b)}</button>)}</div>
      <p class="small muted">Strikkene du har, legger du inn under Mer og «Utstyr hjemme».</p>
    </Sheet>
  );
}
