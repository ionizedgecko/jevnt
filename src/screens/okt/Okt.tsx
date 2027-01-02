import { useEffect, useRef, useState } from 'preact/hooks';
import { Name } from '../../components/Name';
import { useEndSession } from '../../components/EndSession';
import { ExercisePicker } from '../../components/ExercisePicker';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { RestBar } from '../../components/RestBar';
import { Sheet } from '../../components/Sheet';
import { progressText } from '../../components/cardio';
import { goalText } from '../../components/text';
import { db } from '../../db/db';
import {
  activeSession, addExercise, addFromProgram, restOfWorkout, doExerciseNow, moveExercise, patchSession, removeExercise, sessionExercises, sessionProgress, takeExerciseLater,
} from '../../db/sessions';
import { leaveCardio } from '../../db/cardio';
import { changesAt, endPart, routinesIn, stretchView } from '../../db/routine';
import { exerciseDone, takeLater } from '../../logic/order';
import { goalFor, isStrength } from '../../logic/plan';
import type { Exercise, RoutinePart } from '../../types';
import { AddCardio } from './AddCardio';
import { CardioView } from './CardioView';
import { DoneSheet } from './DoneSheet';
import { ExerciseView, markOf } from './ExerciseView';
import { Header } from './Header';
import { RestView } from './RestView';
import { RoutineView, showPart } from './RoutineView';
import { useRest } from './useRest';

/** Settet jeg hviler etter akkurat nå. Byttes ut med id-en når økten er lest inn. */
const HERE = '*';
type Part = RoutinePart | 'styrke';
const PART_NAME: Record<Part, string> = { oppvarming: 'Oppvarming', styrke: 'Styrke', kondisjon: 'Spinning', toying: 'Tøying' };
/** Så lenge etter pausen vises hvileskjermen fortsatt når appen åpnes igjen. */
const REST_STALE_MS = 10 * 60_000;

async function load() {
  const session = await activeSession();
  if (!session) return { session: null };
  const [exs, sets, steps, loc, settings, workout] = await Promise.all([
    sessionExercises(session.id), db.sets.where('sessionId').equals(session.id).sortBy('completedAt'),
    db.routineSteps.where('sessionId').equals(session.id).sortBy('createdAt'), db.locations.get(session.locationId), db.settings.get('app'),
    session.workoutId ? db.workoutTemplates.get(session.workoutId) : undefined,
  ]);
  const exercises = (await db.exercises.bulkGet(exs.map((e) => e.exerciseId))) as Exercise[];
  const atPlace = await db.workoutTemplates.where('programId').equals(loc!.programId).toArray();
  const more = session.size ? await restOfWorkout(session) : [], moreEx = (await db.exercises.bulkGet(more.map((t) => t.exerciseId))) as Exercise[];
  return {
    more: more.map((template, i) => ({ template, exercise: moreEx[i]! })),
    session, exs, exercises, sets, steps, progress: await sessionProgress(session), loc: loc!, settings: settings!, atPlace,
    routines: session.kind === 'kondisjon' ? [] : !isStrength(session) ? stretchView(session, settings!.switchSec) : routinesIn(session, workout, atPlace.sort((a, b) => a.order - b.order), loc!, settings!.switchSec),
  };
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

/** `back` betyr at jeg kom fra «Hvile» på en annen side, og skal rett til øvelsen. */
export function Okt({ back }: { back?: boolean }) {
  const v = useLive(load, []);
  const [panel, setPanel] = useState<'liste' | 'legg-til' | 'kondisjon' | 'ferdig' | null>(null);
  /** Settet jeg har gått tilbake til øvelsen fra. Hvilen går videre i en smal linje. */
  const [leftRestOf, setLeftRestOf] = useState<string | null>(back ? HERE : null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  useWakeLock();
  const left = useRest(v?.session?.restEndsAt ?? null, v?.settings);
  const end = useEndSession(v?.progress);
  const missing = v !== undefined && v.session === null;
  const lastId = v?.session ? v.sets.at(-1)?.id ?? null : undefined;
  useEffect(() => { if (leftRestOf === HERE && lastId !== undefined) setLeftRestOf(lastId); }, [leftRestOf, lastId]);
  useEffect(() => { if (missing) go('idag', true); }, [missing]);
  if (!v || !v.session) return <main />;

  const { session, exs, exercises, sets, steps, loc, routines, settings, atPlace } = v;
  const before = routines.filter((r) => r.part === 'oppvarming');
  const after = routines.filter((r) => r.part !== 'oppvarming');
  const strength = isStrength(session), only = session.kind === 'kondisjon';
  /** Hjemme er spinning en fast del. Ellers kan jeg legge til kondisjon etter styrken. */
  const spinning = routines.some((r) => r.part === 'kondisjon');
  const added = strength && !spinning ? session.cardio : null;
  const canAdd = strength && !spinning && !session.cardio && !session.short;
  const PART: Record<Part, string> = spinning ? PART_NAME : { ...PART_NAME, kondisjon: 'Kondisjon' };
  const parts: Part[] = only ? ['kondisjon'] : strength ? [...before.map((r) => r.part), 'styrke', ...(added ? ['kondisjon' as const] : []), ...after.map((r) => r.part)] : ['toying'];
  const status = (p: Part) => steps.find((s) => s.part === p && !s.key)?.status;
  const part: Part = session.part && parts.includes(session.part) ? session.part : !strength ? parts[0]! : (before.length && !status('oppvarming') && !sets.length ? 'oppvarming' : 'styrke');
  const index = Math.min(session.currentIndex, Math.max(0, exs.length - 1));
  const ex = exs[index];
  const doneIn = (id: string) => sets.filter((s) => s.sessionExerciseId === id).length;
  const isDone = (i: number) => exerciseDone(exs[i]!, doneIn(exs[i]!.id));
  const nextPart = (p: Part) => parts[parts.indexOf(p) + 1];
  const move = (to: number) => { if (to >= 0 && to < exs.length) void patchSession(session.id, { currentIndex: to }); };
  const show = async (p: Part) => { if (added && part === 'kondisjon' && p !== part) await leaveCardio(session.id); await showPart(session, p); };
  const askFinish = end.finish;
  const routine = routines.find((r) => r.part === part);
  const following = nextPart(part);
  /** I Middels er spinningen frivillig, så tøyingen kommer rett etter styrken. I Liten er også tøyingen frivillig. */
  const liten = session.size === 'liten', optional = session.size === 'middels' && spinning;
  const afterStrength = liten ? undefined : optional ? 'toying' as const : nextPart('styrke');
  const named = exs.flatMap((e, i) => (sets.some((s) => s.sessionExerciseId === e.id && s.type === 'arbeid') ? [exercises[i]!.name] : []));

  const endRoutine = async (s: 'fullført' | 'hoppet over') => {
    await endPart(session, routine!, s);
    if (following) await patchSession(session.id, { part: following }); else askFinish();
  };

  /** Det som kommer etter øvelse nummer `i`. */
  const nextAfter = (i: number) => {
    const n = exs[i + 1];
    if (n) {
      const e = exercises[i + 1]!;
      return { label: e.name, line: `Neste øvelse: ${e.name}`, detail: goalText({ ...goalFor(n.targets, session.phase), sets: n.plannedSets || 1 }, e.type), action: 'Neste øvelse', onClick: () => move(i + 1) };
    }
    if (liten) return { label: 'Ferdig', line: 'Siste øvelse', detail: '', action: 'Ferdig', onClick: () => (named.length ? setPanel('ferdig') : askFinish()) };
    const extra = optional && !status('kondisjon') ? { action: 'Legg til spinning', onClick: () => show('kondisjon') } : canAdd ? { action: 'Legg til kondisjon', onClick: () => setPanel('kondisjon') } : undefined;
    if (afterStrength) return { label: PART[afterStrength], line: `Etterpå: ${PART[afterStrength]}`, detail: '', action: `Start ${PART[afterStrength].toLowerCase()}`, onClick: () => show(afterStrength), extra,
      skip: { action: 'Avslutt økten nå', onClick: askFinish } };
    return { label: 'Ferdig', line: 'Siste øvelse', detail: '', action: 'Avslutt økten', onClick: askFinish, extra };
  };

  const latest = sets.at(-1);
  const restIndex = latest ? exs.findIndex((e) => e.id === latest.sessionExerciseId) : -1;
  const resting = left !== null && session.restEndsAt !== null && Date.now() - session.restEndsAt < REST_STALE_MS && latest !== undefined && restIndex >= 0;
  const header = (title: string, i: number, onBack?: () => void) => (
    <Header title={title} count={exs.length} index={i} done={exs.map((_, n) => isDone(n))} onBack={onBack} onList={() => setPanel('liste')} />
  );
  // Trykk går til øvelsen jeg hviler fra. Er jeg der alt, vises hele hvileskjermen.
  const mini = resting && left > 0 ? (
    <RestBar left={left} onStop={() => patchSession(session.id, { restEndsAt: null })}
      onOpen={async () => { const there = part === 'styrke' && index === restIndex; setLeftRestOf(there ? null : latest.id); if (!there) { move(restIndex); await show('styrke'); } }} />
  ) : null;

  let view;
  if (session.cardio && part === 'kondisjon' && !routine) {
    const onward = following ? { label: PART[following], action: `Start ${PART[following].toLowerCase()}`, onClick: () => show(following) } : { label: 'Ferdig', action: 'Avslutt og lagre', onClick: askFinish };
    view = (
      <CardioView mini={mini} session={session} cardio={session.cardio} settings={settings} next={onward} quit={following ? { action: `Gå til ${PART[following].toLowerCase()}`, onClick: onward.onClick } : onward}
        header={<Header title={only ? loc.name : 'Kondisjon'} count={1} index={0} done={[false]} onList={() => setPanel('liste')} />} />
    );
  } else if (routine) {
    view = (
      <RoutineView key={part} loc={loc!} fixed={session.short || (liten && !(part === 'oppvarming' && session.fullWarm))} session={session} view={routine} done={steps.filter((s) => s.part === part && s.key)} ended={status(part) === 'fullført'} settings={settings} mini={mini} changes={session.short || (liten && !(part === 'oppvarming' && session.fullWarm)) ? null : changesAt(atPlace, routine.part)}
        header={(title, count, i, done) => <Header title={title} count={count} index={i} done={done} onList={() => setPanel('liste')} />}
        next={following ? { action: `${following === 'styrke' ? 'Til' : 'Start'} ${PART[following].toLowerCase()}`, onClick: () => show(following) } : { action: 'Avslutt og lagre', onClick: askFinish }}
        onSkipAll={() => endRoutine('hoppet over')} />
    );
  } else if (resting && leftRestOf !== latest.id && leftRestOf !== HERE) {
    const exerciseDone = isDone(restIndex);
    const next = exerciseDone ? nextAfter(restIndex)
      : { label: `Sett ${doneIn(latest.sessionExerciseId) + 1} av ${exs[restIndex]!.plannedSets}`, detail: '', action: 'Start neste sett', onClick: () => move(restIndex) };
    view = (
      <RestView key={latest.id} session={session} loc={loc} set={latest} work={sets.filter((s) => s.sessionExerciseId === latest.sessionExerciseId && s.type === 'arbeid')} ex={exs[restIndex]!} exercise={exercises[restIndex]!} exerciseDone={exerciseDone} left={left}
        header={header(`${exercises[restIndex]!.name}${exerciseDone ? ' ferdig' : ''}`, restIndex, () => { setLeftRestOf(latest.id); move(restIndex); })} next={next} later={exerciseDone ? null : <p class="next-line soft">{nextAfter(restIndex).line}</p>}
        onProceed={async () => { await patchSession(session.id, { restEndsAt: null }); next.onClick(); }} />
    );
  } else if (ex && exercises[index]) {
    const next = nextAfter(index), canWait = takeLater(exs.map((e, i) => ({ id: e.id, done: isDone(i) })), ex.id) !== null;
    view = (
      <ExerciseView settings={settings} key={ex.id + ex.exerciseId} session={session} ex={ex} exercise={exercises[index]} loc={loc} sets={sets.filter((s) => s.sessionExerciseId === ex.id)}
        header={header(`Øvelse ${index + 1} av ${exs.length}`, index)} mini={mini} next={next} onLater={canWait ? () => { if (latest) setLeftRestOf(latest.id); void takeExerciseLater(session.id, ex.id); } : undefined}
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
        <main>{header(session.name, 0)}<h1>{session.short ? 'Velg tre øvelser' : 'Tom økt'}</h1><p class="soft body">{session.short ? 'To arbeidssett av hver passer til 20 minutter.' : 'Legg til en øvelse for å starte.'}</p></main>
        <div class="foot last"><button class="primary" onClick={() => setPanel('legg-til')}>Legg til øvelse</button></div>
      </>
    );
  }

  const partRow = (p: Part) => (
    <li key={p}><button class="item" aria-current={p === part} onClick={() => { show(p); setPanel(null); }}><span><Name>{PART[p]}</Name></span><span class="muted small">{p === 'kondisjon' && added ? progressText(added, Date.now()) : status(p) ?? ''}</span></button></li>
  );
  return (
    <>
      {view}
      {panel === 'liste' && (
        <Sheet title={`${session.name}, ${loc.name}${session.bonus ? ' (bonus)' : ''}`} onClose={() => setPanel(null)}>
          {!only && <ul class="list">
            {strength && before.map((r) => partRow(r.part))}
            {exs.map((e, i) => (
              <li key={e.id} class="order-row">
                <button class="item" aria-current={part === 'styrke' && i === index} onClick={() => { if (latest) setLeftRestOf(latest.id); show('styrke'); move(i); setPanel(null); }}>
                  <span><Name>{exercises[i]?.name ?? ''}</Name><small>{e.skipped != null && !e.plannedSets ? 'Hoppet over' : `${doneIn(e.id)} av ${Math.max(e.plannedSets, doneIn(e.id))} sett${e.skipped != null && isDone(i) ? ', resten hoppet over' : ''}`}{e.pain || markOf(e) ? ', gjør vondt' : ''}</small></span>
                </button>
                {!isDone(i) && !(part === 'styrke' && i === index) && <button aria-label={`Gjør ${exercises[i]?.name} nå`} onClick={async () => { if (latest) setLeftRestOf(latest.id); await doExerciseNow(session.id, e.id); await show('styrke'); setPanel(null); }}>Gjør nå</button>}
                <span class="order-buttons">
                <button class="icon" aria-label={`Flytt ${exercises[i]?.name} opp`} disabled={i === 0} onClick={() => moveExercise(session.id, e.id, -1)}>↑</button>
                <button class="icon" aria-label={`Flytt ${exercises[i]?.name} ned`} disabled={i === exs.length - 1} onClick={() => moveExercise(session.id, e.id, 1)}>↓</button>
                <button class="icon" aria-label={`Fjern ${exercises[i]?.name} fra økten`} disabled={doneIn(e.id) > 0} onClick={() => removeExercise(e)}><Icon name="lukk" small /></button>
                </span>
              </li>
            ))}
            {added && partRow('kondisjon')}
            {after.map((r) => partRow(r.part))}
          </ul>}
          {strength && <button class="wide" onClick={() => setPanel('legg-til')}>Legg til øvelse</button>}
          {canAdd && <button class="wide" onClick={() => setPanel('kondisjon')}>Legg til kondisjon</button>}
          <div class="stick stack">
            <button class="wide" onClick={() => { setPanel(null); end.finish(); }}>Avslutt og lagre</button>
            <button class="plain warn wide apart" onClick={() => { setPanel(null); end.discard(); }}>Forkast {strength || only ? 'økten' : 'tøyingen'}</button>
          </div>
        </Sheet>
      )}
      {panel === 'legg-til' && (
        <ExercisePicker title="Legg til øvelse" place={loc.id} onClose={() => setPanel(null)}
          onPick={async (id) => { setPanel(null); show('styrke'); if (latest) setLeftRestOf(latest.id); await patchSession(session.id, { currentIndex: await addExercise(session, id) }); }} />
      )}
      {panel === 'ferdig' && <DoneSheet names={named} more={v.more} phase={session.phase} stretch={status('toying') ? null : after.find((r) => r.part === 'toying')?.minutes ?? null} onFinish={end.finish} onClose={() => setPanel(null)}
        onAdd={async (t) => { setPanel(null); if (latest) setLeftRestOf(latest.id); await addFromProgram(session, t); }} onStretch={() => { setPanel(null); void show('toying'); }} />}
      {panel === 'kondisjon' && <AddCardio session={session} onClose={() => setPanel(null)} />}
      {end.sheet}
    </>
  );
}
