import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { ExercisePicker } from '../../components/ExercisePicker';
import { useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { Keypad } from '../../components/Keypad';
import { ExerciseArt, GuideSheet } from '../../components/ExerciseArt';
import { ImageSheet } from '../../components/OwnImages';
import { Sheet } from '../../components/Sheet';
import { unlockAudio } from '../../components/signal';
import { dayText, goalText, kgUnit, setText } from '../../components/text';
import { db } from '../../db/db';
import { exerciseHistory } from '../../db/history';
import { completeSet, patchExercise, patchSession, patchSet, setStep, swapExercise, undoSet, type SetValues } from '../../db/sessions';
import { kg, num } from '../../logic/format';
import { goalFor } from '../../logic/plan';
import { feelOf } from '../../logic/feel';
import { lightMode, lightSets, reason, suggestSet } from '../../logic/suggest';
import { type Scale, scaleFor, stepWeight } from '../../logic/weights';
import type { Exercise, Location, Session, SessionExercise, SetRow, SetType } from '../../types';
import { PainSheet } from './PainSheet';
import { SetSheet } from './SetSheet';

type Field = keyof SetValues;
type Draft = Partial<SetValues> & { type?: SetType };
const TYPE_NAME: Record<SetType, string> = { arbeid: 'Arbeidssett', oppvarming: 'Oppvarmingssett', dropp: 'Dropsett' };
const LINE_NAME = { oppvarming: 'Oppvarming', dropp: 'Dropsett' };
const NEXT_TYPE: Record<SetType, SetType> = { arbeid: 'oppvarming', oppvarming: 'dropp', dropp: 'arbeid' };
export const FIELD: Record<Exclude<Field, 'kg'>, { unit: string; name: string; step: number }> = {
  reps: { unit: 'reps', name: 'Reps', step: 1 }, meters: { unit: 'm', name: 'Meter', step: 5 }, seconds: { unit: 'sek', name: 'Sekunder', step: 5 },
};

interface Props { hideArt: boolean; session: Session; ex: SessionExercise; exercise: Exercise; loc: Location; sets: SetRow[];
  header: ComponentChildren; mini: ComponentChildren; next: { action: string; onClick: () => void; skip?: { action: string; onClick: () => void } };
  swipe: { onTouchStart: (e: TouchEvent) => void; onTouchEnd: (e: TouchEvent) => void };
}

export function ExerciseView({ hideArt, session, ex, exercise, loc, sets, header, mini, next, swipe }: Props) {
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [editing, setEditing] = useState<{ slot: number; field: Field } | null>(null);
  const [panel, setPanel] = useState<'smerte' | 'bytt' | 'notat' | 'bilder' | 'guide' | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  // Økter som var i gang da appen ble oppdatert, mangler `prior`.
  const found = useLive(async () => (ex.prior ? null : exerciseHistory(session, exercise)), [session.id, exercise.id, !ex.prior]);
  const history = ex.prior ?? found;
  if (!history) return <main>{header}</main>;

  const slots = Math.max(ex.plannedSets, ...sets.map((s) => s.order + 1), 0);
  const goal = goalFor(ex.targets, session.phase);
  const scale = scaleFor(loc, exercise);
  const reference = loc.references[exercise.id];
  const bySlot = new Map(sets.map((s) => [s.order, s]));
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
  const active = rows.find((r) => !r.done);

  const save = async (n: number) => {
    if (!editing) return;
    const { slot, field } = editing;
    const done = bySlot.get(slot);
    if (done) await patchSet(done.id, { [field]: n });
    else setDrafts({ ...drafts, [slot]: { ...drafts[slot], [field]: n } });
    setEditing(null);
  };
  const complete = async (r: (typeof rows)[number]) => {
    unlockAudio();
    if (hasKg && r.values.kg === null) setEditing({ slot: r.slot, field: 'kg' });
    else await completeSet(session, ex, r.slot, r.type, { kg: r.values.kg, reps: r.values.reps, meters: r.values.meters, seconds: r.values.seconds });
  };
  const undo = async (s: SetRow) => {
    setDrafts({ ...drafts, [s.order]: { kg: s.kg, reps: s.reps, meters: s.meters, seconds: s.seconds, type: s.type } });
    setOpened(null);
    await undoSet(s.id);
  };
  const nudge = (r: (typeof rows)[number], field: Field, dir: 1 | -1) => {
    const now = r.values[field];
    if (now === null && dir < 0) return;
    const value = field === 'kg' ? stepWeight(scale, now ?? 0, dir) : Math.max(1, stepWeight({ step: FIELD[field].step }, now ?? 0, dir));
    setDrafts({ ...drafts, [r.slot]: { ...drafts[r.slot], [field]: value } });
  };

  const edited = editing && rows[editing.slot];
  const editScale: Scale = editing?.field === 'kg' || !editing ? scale : { step: FIELD[editing.field].step };
  const lastRow = rows.at(-1);
  const openedRow = opened === null ? undefined : rows[opened];
  const nameOf = (r: (typeof rows)[number]) => (r.type === 'arbeid' ? `Sett ${r.number}` : LINE_NAME[r.type]);
  const amountUnit = `${FIELD[amountField].unit}${exercise.perSide ? ' per side' : ''}`;
  const kgName = kgUnit(exercise);

  return (
    <>
      <main class="exercise" {...swipe}>
        {header}
        <div>
          <h1>{exercise.name}</h1>
          <p class="soft body">Mål: {goalText({ ...goal, sets: ex.plannedSets || goal.sets }, exercise.type, exercise.perSide)}, skal kjennes {session.phase === 'rolig' ? 'lett' : 'passe'}</p>
        </div>
        <ExerciseArt id={exercise.id} name={exercise.name} hidden={hideArt} onOpen={() => setPanel('guide')} />
        <div class="facts small muted">
          {ex.pain && <p class="warn">Markert: gjør vondt{ex.pain.joint ? ` (${ex.pain.joint})` : ''}. Ikke øk vekten.</p>}
          {!ex.pain && history.pain && <p class="warn">Forrige gang gjorde denne vondt{history.pain.joint ? ` (${history.pain.joint})` : ''}. Vurder et alternativ.</p>}
          {history.last.length > 0 && <p class="soft">Sist, {dayText(history.lastAt!)}: {history.last.map(setText).join(', ')}</p>}
          {work.length === 0 && <p>{reason({ type: exercise.type, last: history.last, reference, scale }, session.phase === 'rolig')}</p>}
          {work.length === 0 && light.length > 0 && <p class="soft">Lette sett først: {light.map((l) => `${kg(l.kg)}${exercise.type === 'assistert' ? ' hjelp' : ''} × ${l.reps}`).join(', ')}</p>}
          {history.note && <p class="soft">Notat fra sist: {history.note}</p>}
        </div>

        <section class="sets" aria-label="Sett">
          {rows.map((r) => (r.done ? (
            <button key={r.slot} class="item set-line" aria-label={`${nameOf(r)} fullført, ${setText(r.done)}. Trykk for å endre`} onClick={() => setOpened(r.slot)}>
              <span>{nameOf(r)}</span>
              <span class="nowrap">{setText(r.done)}{feelOf(r.done) ? <span class="muted">, {feelOf(r.done)}</span> : null}</span>
              <Icon name="hake" class="ok" />
            </button>
          ) : r === active ? (
            <div key={r.slot} class="panel active-set">
              <div class="row between">
                <h2>{nameOf(r)}</h2>
                <button class="plain small" aria-label={`${TYPE_NAME[r.type]}. Trykk for å endre type`} onClick={() => setDrafts({ ...drafts, [r.slot]: { ...drafts[r.slot], type: NEXT_TYPE[r.type] } })}>{TYPE_NAME[r.type]}</button>
              </div>
              {(hasKg ? (['kg', amountField] as Field[]) : [amountField]).map((field) => (
                <div key={field} class="adjuster">
                  <button class="step" aria-label={field === 'kg' ? 'Mindre vekt' : `Færre ${FIELD[field].name.toLowerCase()}`} onClick={() => nudge(r, field, -1)}>−</button>
                  <button class="number" aria-label={`${field === 'kg' ? 'Vekt' : FIELD[field].name} i sett ${r.slot + 1}`} onClick={() => setEditing({ slot: r.slot, field })}>
                    <b>{r.values[field] === null ? '–' : num(r.values[field]!)}</b> <small>{field === 'kg' ? kgName : amountUnit}</small>
                  </button>
                  <button class="step" aria-label={field === 'kg' ? 'Mer vekt' : `Flere ${FIELD[field].name.toLowerCase()}`} onClick={() => nudge(r, field, 1)}>+</button>
                </div>
              ))}
            </div>
          ) : (
            <div key={r.slot} class="item set-line muted"><span>{nameOf(r)}</span><span class="nowrap">{r.values.kg === null && hasKg ? '' : setText({ ...r.values, kg: hasKg ? r.values.kg : null })}</span></div>
          )))}
          <div class="row">
            <button class="plain small" onClick={() => patchExercise(ex.id, { plannedSets: slots + 1 })}>+ Sett</button>
            <button class="plain small" disabled={!lastRow || !!lastRow.done} onClick={() => patchExercise(ex.id, { plannedSets: slots - 1 })}>− Sett</button>
            <button class="plain small push" onClick={() => db.settings.update('app', { hideArt: !hideArt, updatedAt: Date.now() })}>{hideArt ? 'Vis bilder' : 'Skjul bilder'}</button>
          </div>
        </section>
        <p class="small muted">{exercise.cue}</p>
      </main>
      <div class="foot last">
        {mini}
        <div class="actions tight">
          <button class="plain" onClick={() => setPanel('bytt')}>Bytt øvelse</button>
          <button class="plain" onClick={() => setPanel('notat')}>{ex.note ? 'Notat ✓' : 'Notat'}</button>
          <button class="plain warn" onClick={() => setPanel('smerte')}>Gjør vondt</button>
        </div>
        {active
          ? <button class="primary" onClick={() => complete(active)}>Fullfør {active.type === 'arbeid' ? `sett ${active.number}` : TYPE_NAME[active.type].toLowerCase()}</button>
          : <button class="primary" onClick={next.onClick}>{next.action}</button>}
        {!active && next.skip && <div class="actions"><button class="plain" onClick={next.skip.onClick}>{next.skip.action}</button></div>}
      </div>

      {openedRow?.done && (
        <SetSheet title={nameOf(openedRow)} set={openedRow.done} phase={session.phase} type={exercise.type} max={goal.max} kgName={kgName} hasKg={hasKg}
          amount={{ field: amountField, name: FIELD[amountField].name, unit: amountUnit }}
          onEdit={(field) => setEditing({ slot: openedRow.slot, field })} onFeel={(feel) => patchSet(openedRow.done!.id, { feel })} onRemove={() => undo(openedRow.done!)} removeText="Angre settet" onClose={() => setOpened(null)} />
      )}
      {panel === 'guide' && <GuideSheet exercise={exercise} onImages={() => setPanel('bilder')} onClose={() => setPanel(null)} />}
      {panel === 'bilder' && <ImageSheet id={exercise.id} name={exercise.name} onClose={() => setPanel(null)} />}
      {panel === 'notat' && (
        <Sheet title="Notat til neste gang" onClose={() => setPanel(null)}>
          <textarea rows={4} aria-label="Notat" defaultValue={ex.note} onInput={(e) => patchExercise(ex.id, { note: e.currentTarget.value })} />
          <p class="small muted">Lagres mens du skriver.</p>
        </Sheet>
      )}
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
