import { useState } from 'preact/hooks';
import { GEAR, gearAnswer } from '../data/gear';
import { setGear } from '../db/sessions';
import type { Location } from '../types';

/** «Har du stropp?» Når jeg har svart, står bare svaret, og det kan endres. */
export function GearChoice({ id, loc }: { id: string; loc: Location }) {
  const [open, setOpen] = useState(false);
  const q = GEAR[id];
  if (!q) return null;
  const answer = gearAnswer(id, loc.gear);
  if (answer && !open) return <p class="small muted">{q.question} {answer.label}. <button class="text-link" onClick={() => setOpen(true)}>Endre</button></p>;
  return (
    <div class="gear">
      <p>{q.question}</p>
      <div class="chips" role="group" aria-label={q.question}>
        {q.options.map((o) => <button key={o.id} aria-pressed={o === answer} onClick={() => { setOpen(false); void setGear(loc.id, q.gear, o.id); }}>{o.label}</button>)}
      </div>
    </div>
  );
}
