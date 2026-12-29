import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { dayText, setText } from '../../components/text';
import { db } from '../../db/db';
import { patchSession, sessionExercises } from '../../db/sessions';
import { feelOf } from '../../logic/feel';
import { liftedKg, minutesBetween } from '../../logic/summary';
import type { Exercise } from '../../types';

async function load(id: string) {
  const s = await db.sessions.get(id);
  if (!s) return null;
  const [exs, sets, steps, loc] = await Promise.all([
    sessionExercises(id), db.sets.where('sessionId').equals(id).sortBy('order'), db.routineSteps.where('sessionId').equals(id).toArray(), db.locations.get(s.locationId),
  ]);
  const exercises = (await db.exercises.bulkGet(exs.map((e) => e.exerciseId))) as Exercise[];
  const workouts = loc ? await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order') : [];
  return { s, exs, exercises, sets, steps, loc, next: workouts[loc?.nextIndex ?? 0] };
}

/** Vises rett etter økten, og når en økt åpnes fra historikken. */
export function Oppsummering({ id, fromHistory }: { id: string; fromHistory: boolean }) {
  const v = useLive(() => load(id), [id]);
  if (v === undefined) return null;
  if (v === null) return <main><h1>Fant ikke økten</h1><button onClick={() => go('fremgang')}>Til Fremgang</button></main>;
  const { s, exs, exercises, sets, steps } = v;
  const total = sets.reduce((sum, x) => sum + liftedKg(x, exercises[exs.findIndex((e) => e.id === x.sessionExerciseId)]!), 0);
  const work = sets.filter((x) => x.type !== 'oppvarming').length;
  return (
    <>
      <main>
        {fromHistory && <button class="plain back" onClick={() => history.back()}><Icon name="venstre" />Tilbake</button>}
        <div>
          <h1>{fromHistory ? s.name : 'Økten er lagret'}</h1>
          <p class="soft body">{fromHistory ? '' : `${s.name}, `}{dayText(s.startedAt)}, {v.loc?.name}{s.bonus ? ', bonusøkt' : ''}{s.phase === 'rolig' ? ', rolig start' : ''}</p>
        </div>
        <section class="stats">
          <div><b>{s.endedAt ? minutesBetween(s.startedAt, s.endedAt) : '–'}</b><span class="muted small">minutter</span></div>
          <div><b>{work}</b><span class="muted small">arbeidssett</span></div>
          <div><b class="nowrap">{Math.round(total).toLocaleString('nb-NO')}</b><span class="muted small">kg løftet</span></div>
        </section>
        <ul class="list end">
          {exs.map((e, i) => {
            const mine = sets.filter((x) => x.sessionExerciseId === e.id);
            return (
              <li key={e.id}>
                <span>{exercises[i]!.name}</span>
                <div class="muted small">{mine.length ? mine.map((x) => `${x.type === 'oppvarming' ? 'oppv. ' : x.type === 'dropp' ? 'dropp ' : ''}${setText(x)}${feelOf(x) ? ` (${feelOf(x)})` : ''}`).join(', ') : 'Ikke gjort'}</div>
                {e.pain && <div class="warn small">Gjorde vondt{e.pain.joint ? `: ${e.pain.joint}` : ''}</div>}
                {e.note && <div class="soft small">Notat: {e.note}</div>}
              </li>
            );
          })}
        </ul>
        {steps.length > 0 && <p class="small muted">{steps.map((x) => `${x.name}: ${x.status}`).join(', ')}</p>}
        <section class="stack">
          <h2>Hvordan var økten?</h2>
          <div class="row" role="group" aria-label="Vurdering fra 1, dårlig, til 5, veldig bra">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} class="grow" aria-pressed={s.rating === n} onClick={() => patchSession(id, { rating: s.rating === n ? null : n })}>{n}</button>)}
          </div>
          <p class="small muted">1 er dårlig, 5 er veldig bra. Valgfritt.</p>
          <label class="note">Notat<textarea rows={2} defaultValue={s.note} onInput={(e) => patchSession(id, { note: e.currentTarget.value })} /></label>
        </section>
      </main>
      {!fromHistory && (
        <div class="foot">
          {v.next && <p class="small soft">Neste gang: {v.next.name}, {v.next.short.toLowerCase()}. Vektene fra i dag er fylt ut når du gjør øvelsene igjen.</p>}
          <button class="primary" onClick={() => go('idag', true)}>Ferdig</button>
        </div>
      )}
    </>
  );
}
