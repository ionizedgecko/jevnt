import { useEffect, useState } from 'preact/hooks';
import { ExercisePicker } from '../../components/ExercisePicker';
import { useLive } from '../../components/hooks';
import { Keypad } from '../../components/Keypad';
import { unlockAudio } from '../../components/signal';
import { dayText, goalText, setText } from '../../components/text';
import { exerciseHistory } from '../../db/queries';
import { completeSet, patchExercise, patchSession, patchSet, setStep, swapExercise, undoSet, type SetValues } from '../../db/sessions';
import { kg, num } from '../../logic/format';
import { goalFor } from '../../logic/plan';
import { setToAsk } from '../../logic/repsLeft';
import { lightMode, lightSets, reason, suggestSet } from '../../logic/suggest';
import { type Scale, scaleFor } from '../../logic/weights';
import type { Exercise, Location, Session, SessionExercise, SetRow, SetType } from '../../types';
import { PainSheet } from './PainSheet';
import { RepsLeft } from './RepsLeft';

type Field = keyof SetValues;
type Draft = Partial<SetValues> & { type?: SetType };
const TYPE_NAME: Record<SetType, string> = { arbeid: 'Arbeidssett', oppvarming: 'Oppvarmingssett', dropp: 'Dropsett' };
const NEXT_TYPE: Record<SetType, SetType> = { arbeid: 'oppvarming', oppvarming: 'dropp', dropp: 'arbeid' };
const FIELD: Record<Exclude<Field, 'kg'>, { unit: string; name: string; step: number }> = {
  reps: { unit: 'reps', name: 'Reps', step: 1 }, meters: { unit: 'm', name: 'Meter', step: 5 }, seconds: { unit: 'sek', name: 'Sekunder', step: 5 },
};

const rirText = (n: number) => (n === 4 ? '4+' : String(n));

interface Props { session: Session; ex: SessionExercise; exercise: Exercise; loc: Location; sets: SetRow[] }

export function ExerciseView({ session, ex, exercise, loc, sets }: Props) {
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [editing, setEditing] = useState<{ slot: number; field: Field } | null>(null);
  const [panel, setPanel] = useState<'smerte' | 'bytt' | null>(null);
  const history = useLive(() => exerciseHistory(session.id, session.locationId, exercise), [session.id, exercise.id]);
  const [asking, setAsking] = useState<string | null>(null);
  const doneSlots = new Map(sets.map((s) => [s.order, s]));
  const slots = Math.max(ex.plannedSets, ...sets.map((s) => s.order + 1), 0);
  const workLeft = Array.from({ length: slots }, (_, n) => !doneSlots.has(n) && (drafts[n]?.type ?? 'arbeid') === 'arbeid').filter(Boolean).length;
  const countsReps = exercise.type !== 'distanse' && exercise.type !== 'tid';
  const latestId = [...sets].sort((a, b) => b.completedAt - a.completedAt)[0]?.id;
  // Nytt sett lukker et åpent spørsmål. Bare siste arbeidssett åpner et nytt.
  useEffect(() => { setAsking(countsReps ? setToAsk(sets, workLeft, Date.now()) : null); }, [latestId]);
  if (!history) return null;

  const goal = goalFor(ex.targets, session.phase);
  const scale = scaleFor(loc, exercise);
  const reference = loc.references[exercise.id];
  const bySlot = doneSlots;
  const work = sets.filter((s) => s.type === 'arbeid');
  const amountField: Exclude<Field, 'kg'> = exercise.type === 'distanse' ? 'meters' : exercise.type === 'tid' ? 'seconds' : 'reps';
  const hasKg = exercise.type !== 'kroppsvekt';

  let workIndex = 0;
  let carried: number | null | undefined;
  const rows = Array.from({ length: slots }, (_, slot) => {
    const done = bySlot.get(slot);
    const draft = drafts[slot] ?? {};
    const type = done?.type ?? draft.type ?? 'arbeid';
    const s = suggestSet({ type: exercise.type, goal, index: workIndex, current: work.filter((w) => w.order < slot), last: history.last, reference, scale });
    // En vekt jeg har skrevet inn, følger med til de neste settene.
    if (carried !== undefined && type === 'arbeid' && !done) s.kg = carried;
    const { type: _type, ...typed } = draft;
    const values: SetValues = done ?? { ...s, ...typed };
    if (type === 'arbeid') {
      workIndex++;
      if (done) carried = undefined;
      else if (draft.kg !== undefined) carried = draft.kg;
    }
    return { slot, done, type, values, number: workIndex };
  });
  const firstKg = rows.find((r) => r.type === 'arbeid')?.values.kg ?? null;
  const light = lightSets(firstKg, exercise.type, scale, lightMode(ex.order, exercise.equipment, session.locationId !== 'senter'));
  const nextSlot = rows.find((r) => !r.done)?.slot;

  const save = async (n: number) => {
    if (!editing) return;
    const { slot, field } = editing;
    const done = bySlot.get(slot);
    if (done) await patchSet(done.id, { [field]: n });
    else setDrafts({ ...drafts, [slot]: { ...drafts[slot], [field]: n } });
    setEditing(null);
  };
  const toggle = async (r: (typeof rows)[number]) => {
    unlockAudio();
    if (r.done) {
      const { kg: k, reps, meters, seconds, type } = r.done;
      setDrafts({ ...drafts, [r.slot]: { kg: k, reps, meters, seconds, type } });
      await undoSet(r.done.id);
    } else if (hasKg && r.values.kg === null) setEditing({ slot: r.slot, field: 'kg' });
    else await completeSet(session, ex, r.slot, r.type, { kg: r.values.kg, reps: r.values.reps, meters: r.values.meters, seconds: r.values.seconds });
  };

  const edited = editing && rows[editing.slot];
  const editScale: Scale = editing?.field === 'kg' || !editing ? scale : { step: FIELD[editing.field].step };
  const lastRow = rows.at(-1);
  const asked = rows.find((r) => r.done && r.done.id === asking);
  const kgName = exercise.type === 'assistert' ? 'kg hjelp' : exercise.equipment === 'to manualer' ? 'kg per manual' : exercise.equipment === 'bære' ? 'kg per hånd' : 'kg';

  return (
    <>
      <section class="card">
        <div class="row between"><h1>{exercise.name}</h1></div>
        <p><strong>{goalText({ ...goal, sets: ex.plannedSets || goal.sets }, exercise.type, exercise.perSide)}</strong> <span class="muted">· {session.phase === 'rolig' ? 'ca. 4' : '2–3'} reps igjen</span></p>
        <p class="small muted">{exercise.cue}</p>
        {ex.pain && <p class="warn">Markert: gjør vondt{ex.pain.joint ? ` (${ex.pain.joint})` : ''}. Ikke øk vekten.</p>}
        {!ex.pain && history.pain && <p class="warn">Forrige gang gjorde denne vondt{history.pain.joint ? ` (${history.pain.joint})` : ''}. Vurder et alternativ.</p>}
        {history.last.length > 0 && <p class="small">Sist, {dayText(history.lastAt!)}: {history.last.map(setText).join(', ')}</p>}
        <p class="small muted">{reason({ type: exercise.type, last: history.last, reference, scale }, session.phase === 'rolig')}</p>
        {history.note && <p class="small">Notat fra sist: {history.note}</p>}
        {light.length > 0 && <p class="small">Lette sett først: {light.map((l) => `${kg(l.kg)}${exercise.type === 'assistert' ? ' hjelp' : ''} × ${l.reps}`).join(', ')}</p>}
      </section>

      <section class="card" aria-label="Sett">
        {rows.map((r) => (
          <div key={r.slot}>
            <div class={`set${r.done ? ' done' : ''}`}>
              <button class="set-no" disabled={!!r.done && (r.type !== 'arbeid' || !countsReps)}
                aria-label={r.done ? `Reps igjen i sett ${r.slot + 1}${r.done.rir === null ? '' : `: ${rirText(r.done.rir)}`}. Trykk for å endre` : `${TYPE_NAME[r.type]}. Trykk for å endre type`}
                onClick={() => (r.done
                  ? setAsking(asking === r.done.id ? null : r.done.id)
                  : setDrafts({ ...drafts, [r.slot]: { ...drafts[r.slot], type: NEXT_TYPE[r.type] } }))}>
                <span>{r.type === 'arbeid' ? r.number : r.type === 'oppvarming' ? 'O' : 'D'}</span>
                {r.done && r.type === 'arbeid' && countsReps && <small>{r.done.rir === null ? 'igjen?' : `${rirText(r.done.rir)} igjen`}</small>}
              </button>
              {hasKg && (
                <button class="value" aria-label={`Vekt i sett ${r.slot + 1}`} onClick={() => setEditing({ slot: r.slot, field: 'kg' })}>
                  <b>{r.values.kg === null ? '–' : num(r.values.kg)}</b><small>{kgName}</small>
                </button>
              )}
              <button class="value" aria-label={`${FIELD[amountField].name} i sett ${r.slot + 1}`} onClick={() => setEditing({ slot: r.slot, field: amountField })}>
                <b>{num(r.values[amountField] ?? 0)}</b><small>{FIELD[amountField].unit}{exercise.perSide ? ' per side' : ''}</small>
              </button>
              <button class={`tick${r.slot === nextSlot ? ' next-set' : ''}`} aria-pressed={!!r.done} aria-label={r.done ? `Angre sett ${r.slot + 1}` : `Fullfør sett ${r.slot + 1}`} onClick={() => toggle(r)}>{r.done ? '✓' : <span class="ring" />}</button>
            </div>
          </div>
        ))}
        {asked?.done && (
          <RepsLeft key={asked.done.id} set={asked.done} name={`Sett ${asked.number}`} phase={session.phase} onClose={() => setAsking(null)}
            onAnswer={async (rir) => { await patchSet(asked.done!.id, { rir }); setAsking(null); }} />
        )}
        <div class="row">
          <button class="grow" onClick={() => patchExercise(ex.id, { plannedSets: slots + 1 })}>+ Sett</button>
          <button class="grow" disabled={!lastRow || !!lastRow.done} onClick={() => patchExercise(ex.id, { plannedSets: slots - 1 })}>− Sett</button>
        </div>
      </section>

      <div class="row">
        <button class="grow" onClick={() => setPanel('bytt')}>Bytt øvelse</button>
        <button class="grow" aria-pressed={!!ex.pain} onClick={() => setPanel('smerte')}>Gjør vondt</button>
      </div>
      <label class="stack small">
        Notat til neste gang
        <textarea rows={2} defaultValue={ex.note} onInput={(e) => patchExercise(ex.id, { note: e.currentTarget.value })} />
      </label>

      {editing && edited && (
        <Keypad key={`${editing.slot}${editing.field}`} title={editing.field === 'kg' ? `Vekt, ${kgName}` : FIELD[editing.field].name}
          unit={editing.field === 'kg' ? 'kg' : FIELD[editing.field].unit} decimals={editing.field === 'kg'}
          value={edited.values[editing.field]} scale={editScale} onSave={save} onClose={() => setEditing(null)}
          onStep={editing.field === 'kg' && 'step' in scale ? (s) => void setStep(loc.id, exercise.id, s) : undefined} />
      )}
      {panel === 'smerte' && <PainSheet ex={ex} onClose={() => setPanel(null)} onSwap={() => setPanel('bytt')} />}
      {panel === 'bytt' && (
        <ExercisePicker title="Bytt øvelse i dag" current={exercise} onClose={() => setPanel(null)}
          onPick={async (id) => { setPanel(null); await patchSession(session.id, { currentIndex: await swapExercise(session, ex, id) }); }} />
      )}
    </>
  );
}
