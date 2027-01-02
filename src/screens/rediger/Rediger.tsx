import { useState } from 'preact/hooks';
import { Name } from '../../components/Name';
import { ExercisePicker } from '../../components/ExercisePicker';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { Keypad } from '../../components/Keypad';
import { LoadPad } from '../../components/LoadPad';
import { NoteField } from '../../components/NoteField';
import { Sheet } from '../../components/Sheet';
import { Plates } from '../../components/Plates';
import { dayText, loadText, setText } from '../../components/text';
import { db } from '../../db/db';
import {
  addExerciseTo, addSet, type Chain, chainFor, editExerciseNote, editSet, newSetValues, removeExerciseFrom, removeSet, saveDraft, setTime,
} from '../../db/edit';
import { patchSession, sessionExercises, sessionProgress, type SetValues, withTrueNames } from '../../db/sessions';
import { feelOf } from '../../logic/feel';
import { endChoice, goalFor, isStrength } from '../../logic/plan';
import { minutesBetween } from '../../logic/summary';
import { hasLoad, scaleFor } from '../../logic/weights';
import type { Exercise, Session, SessionExercise, SetRow } from '../../types';
import { FIELD } from '../okt/ExerciseView';
import { SetSheet } from '../okt/SetSheet';
import { ChainChoice } from './ChainChoice';
import { DeleteSheet } from './DeleteSheet';
import { RettKondisjon } from './RettKondisjon';
import { readWhen, TimeFields, whenOf } from './TimeFields';

const NAME = { arbeid: 'Sett', oppvarming: 'Oppvarming', dropp: 'Dropsett' };
const clockText = (t: number) => new Date(t).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }).replace(':', '.');

type Panel = { kind: 'tid' | 'slett' | 'øvelse' | 'lagre' } | { kind: 'sett'; set: string } | { kind: 'notat' | 'fjern'; ex: string }
  /** Talltastatur for et sett som finnes, eller for et nytt sett som mangler vekt. */
  | { kind: 'tall'; field: keyof SetValues; set: string } | { kind: 'ny'; ex: string; values: SetValues };

async function load(id: string) {
  const raw = await db.sessions.get(id);
  if (!raw || raw.status === 'aktiv') return null;
  const session = (await withTrueNames([raw]))[0]!;
  const [exs, sets, loc, progress] = await Promise.all([
    sessionExercises(id), db.sets.where('sessionId').equals(id).sortBy('order'), db.locations.get(session.locationId), sessionProgress(session),
  ]);
  const found = (await db.exercises.bulkGet(exs.map((e) => e.exerciseId))) as Exercise[];
  return { session, loc: loc!, progress, rows: exs.map((ex, i) => ({ ex, exercise: found[i]!, sets: sets.filter((s) => s.sessionExerciseId === ex.id) })) };
}

/** Rett en avsluttet økt, eller fyll inn en økt i etterkant. Hver endring lagres med en gang. */
export function Rediger({ id }: { id: string }) {
  const v = useLive(() => load(id), [id]);
  const [panel, setPanel] = useState<Panel | null>(null);
  if (v === undefined) return <main />;
  if (v === null) return <main><h1>Fant ikke økten</h1><button onClick={() => go('fremgang', true)}>Til Fremgang</button></main>;
  const { session, loc, rows, progress } = v;
  if (session.kind === 'kondisjon' && session.cardio) return <RettKondisjon session={session} cardio={session.cardio} place={loc.name} />;
  const draft = session.status === 'utkast';
  const close = () => setPanel(null);
  const fieldOf = (e: Exercise) => (e.type === 'distanse' ? 'meters' as const : e.type === 'tid' ? 'seconds' as const : 'reps' as const);
  const rowOf = (test: (r: (typeof rows)[number]) => boolean) => rows.find(test);
  const setRow = panel && 'set' in panel ? rowOf((r) => r.sets.some((s) => s.id === panel.set)) : undefined;
  const set = setRow?.sets.find((s) => s.id === (panel as { set: string }).set);
  const exRow = panel && 'ex' in panel ? rowOf((r) => r.ex.id === panel.ex) : undefined;
  const label = (all: SetRow[], s: SetRow) => (s.type === 'arbeid' ? `Sett ${all.filter((x) => x.type === 'arbeid').indexOf(s) + 1}` : NAME[s.type]);
  const add = async (ex: SessionExercise, exercise: Exercise) => {
    const values = await newSetValues(session, ex);
    if (hasLoad(exercise, scaleFor(loc, exercise)) && exercise.type !== 'tid' && values.kg === null) setPanel({ kind: 'ny', ex: ex.id, values });
    else await addSet(ex, values);
  };
  return (
    <>
      <main>
        <button class="plain back" onClick={() => (draft ? go('fremgang', true) : history.back())}><Icon name="venstre" />{draft ? 'Fremgang' : 'Tilbake'}</button>
        <div>
          <h1>{draft ? session.name : `Rett ${session.name}`}{!draft && session.editedAt && <> <span class="tag">Endret</span></>}</h1>
          <p class="soft body">{loc.name}{session.uncounted ? ', teller ikke' : session.bonus ? ', bonusøkt' : ''}</p>
        </div>
        {draft && <p class="notice">Økten er et utkast. Den teller ikke før du trykker «Lagre økten».</p>}
        <ul class="list end">
          <li><button class="item" onClick={() => setPanel({ kind: 'tid' })}><span>Dato og tid</span>
            <span class="soft right">{dayText(session.startedAt)} kl. {clockText(session.startedAt)}{session.endedAt ? <><br />{minutesBetween(session.startedAt, session.endedAt)} min</> : null}</span><Icon name="hoyre" small /></button></li>
        </ul>
        {rows.map(({ ex, exercise, sets }) => (
          <section key={ex.id} class="edit-exercise" aria-label={exercise.name}>
            <h2><Name>{exercise.name}</Name></h2>
            {ex.note && <p class="small soft">Notat: {ex.note}</p>}
            {sets.length > 0 && (
              <ul class="list">
                {sets.map((s) => (
                  <li key={s.id}><button class="item" onClick={() => setPanel({ kind: 'sett', set: s.id })}>
                    <span>{label(sets, s)}</span><span class="nowrap">{setText(s, exercise)}{feelOf(s) ? <span class="muted">, {feelOf(s)}</span> : null}</span><Icon name="hoyre" small /></button></li>
                ))}
              </ul>
            )}
            <div class="row edit-actions">
              <button onClick={() => add(ex, exercise)}>+ Sett</button>
              <button class="plain" onClick={() => setPanel({ kind: 'notat', ex: ex.id })}>Notat</button>
              <button class="plain push" aria-label={`Fjern ${exercise.name}`} onClick={() => (sets.length ? setPanel({ kind: 'fjern', ex: ex.id }) : removeExerciseFrom(ex))}>Fjern</button>
            </div>
          </section>
        ))}
        {isStrength(session) && <button class="wide" onClick={() => setPanel({ kind: 'øvelse' })}>Legg til øvelse</button>}
        <NoteField label="Notat for økten" rows={2} value={session.note} onSave={(note) => note !== session.note && patchSession(id, { note, ...(draft ? {} : { editedAt: Date.now() }) })} />
        <button class="plain warn apart" onClick={() => setPanel({ kind: 'slett' })}>{draft ? 'Slett utkastet' : 'Slett økten'}</button>
      </main>
      <div class="foot">
        {draft ? <button class="primary" disabled={progress.sets === 0} onClick={() => setPanel({ kind: 'lagre' })}>Lagre økten</button>
          : <button class="primary" onClick={() => history.back()}>Ferdig</button>}
        <p class="small muted center">{draft && progress.sets === 0 ? 'Legg inn minst ett sett først.' : 'Endringene lagres mens du gjør dem.'}</p>
      </div>

      {panel?.kind === 'tid' && <TimeSheet session={session} onClose={close} />}
      {panel?.kind === 'slett' && <DeleteSheet session={session} onClose={close} />}
      {panel?.kind === 'lagre' && <SaveSheet session={session} choice={endChoice(progress)} done={progress.done} onClose={close} />}
      {panel?.kind === 'øvelse' && <ExercisePicker title="Legg til øvelse" onClose={close} onPick={async (x) => { close(); await addExerciseTo(id, x); }} />}
      {panel?.kind === 'sett' && setRow && set && (
        <SetSheet stop="gammel" title={`${setRow.exercise.name}, ${label(setRow.sets, set).toLowerCase()}`} set={set} phase={session.phase} type={setRow.exercise.type} max={goalFor(setRow.ex.targets, session.phase).max}
          load={set.kg !== null || hasLoad(setRow.exercise, scaleFor(loc, setRow.exercise)) ? { name: setRow.exercise.equipment === 'strikk' ? 'Strikk' : 'Vekt', text: set.kg === null && setRow.exercise.equipment === 'strikk' ? 'Velg' : loadText(setRow.exercise, set.kg ?? 0) } : null}
          amount={{ field: fieldOf(setRow.exercise), name: FIELD[fieldOf(setRow.exercise)].name, unit: `${FIELD[fieldOf(setRow.exercise)].unit}${setRow.exercise.perSide ? ' per side' : ''}` }}
          onEdit={(field) => setPanel({ kind: 'tall', field, set: set.id })} onFeel={(feel) => editSet(set, { feel })} onType={(type) => editSet(set, { type, ...(type === 'arbeid' ? {} : { feel: null }) })}
          onRemove={async () => { close(); await removeSet(set); }} removeText="Fjern settet" onClose={close} />
      )}
      {panel?.kind === 'tall' && panel.field === 'kg' && setRow && set && (
        <LoadPad exercise={setRow.exercise} scale={scaleFor(loc, setRow.exercise)} value={set.kg} plates={(n, pick) => <Plates loc={loc} exercise={setRow.exercise} kg={n} onPick={pick} />}
          onSave={async (kg) => { await editSet(set, { kg }); setPanel({ kind: 'sett', set: set.id }); }} onClose={close} />
      )}
      {panel?.kind === 'tall' && panel.field !== 'kg' && setRow && set && (
        <Keypad key={panel.field} title={FIELD[panel.field].name} unit={FIELD[panel.field].unit} decimals={false} value={set[panel.field]} scale={{ step: FIELD[panel.field].step }}
          onSave={async (n) => { await editSet(set, { [panel.field]: n }); setPanel({ kind: 'sett', set: set.id }); }} onClose={close} />
      )}
      {panel?.kind === 'ny' && exRow && (
        <LoadPad exercise={exRow.exercise} value={null} scale={scaleFor(loc, exRow.exercise)} plates={(n, pick) => <Plates loc={loc} exercise={exRow.exercise} kg={n} onPick={pick} />}
          onSave={async (kg) => { close(); await addSet(exRow.ex, { ...panel.values, kg }); }} onClose={close} />
      )}
      {panel?.kind === 'notat' && exRow && (
        <Sheet title={`Notat, ${exRow.exercise.name}`} onClose={close}>
          <NoteField quiet label="Notat" rows={4} value={exRow.ex.note} onSave={(t) => t !== exRow.ex.note && editExerciseNote(exRow.ex, t)} />
        </Sheet>
      )}
      {panel?.kind === 'fjern' && exRow && (
        <Sheet title={`Fjerne ${exRow.exercise.name}?`} onClose={close}>
          <p class="soft">{exRow.sets.length} sett slettes fra denne økten.</p>
          <button class="main-button warn" onClick={async () => { close(); await removeExerciseFrom(exRow.ex); }}>Fjern øvelsen</button>
          <button class="plain wide" onClick={close}>Behold øvelsen</button>
        </Sheet>
      )}
    </>
  );
}

function TimeSheet({ session: s, onClose }: { session: Session; onClose: () => void }) {
  const [when, setWhen] = useState(() => whenOf(s.startedAt, s.endedAt));
  const [move, setMove] = useState(false);
  const at = readWhen(when, Date.now());
  const start = 'error' in at ? null : at.start;
  const chain = useLive<Chain | null>(async () => (start === null || s.status === 'utkast' ? null : chainFor(s.id, { startedAt: start })), [start]);
  return (
    <Sheet title="Dato og tid" onClose={onClose}>
      <TimeFields value={when} onChange={(w) => { setWhen(w); setMove(false); }} />
      {'error' in at && <p class="warn small" role="alert">{at.error}</p>}
      {chain && <ChainChoice chain={chain} move={move} onChange={setMove} />}
      <button class="primary" disabled={'error' in at || chain === undefined} onClick={async () => { if (!('error' in at)) { await setTime(s.id, at.start, at.end, move && chain ? chain : null); onClose(); } }}>Bruk</button>
    </Sheet>
  );
}

function SaveSheet({ session: s, choice, done, onClose }: { session: Session; choice: ReturnType<typeof endChoice>; done: number; onClose: () => void }) {
  const [move, setMove] = useState(false);
  const chain = useLive<Chain | null>(() => chainFor(s.id, { status: 'fullført' }), [s.id]);
  if (chain === undefined) return null;
  const save = async (counts: boolean) => { await saveDraft(s.id, counts, move ? chain : null); go(`historikk/${s.id}`, true); };
  return (
    <Sheet title="Lagre økten?" onClose={onClose}>
      <p class="soft">{s.name}, {dayText(s.startedAt)}. {done} arbeidssett er lagt inn.</p>
      {chain && choice !== 'uten' && <ChainChoice chain={chain} move={move} onChange={setMove} />}
      {choice !== 'uten' && <button class="primary" onClick={() => save(true)}>Lagre, og tell økten</button>}
      {choice === 'uten' && <button class="main-button" onClick={() => save(false)}>Lagre uten å telle</button>}
      <button class="plain wide" onClick={onClose}>Fortsett å fylle inn</button>
    </Sheet>
  );
}
