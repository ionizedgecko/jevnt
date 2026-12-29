import { useState } from 'preact/hooks';
import { go, useLive } from '../../components/hooks';
import { Sheet } from '../../components/Sheet';
import { goalText } from '../../components/text';
import { setLocation, todayView } from '../../db/queries';
import { startSession } from '../../db/sessions';

export function Idag() {
  const v = useLive(todayView, []);
  const [choosing, setChoosing] = useState(false);
  if (!v) return null;
  const { loc, next, settings } = v;
  const start = async (workoutId: string | null) => { await startSession(loc.id, workoutId); go('okt'); };
  const temporary = loc.id !== settings.locationId;

  return (
    <main class="has-action">
      <h1>I dag</h1>
      <div class="segments" role="group" aria-label="Treningssted">
        {v.locations.map((l) => (
          <button key={l.id} aria-pressed={l.id === loc.id} onClick={() => l.id !== loc.id && setLocation(l.id, false)}>{l.name}</button>
        ))}
      </div>
      <label class="check small">
        <input type="checkbox" checked={temporary} onChange={(e) => {
          const other = v.locations.find((l) => l.id !== loc.id)!.id;
          if (e.currentTarget.checked) void setLocation(other, false).then(() => setLocation(loc.id, true));
          else void setLocation(loc.id, false);
        }} />
        {loc.name} gjelder bare i dag
      </label>

      {v.active && (
        <section class="card accent">
          <h2>Uferdig økt</h2>
          <p>{v.active.name}. Alt du har fullført, er lagret.</p>
          <button class="primary wide" onClick={() => go('okt')}>Fortsett økt</button>
        </section>
      )}

      <section class="card">
        <div class="row between">
          <h2>{next.workout.name}: {next.workout.short.toLowerCase()}</h2>
          {v.phase === 'rolig' && <span class="tag">Rolig start</span>}
        </div>
        <p class="muted">Omtrent {next.minutes.total} min, styrkedelen {next.minutes.strength} min{v.bonus ? ' · bonusøkt' : ''}</p>
        <ul class="list">
          {next.rows.map((r) => (
            <li key={r.template.id} class="row between"><span>{r.exercise.name}</span><span class="muted nowrap">{goalText(r.goal, r.exercise.type)}</span></li>
          ))}
        </ul>
        {v.phase === 'rolig' && <p class="small muted">De fire første øktene er rolige: to sett, med omtrent 4 reps igjen.</p>}
      </section>

      <section class="card">
        <div class="row between">
          <h2>Denne uka</h2>
          <strong>{Math.min(v.week, settings.weeklyGoal)} av {settings.weeklyGoal} økter{v.week > settings.weeklyGoal ? ` + ${v.week - settings.weeklyGoal} bonus` : ''}</strong>
        </div>
        <p class="small muted">Neste økt er nummer {v.period.position} av {v.period.length} i perioden.</p>
      </section>

      {loc.id === 'hjemme' && !loc.barbell && (
        <section class="card">
          <p>Utstyret hjemme er ikke lagt inn. Les inn startfilen, så foreslår appen bare vekter du kan bygge.</p>
          <button class="wide" onClick={() => go('mer')}>Gå til Mer</button>
        </section>
      )}
      {v.backupDue && (
        <section class="card">
          <p>Det er gått ti økter eller mer siden forrige sikkerhetskopi.</p>
          <button class="wide" onClick={() => go('mer')}>Ta sikkerhetskopi</button>
        </section>
      )}

      {!v.active && (
        <div class="action">
          <button onClick={() => setChoosing(true)}>Bytt økt</button>
          <button class="primary grow" onClick={() => start(next.workout.id)}>Start økt</button>
        </div>
      )}
      {choosing && (
        <Sheet title="Velg økt" onClose={() => setChoosing(false)}>
          <div class="stack">
            {v.workouts.map((w) => <button key={w.id} class="wide" onClick={() => start(w.id)}>{w.name}: {w.short.toLowerCase()}</button>)}
            <button class="wide" onClick={() => start(null)}>Tom økt</button>
          </div>
        </Sheet>
      )}
    </main>
  );
}
