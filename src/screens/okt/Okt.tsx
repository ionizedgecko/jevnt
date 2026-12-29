import { useEffect, useRef, useState } from 'preact/hooks';
import { ExercisePicker } from '../../components/ExercisePicker';
import { go, useLive } from '../../components/hooks';
import { Sheet } from '../../components/Sheet';
import { db } from '../../db/db';
import {
  activeSession, addExercise, discardEmptySession, finishSession, markRoutine, moveExercise, patchSession, removeExercise, sessionExercises,
} from '../../db/sessions';
import type { Exercise, RoutinePart } from '../../types';
import { ExerciseView } from './ExerciseView';
import { RestBar } from './RestBar';

type Part = RoutinePart | 'styrke';
const PART_NAME: Record<Part, string> = { oppvarming: 'Oppvarming', styrke: 'Styrke', kondisjon: 'Spinning', toying: 'Tøying' };

async function load() {
  const session = await activeSession();
  if (!session) return { session: null };
  const [exs, sets, steps, loc, settings, workout] = await Promise.all([
    sessionExercises(session.id), db.sets.where('sessionId').equals(session.id).toArray(),
    db.routineSteps.where('sessionId').equals(session.id).toArray(), db.locations.get(session.locationId), db.settings.get('app'),
    session.workoutId ? db.workoutTemplates.get(session.workoutId) : undefined,
  ]);
  const exercises = (await db.exercises.bulkGet(exs.map((e) => e.exerciseId))) as Exercise[];
  return { session, exs, exercises, sets, steps, loc: loc!, settings: settings!, routines: workout?.routines ?? [] };
}

function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let gone = false;
    const ask = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const l = await navigator.wakeLock?.request('screen');
        if (gone) void l?.release(); else lock = l;
      } catch { /* Telefonen tillater det ikke akkurat nå, for eksempel ved lite strøm. */ }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => { gone = true; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, []);
}

export function Okt() {
  const v = useLive(load, []);
  const [chosen, setChosen] = useState<Part | null>(null);
  const [panel, setPanel] = useState<'liste' | 'legg-til' | 'avslutt' | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  useWakeLock();
  const missing = v !== undefined && v.session === null;
  useEffect(() => { if (missing) go('idag', true); }, [missing]);
  if (!v || !v.session) return null;

  const { session, exs, exercises, sets, steps, loc, settings, routines } = v;
  const before = routines.filter((r) => r.part === 'oppvarming');
  const after = routines.filter((r) => r.part !== 'oppvarming');
  const parts: Part[] = [...before.map((r) => r.part), 'styrke', ...after.map((r) => r.part)];
  const status = (p: Part) => steps.find((s) => s.part === p)?.status;
  const part: Part = chosen ?? (before.length && !status('oppvarming') && !sets.length ? 'oppvarming' : 'styrke');
  const index = Math.min(session.currentIndex, Math.max(0, exs.length - 1));
  const ex = exs[index];
  const doneIn = (id: string) => sets.filter((s) => s.sessionExerciseId === id).length;
  const missingSets = exs.reduce((n, e) => n + Math.max(0, e.plannedSets - doneIn(e.id)), 0);
  const nextPart = (p: Part) => parts[parts.indexOf(p) + 1];
  const move = (to: number) => { if (to >= 0 && to < exs.length) { scrollTo(0, 0); void patchSession(session.id, { currentIndex: to }); } };
  const show = (p: Part) => { setChosen(p); scrollTo(0, 0); };
  const finish = async () => { await finishSession(session.id); go(`oppsummering/${session.id}`, true); };
  const askFinish = () => (missingSets > 0 || sets.length === 0 ? setPanel('avslutt') : void finish());
  const routine = routines.find((r) => r.part === part);
  const following = nextPart(part);

  const endRoutine = async (s: 'fullført' | 'hoppet over') => {
    await markRoutine(session.id, routine!.part, routine!.title, s);
    if (following) show(following); else askFinish();
  };

  return (
    <main class="okt">
      <div class="row between">
        <button class="plain" onClick={() => go('idag')}>‹ I dag</button>
        <span class="muted small">{session.name} · {loc.name}{session.bonus ? ' · bonus' : ''}</span>
        <button class="plain" onClick={askFinish}>Avslutt</button>
      </div>
      {parts.length > 1 && (
        <div class="segments" role="group" aria-label="Deler av økten">
          {parts.map((p) => <button key={p} class="small" aria-current={p === part ? 'step' : undefined} onClick={() => show(p)}>{status(p) === 'fullført' ? '✓ ' : ''}{PART_NAME[p]}</button>)}
        </div>
      )}

      {routine && (
        <>
          <section class="card">
            <div class="row between"><h1>{routine.title}</h1><span class="muted">ca. {routine.minutes} min</span></div>
            <ol class="routine">{routine.items.map((i) => <li key={i}>{i}</li>)}</ol>
            {routine.part === 'toying' && <p class="small muted">Det skal stramme, men ikke gjøre vondt. Ikke tøy et ledd som er hovent, varmt eller tydelig verre enn vanlig.</p>}
            {status(part) && <p class="small muted">Markert som {status(part)}.</p>}
          </section>
          <div class="bottom">
            <RestBar session={session} settings={settings} />
            <div class="row">
              <button onClick={() => endRoutine('hoppet over')}>Hopp over {routine.title.toLowerCase()}</button>
              <button class="primary grow" onClick={() => endRoutine('fullført')}>{following ? `Ferdig, til ${PART_NAME[following].toLowerCase()}` : 'Ferdig, avslutt økten'}</button>
            </div>
          </div>
        </>
      )}

      {part === 'styrke' && (
        <div class="stack" onTouchStart={(e) => { const t = e.touches[0]!; touch.current = { x: t.clientX, y: t.clientY }; }}
          onTouchEnd={(e) => {
            const t = e.changedTouches[0]!, from = touch.current;
            touch.current = null;
            if (!from || panel || document.querySelector('dialog[open]')) return;
            const dx = t.clientX - from.x;
            if (Math.abs(dx) > 80 && Math.abs(dx) > 2 * Math.abs(t.clientY - from.y)) move(index + (dx < 0 ? 1 : -1));
          }}>
          <div class="row between">
            <button aria-label="Forrige øvelse" disabled={index === 0} onClick={() => move(index - 1)}>‹</button>
            <button class="grow" onClick={() => setPanel('liste')}>{exs.length ? `Øvelse ${index + 1} av ${exs.length}` : 'Ingen øvelser ennå'}</button>
            <button aria-label="Neste øvelse" disabled={index >= exs.length - 1} onClick={() => move(index + 1)}>›</button>
          </div>
          {ex && exercises[index]
            ? <ExerciseView key={ex.id + ex.exerciseId} session={session} ex={ex} exercise={exercises[index]} loc={loc} sets={sets.filter((s) => s.sessionExerciseId === ex.id)} />
            : <section class="card"><p>Legg til en øvelse for å starte.</p><button class="primary wide" onClick={() => setPanel('legg-til')}>Legg til øvelse</button></section>}
          <div class="bottom">
            <RestBar session={session} settings={settings} />
            {index < exs.length - 1
              ? <button class="wide next" onClick={() => move(index + 1)}><span>Neste: {exercises[index + 1]?.name}</span></button>
              : following
                ? <div class="row"><button onClick={askFinish}>Avslutt uten</button><button class="primary grow" onClick={() => show(following)}>Start {PART_NAME[following].toLowerCase()}</button></div>
                : <button class="primary wide" onClick={askFinish}>Avslutt økten</button>}
          </div>
        </div>
      )}

      {panel === 'liste' && (
        <Sheet title="Hele økten" onClose={() => setPanel(null)}>
          <ul class="list">
            {exs.map((e, i) => (
              <li key={e.id} class="row">
                <button class="grow plain left" aria-current={i === index} onClick={() => { move(i); setPanel(null); }}>
                  <span>{exercises[i]?.name}<br /><small class="muted">{doneIn(e.id)} av {Math.max(e.plannedSets, doneIn(e.id))} sett{e.pain ? ' · gjør vondt' : ''}</small></span>
                </button>
                <button class="icon" aria-label={`Flytt ${exercises[i]?.name} opp`} disabled={i === 0} onClick={() => moveExercise(session.id, i, i - 1)}>↑</button>
                <button class="icon" aria-label={`Flytt ${exercises[i]?.name} ned`} disabled={i === exs.length - 1} onClick={() => moveExercise(session.id, i, i + 1)}>↓</button>
                <button class="icon" aria-label={`Fjern ${exercises[i]?.name} fra økten`} disabled={doneIn(e.id) > 0} onClick={() => removeExercise(e)}>✕</button>
              </li>
            ))}
          </ul>
          <button class="wide" onClick={() => setPanel('legg-til')}>Legg til øvelse</button>
        </Sheet>
      )}
      {panel === 'legg-til' && (
        <ExercisePicker title="Legg til øvelse" onClose={() => setPanel(null)}
          onPick={async (id) => { setPanel(null); await patchSession(session.id, { currentIndex: await addExercise(session, id) }); }} />
      )}
      {panel === 'avslutt' && (
        <Sheet title="Avslutte økten?" onClose={() => setPanel(null)}>
          {sets.length === 0 ? (
            <>
              <p>Ingen sett er fullført, så det er ingenting å lagre. Økten kan forkastes uten at A/B-rekken flyttes.</p>
              <button class="wide" onClick={async () => { await discardEmptySession(session.id); go('idag', true); }}>Forkast økten</button>
            </>
          ) : (
            <>
              <p>{missingSets === 1 ? 'Ett planlagt sett er' : `${missingSets} planlagte sett er`} ikke gjort. Det er helt greit å stoppe her. Alt du har gjort, er lagret.</p>
              <button class="primary wide" onClick={finish}>Avslutt og lagre</button>
            </>
          )}
          <button class="wide plain" onClick={() => setPanel(null)}>Fortsett økten</button>
        </Sheet>
      )}
    </main>
  );
}
