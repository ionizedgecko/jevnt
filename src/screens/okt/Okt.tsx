import { useEffect, useRef, useState } from 'preact/hooks';
import { ExercisePicker } from '../../components/ExercisePicker';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { goalText } from '../../components/text';
import { db } from '../../db/db';
import {
  activeSession, addExercise, discardEmptySession, finishSession, markRoutine, moveExercise, patchSession, removeExercise, sessionExercises,
} from '../../db/sessions';
import { clock } from '../../logic/format';
import { goalFor } from '../../logic/plan';
import type { Exercise, RoutinePart } from '../../types';
import { ExerciseView } from './ExerciseView';
import { Header } from './Header';
import { RestView } from './RestView';
import { useRest } from './useRest';

type Part = RoutinePart | 'styrke';
const PART_NAME: Record<Part, string> = { oppvarming: 'Oppvarming', styrke: 'Styrke', kondisjon: 'Spinning', toying: 'Tøying' };
/** Så lenge etter pausen vises hvileskjermen fortsatt når appen åpnes igjen. */
const REST_STALE_MS = 10 * 60_000;

async function load() {
  const session = await activeSession();
  if (!session) return { session: null };
  const [exs, sets, steps, loc, settings, workout] = await Promise.all([
    sessionExercises(session.id), db.sets.where('sessionId').equals(session.id).sortBy('completedAt'),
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
  /** Settet jeg har gått tilbake til øvelsen fra. Hvilen går videre i en smal linje. */
  const [leftRestOf, setLeftRestOf] = useState<string | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  useWakeLock();
  const left = useRest(v?.session?.restEndsAt ?? null, v?.settings);
  const missing = v !== undefined && v.session === null;
  useEffect(() => { if (missing) go('idag', true); }, [missing]);
  if (!v || !v.session) return <main />;

  const { session, exs, exercises, sets, steps, loc, routines } = v;
  const before = routines.filter((r) => r.part === 'oppvarming');
  const after = routines.filter((r) => r.part !== 'oppvarming');
  const parts: Part[] = [...before.map((r) => r.part), 'styrke', ...after.map((r) => r.part)];
  const status = (p: Part) => steps.find((s) => s.part === p)?.status;
  const part: Part = chosen ?? (before.length && !status('oppvarming') && !sets.length ? 'oppvarming' : 'styrke');
  const index = Math.min(session.currentIndex, Math.max(0, exs.length - 1));
  const ex = exs[index];
  const doneIn = (id: string) => sets.filter((s) => s.sessionExerciseId === id).length;
  const isDone = (i: number) => doneIn(exs[i]!.id) >= Math.max(1, exs[i]!.plannedSets);
  const missingSets = exs.reduce((n, e) => n + Math.max(0, e.plannedSets - doneIn(e.id)), 0);
  const nextPart = (p: Part) => parts[parts.indexOf(p) + 1];
  const move = (to: number) => { if (to >= 0 && to < exs.length) void patchSession(session.id, { currentIndex: to }); };
  const show = (p: Part) => setChosen(p);
  const finish = async () => { await finishSession(session.id); go(`oppsummering/${session.id}`, true); };
  const askFinish = () => (missingSets > 0 || sets.length === 0 ? setPanel('avslutt') : void finish());
  const routine = routines.find((r) => r.part === part);
  const following = nextPart(part);
  const afterStrength = nextPart('styrke');

  const endRoutine = async (s: 'fullført' | 'hoppet over') => {
    await markRoutine(session.id, routine!.part, routine!.title, s);
    if (following) show(following); else askFinish();
  };

  /** Det som kommer etter øvelse nummer `i`. */
  const nextAfter = (i: number) => {
    const n = exs[i + 1];
    if (n) {
      const e = exercises[i + 1]!;
      return { label: e.name, detail: goalText({ ...goalFor(n.targets, session.phase), sets: n.plannedSets || 1 }, e.type), action: 'Neste øvelse', onClick: () => move(i + 1) };
    }
    if (afterStrength) return { label: PART_NAME[afterStrength], detail: '', action: `Start ${PART_NAME[afterStrength].toLowerCase()}`, onClick: () => show(afterStrength) };
    return { label: 'Ferdig', detail: '', action: 'Avslutt økten', onClick: askFinish };
  };

  const latest = sets.at(-1);
  const restIndex = latest ? exs.findIndex((e) => e.id === latest.sessionExerciseId) : -1;
  const resting = left !== null && session.restEndsAt !== null && Date.now() - session.restEndsAt < REST_STALE_MS && latest !== undefined && restIndex >= 0;
  const header = (title: string, i: number, onBack?: () => void) => (
    <Header title={title} count={exs.length} index={i} done={exs.map((_, n) => isDone(n))} onBack={onBack} onList={() => setPanel('liste')} />
  );
  const mini = resting ? (
    <button class="mini" onClick={() => { setLeftRestOf(null); show('styrke'); }}>
      <span class="soft">{left === 0 ? 'Pausen er over' : 'Hvile'}</span><span>{left === 0 ? 'Vis' : clock(left)}</span>
    </button>
  ) : null;

  let view;
  if (routine) {
    view = (
      <>
        <main>
          {header(session.name, -1)}
          <div><h1>{routine.title}</h1><p class="soft body">Omtrent {routine.minutes} min</p></div>
          <ol class="routine">{routine.items.map((i) => <li key={i}>{i}</li>)}</ol>
          {routine.part === 'toying' && <p class="small muted">Det skal stramme, men ikke gjøre vondt. Ikke tøy et ledd som er hovent, varmt eller tydelig verre enn vanlig.</p>}
          {status(part) && <p class="small muted">Markert som {status(part)}.</p>}
        </main>
        <div class="foot last">
          {mini}
          <div class="actions"><button class="plain" onClick={() => endRoutine('hoppet over')}>Hopp over {routine.title.toLowerCase()}</button></div>
          <button class="primary" onClick={() => endRoutine('fullført')}>{following ? `Ferdig, til ${PART_NAME[following].toLowerCase()}` : 'Ferdig, avslutt økten'}</button>
        </div>
      </>
    );
  } else if (resting && leftRestOf !== latest.id) {
    const exerciseDone = isDone(restIndex);
    const next = exerciseDone ? nextAfter(restIndex)
      : { label: `Sett ${doneIn(latest.sessionExerciseId) + 1} av ${exs[restIndex]!.plannedSets}`, detail: '', action: 'Start neste sett', onClick: () => move(restIndex) };
    view = (
      <RestView key={latest.id} session={session} set={latest} ex={exs[restIndex]!} exercise={exercises[restIndex]!} exerciseDone={exerciseDone} left={left}
        header={header(`${exercises[restIndex]!.name}${exerciseDone ? ' ferdig' : ''}`, restIndex, () => { setLeftRestOf(latest.id); move(restIndex); })} next={next}
        onProceed={async () => { await patchSession(session.id, { restEndsAt: null }); next.onClick(); }} />
    );
  } else if (ex && exercises[index]) {
    const next = nextAfter(index);
    view = (
      <ExerciseView key={ex.id + ex.exerciseId} session={session} ex={ex} exercise={exercises[index]} loc={loc} sets={sets.filter((s) => s.sessionExerciseId === ex.id)}
        header={header(`Øvelse ${index + 1} av ${exs.length}`, index)} mini={mini} next={next}
        swipe={{
          onTouchStart: (e) => { const t = e.touches[0]!; touch.current = { x: t.clientX, y: t.clientY }; },
          onTouchEnd: (e) => {
            const t = e.changedTouches[0]!, from = touch.current;
            touch.current = null;
            if (!from || document.querySelector('dialog[open]')) return;
            const dx = t.clientX - from.x;
            if (Math.abs(dx) > 80 && Math.abs(dx) > 2 * Math.abs(t.clientY - from.y)) move(index + (dx < 0 ? 1 : -1));
          },
        }} />
    );
  } else {
    view = (
      <>
        <main>{header(session.name, 0)}<h1>Tom økt</h1><p class="soft body">Legg til en øvelse for å starte.</p></main>
        <div class="foot last"><button class="primary" onClick={() => setPanel('legg-til')}>Legg til øvelse</button></div>
      </>
    );
  }

  const partRow = (p: Part) => (
    <li key={p}><button class="item" aria-current={p === part} onClick={() => { show(p); setPanel(null); }}><span>{PART_NAME[p]}</span><span class="muted small">{status(p) ?? ''}</span></button></li>
  );
  return (
    <>
      {view}
      {panel === 'liste' && (
        <Sheet title={`${session.name}, ${loc.name}${session.bonus ? ' (bonus)' : ''}`} onClose={() => setPanel(null)}>
          <ul class="list">
            {before.map((r) => partRow(r.part))}
            {exs.map((e, i) => (
              <li key={e.id} class="row" style="gap:0">
                <button class="item" aria-current={part === 'styrke' && i === index} onClick={() => { if (latest) setLeftRestOf(latest.id); show('styrke'); move(i); setPanel(null); }}>
                  <span>{exercises[i]?.name}<small>{doneIn(e.id)} av {Math.max(e.plannedSets, doneIn(e.id))} sett{e.pain ? ', gjør vondt' : ''}</small></span>
                </button>
                <button class="icon" aria-label={`Flytt ${exercises[i]?.name} opp`} disabled={i === 0} onClick={() => moveExercise(session.id, i, i - 1)}>↑</button>
                <button class="icon" aria-label={`Flytt ${exercises[i]?.name} ned`} disabled={i === exs.length - 1} onClick={() => moveExercise(session.id, i, i + 1)}>↓</button>
                <button class="icon" aria-label={`Fjern ${exercises[i]?.name} fra økten`} disabled={doneIn(e.id) > 0} onClick={() => removeExercise(e)}><Icon name="lukk" small /></button>
              </li>
            ))}
            {after.map((r) => partRow(r.part))}
          </ul>
          <button class="wide" onClick={() => setPanel('legg-til')}>Legg til øvelse</button>
          <button class="plain wide" onClick={() => { setPanel(null); askFinish(); }}>Avslutt økten</button>
        </Sheet>
      )}
      {panel === 'legg-til' && (
        <ExercisePicker title="Legg til øvelse" onClose={() => setPanel(null)}
          onPick={async (id) => { setPanel(null); show('styrke'); if (latest) setLeftRestOf(latest.id); await patchSession(session.id, { currentIndex: await addExercise(session, id) }); }} />
      )}
      {panel === 'avslutt' && (
        <Sheet title="Avslutte økten?" onClose={() => setPanel(null)}>
          {sets.length === 0 ? (
            <>
              <p class="soft">Ingen sett er fullført, så det er ingenting å lagre. Økten kan forkastes uten at A/B-rekken flyttes.</p>
              <button class="main-button" onClick={async () => { await discardEmptySession(session.id); go('idag', true); }}>Forkast økten</button>
            </>
          ) : (
            <>
              <p class="soft">{missingSets === 1 ? 'Ett planlagt sett er' : `${missingSets} planlagte sett er`} ikke gjort. Det er helt greit å stoppe her. Alt du har gjort, er lagret.</p>
              <button class="primary" onClick={finish}>Avslutt og lagre</button>
            </>
          )}
          <button class="plain wide" onClick={() => setPanel(null)}>Fortsett økten</button>
        </Sheet>
      )}
    </>
  );
}
