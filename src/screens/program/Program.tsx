import { useState } from 'preact/hooks';
import { useLive } from '../../components/hooks';
import { STEPS } from '../../components/Keypad';
import { Sheet } from '../../components/Sheet';
import { goalText } from '../../components/text';
import { db } from '../../db/db';
import { workoutView } from '../../db/queries';
import { setStep } from '../../db/sessions';
import { num } from '../../logic/format';
import { scaleFor } from '../../logic/weights';
import type { Exercise } from '../../types';

export function Program() {
  const [place, setPlace] = useState('senter');
  const [stepFor, setStepFor] = useState<Exercise | null>(null);
  const v = useLive(async () => {
    const [locations, loc] = await Promise.all([db.locations.orderBy('id').reverse().toArray(), db.locations.get(place)]);
    const program = await db.programs.get(loc!.programId);
    const workouts = await db.workoutTemplates.where('programId').equals(loc!.programId).sortBy('order');
    return { locations, loc: loc!, program, workouts: await Promise.all(workouts.map((w) => workoutView(w, 'styrke', place !== 'senter'))) };
  }, [place]);
  if (!v) return null;
  const stepScale = stepFor && scaleFor(v.loc, stepFor);
  return (
    <main>
      <h1>Program</h1>
      <div class="segments" role="group" aria-label="Treningssted">
        {v.locations.map((l) => <button key={l.id} aria-pressed={l.id === place} onClick={() => setPlace(l.id)}>{l.name}</button>)}
      </div>
      <p class="muted">{v.program?.name}. Målene gjelder etter rolig start.</p>
      {v.workouts.map((w) => (
        <section class="card" key={w.workout.id}>
          <h2>{w.workout.name}: {w.workout.short.toLowerCase()}</h2>
          <p class="small muted">Omtrent {w.minutes.total} min med oppvarming og tøying</p>
          <ul class="list">
            {w.rows.map((r) => {
              const scale = scaleFor(v.loc, r.exercise);
              return (
                <li key={r.template.id} class="row between">
                  <span>{r.exercise.name}<br /><small class="muted">{goalText(r.goal, r.exercise.type, r.exercise.perSide)} · hvile {r.template.restSec} sek</small></span>
                  {r.exercise.type === 'kroppsvekt' ? null : 'step' in scale
                    ? <button class="small nowrap" aria-label={`Vektsteg for ${r.exercise.name}: ${num(scale.step)} kg. Endre`} onClick={() => setStepFor(r.exercise)}>± {num(scale.step)} kg</button>
                    : <small class="muted nowrap">fra skivene</small>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {stepFor && stepScale && 'step' in stepScale && (
        <Sheet title={`Vektsteg: ${stepFor.name}`} onClose={() => setStepFor(null)}>
          <p class="muted">Minste økning på dette stedet. Velg det som passer maskinen eller manualene.</p>
          <div class="chips">
            {STEPS.map((s) => <button key={s} aria-pressed={s === stepScale.step} onClick={async () => { await setStep(v.loc.id, stepFor.id, s); setStepFor(null); }}>{num(s)} kg</button>)}
          </div>
        </Sheet>
      )}
    </main>
  );
}
