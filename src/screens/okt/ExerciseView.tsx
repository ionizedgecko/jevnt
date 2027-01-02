import type { ComponentChildren } from 'preact';
import { Name } from '../../components/Name';
import { useState } from 'preact/hooks';
import { ExercisePicker } from '../../components/ExercisePicker';
import { useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { Keypad } from '../../components/Keypad';
import { NoteField } from '../../components/NoteField';
import { LoadPad } from '../../components/LoadPad';
import { ExerciseArt, GuideSheet } from '../../components/ExerciseArt';
import { ImageSheet } from '../../components/OwnImages';
import { cap } from '../../components/cardio';
import { Plates, PlateSteps } from '../../components/Plates';
import { Sheet } from '../../components/Sheet';
import { unlockAudio } from '../../components/signal';
import { dayText, goalText, hurtText, kgUnit, loadText, lower, setsText, setText } from '../../components/text';
import { bandSafety } from '../../data/band';
import { FEELS, STEADY } from '../../data/extras';
import { GEAR, gearAnswer } from '../../data/gear';
import { JOINT_LOAD } from '../../data/joints';
import { better, careTips, gentler, restful, sameKind, samePart } from '../../logic/joints';
import { VARIANTS } from '../../data/variants';
import { db } from '../../db/db';
import { exerciseHistory } from '../../db/history';
import { clearPain, completeSet, retypeSet, patchExercise, patchSession, patchSet, setStep, skipExercise, swapExercise, undoSet, undoSkip, type SetValues } from '../../db/sessions';
import { alternativesFor, readinessOf, soreJoints } from '../../logic/form';
import { kg, num } from '../../logic/format';
import { equipmentAt, hasGear, needsBar } from '../../logic/place';
import { goalFor } from '../../logic/plan';
import { READY_CHOICES, READY_SEC, startHold } from '../../logic/hold';
import { noBarToday } from '../../db/paths';
import { feelOf } from '../../logic/feel';
import { painNote, propose } from '../../logic/progression';
import { forStep, stepAt, stepNumber } from '../../logic/paths';
import { pathOf } from '../../data/paths';
import { lightMode, lightSets, suggestSet } from '../../logic/suggest';
import { bandName, ceiling, hasLoad, isBand, isBare, isFree, isSplit, scaleFor, setupFor, stepWeight } from '../../logic/weights';
import type { Exercise, Joint, Location, Prior, Session, SessionExercise, SetRow, SetType, Settings } from '../../types';
import { HoldView } from './HoldView';
import { PainSheet } from './PainSheet';
import { SetSheet } from './SetSheet';

type Field = keyof SetValues;
type Draft = Partial<SetValues> & { type?: SetType };
const TYPE_NAME: Record<SetType, string> = { arbeid: 'Arbeidssett', oppvarming: 'Oppvarmingssett', dropp: 'Dropsett' };
const LINE_NAME = { oppvarming: 'Oppvarming', dropp: 'Dropsett' };
export const FIELD: Record<Exclude<Field, 'kg'>, { unit: string; name: string; step: number }> = {
  reps: { unit: 'reps', name: 'Reps', step: 1 }, meters: { unit: 'm', name: 'Meter', step: 5 }, seconds: { unit: 'sek', name: 'Sekunder', step: 5 },
};

/** «Gjør vondt» fra en tidligere økt, når jeg ikke har fjernet den. */
export const markOf = (ex: SessionExercise): { joint: Joint | null } | null => (ex.clearedAt ? null : ex.marked ?? null);
const inJoint = (j: Joint | null | undefined) => (j ? ` (${j})` : '');

/** Forslaget for øvelsen i dag. Brukes både her og i hvilen. */
export function proposalToday(session: Session, ex: SessionExercise, exercise: Exercise, loc: Location, history: Partial<Prior>, marked: boolean) {
  return forStep(propose({
    type: exercise.type, scale: scaleFor(loc, exercise), phase: session.phase, goal: goalFor(ex.targets, session.phase), now: session.startedAt, history: history.past ?? [], slow: ex.targets.slow, steady: STEADY.has(exercise.id), strength: history.strength ?? [], readiness: readinessOf(session.form),
    pain: marked, cleared: !!ex.clearedAt, chose: ex.chose, reference: history.foreign ? undefined : loc.references[exercise.id], other: history.other, easyWeek: session.easyWeek, arrivedAt: history.arrivedAt,
  }), ex.path, history.last?.at(-1)?.kg ?? null);
}

interface Props { settings: Pick<Settings, 'hideArt' | 'sound' | 'vibration' | 'volume' | 'readySec'>; session: Session; ex: SessionExercise; exercise: Exercise; loc: Location; sets: SetRow[];
  header: ComponentChildren; mini: ComponentChildren; next: { action: string; /** «Neste øvelse: …». Står på skjermen hele tiden. */ line: string; onClick: () => void; skip?: { action: string; onClick: () => void }; extra?: { action: string; onClick: () => void } };
  /** Flytter øvelsen bak den neste. Mangler når det ikke er noen å ta først. */
  onLater?: () => void;
  swipe: { onTouchStart: (e: TouchEvent) => void; onTouchEnd: (e: TouchEvent) => void };
}

export function ExerciseView({ settings, session, ex, exercise, loc, sets, header, mini, next, onLater, swipe }: Props) {
  const hideArt = !!settings.hideArt;
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [editing, setEditing] = useState<{ slot: number; field: Field } | null>(null);
  const [panel, setPanel] = useState<'smerte' | 'bytt' | 'notat' | 'bilder' | 'guide' | 'mer' | 'skiver' | 'klar' | 'stang' | null>(null);
  const [opened, setOpened] = useState<number | null>(null);
  const [anyway, setAnyway] = useState(false);
  // Økter som var i gang da appen ble oppdatert, mangler grunnlaget for forslaget.
  const ready = !!ex.prior?.past;
  const found = useLive(async () => (ready ? null : exerciseHistory(session, exercise)), [session.id, exercise.id, ready]);
  const history = ready ? ex.prior : found;
  const others = useLive(async () => {
    const avoid = (await db.settings.get('app'))?.profile?.avoid ?? [];
    const list = (await db.exercises.toArray()).filter((e) => e.id !== exercise.id && !avoid.includes(e.id) && (exercise.alternatives.includes(e.id) || samePart(exercise.id, e.id)));
    const inSession = (await db.sessionExercises.where('sessionId').equals(session.id).toArray()).filter((e) => e.plannedSets > 0).map((e) => e.exerciseId);
    const hurting = await Promise.all(list.map(async (e) => ((await exerciseHistory(session, e)).pain ? [e.id] : [])));
    return { all: list, inSession, hurting: hurting.flat(), avoid };
  }, [session.id, exercise.id]);
  if (!history || !others) return <main>{header}</main>;

  const slots = Math.max(ex.plannedSets, ...sets.map((s) => s.order + 1), 0);
  const goal = goalFor(ex.targets, session.phase);
  const scale = scaleFor(loc, exercise);
  const bySlot = new Map(sets.map((s) => [s.order, s]));
  const work = sets.filter((s) => s.type === 'arbeid');
  const amountField: Exclude<Field, 'kg'> = exercise.type === 'distanse' ? 'meters' : exercise.type === 'tid' ? 'seconds' : 'reps';
  const hasKg = hasLoad(exercise, scale), band = isBand(scale), bare = isBare(scale);

  const marked = ready ? markOf(ex) : ex.clearedAt ? null : history.pain;
  const proposal = proposalToday(session, ex, exercise, loc, history, !!marked);
  const sore = soreJoints(session.form, JOINT_LOAD[exercise.id] ?? {});
  const hurting = ex.pain ?? marked;
  /** Alle som er skånsomme nok, med minst belastning øverst. */
  const gentle = alternativesFor(gentler(exercise, [...new Set([...(session.form && session.form.body !== 'god' ? session.form.joints : []), ...(hurting?.joint ? [hurting.joint] : [])])]), others.all.filter((e) => hasGear(e.id, loc)), {
    available: equipmentAt(loc), inSession: others.inSession, hurting: others.hurting,
  });
  // Dagsformen alene foreslår bare et bytte som er omtrent like god trening. Ellers vises et råd.
  const day = sore ? gentle.filter((c) => better(exercise.id, c.id, sore.much)).sort((a, b) => Number(sameKind(exercise.id, b.id)) - Number(sameKind(exercise.id, a.id))) : [];
  // Er leddet hovent, foreslås bare øvelser som ikke belaster det i det hele tatt.
  const free = sore?.rest ? new Set(restful(gentle.map((c) => c.id), session.form!.joints)) : null;
  const choices = free ? gentle.filter((c) => free.has(c.id)) : sore && !hurting ? day : gentle;
  /** Jeg hoppet over resten i dag, og har ikke lagt til sett igjen. */
  const skipped = ex.skipped != null && slots === sets.length;
  const showOther = !skipped && work.length === 0 && (!!hurting || !!sore?.rest || day.length > 0);
  const care = sore && !showOther && !skipped && work.length === 0 ? careTips(exercise.id, sore.joints) : [];
  /** Alternativet er hovedforslaget. Jeg kan gjøre øvelsen likevel. */
  const resting = showOther && !anyway && (!!proposal.rest || !!sore?.rest);
  const otherText = proposal.rest ? proposal.reason : sore?.rest ? `Du har notert ${sore.joints.join(' og ')} som hovent eller verre i dag. Velg gjerne noe som ikke belaster det. Er du usikker, spør lege eller fysioterapeut.`
    : ex.pain ? `Markert i dag: gjør vondt${inJoint(ex.pain.joint)}.` : marked ? `Markert med «Gjør vondt»${inJoint(marked.joint)}.` : `Vondt i ${sore?.much.join(' og ')} i dag, og øvelsen belaster det mye.`;
  const own = equipmentAt(loc), fits = (e: Exercise) => own.includes(e.equipment) && hasGear(e.id, loc) && !others.avoid.includes(e.id) && !others.inSession.includes(e.id) && !others.hurting.includes(e.id);
  const swapTo = async (id: string) => { await patchSession(session.id, { currentIndex: await swapExercise(session, ex, id) }); };
  const showStuck = !!proposal.stuck && work.length === 0 && !resting && !ex.pain && !skipped;
  const showVariant = !!proposal.variant && work.length === 0 && !resting && !ex.pain && !skipped;
  const variant = VARIANTS[exercise.id];
  const variantReady = variant?.id !== undefined && gentle.find((c) => c.id === variant.id);
  const oneDown = proposal.kg === null ? null : stepWeight(scale, proposal.kg, exercise.type === 'assistert' ? 1 : -1);

  const answer = gearAnswer(exercise.id, loc.gear), step = ex.path && stepAt(pathOf(ex.path.id), ex.path.step);
  /** Første gang på et nytt trinn. Da sier én linje alt. */
  const fresh = !!ex.path?.trying && !!step && proposal.rule === 'første' && !proposal.rest;
  const barStep = ex.path?.id === 'pullup' && loc.id === 'senter' && needsBar(exercise.id) && sets.length === 0 && !skipped;

  const hold = session.hold?.ex === ex.id && session.hold.exerciseId === exercise.id ? session.hold : null, held = hold?.stage === 'ferdig' ? hold : null;
  if (hold && !held) return <HoldView key={`${hold.slot}`} session={session} run={hold} exercise={exercise} settings={settings} next={<p class="next-line soft">{next.line}</p>} />;

  let workIndex = 0;
  let carried: number | null | undefined;
  const rows = Array.from({ length: slots }, (_, slot) => {
    const done = bySlot.get(slot);
    const draft = drafts[slot] ?? {};
    const type = done?.type ?? draft.type ?? 'arbeid';
    const s = suggestSet({ type: exercise.type, scale, proposal, index: workIndex, current: work.filter((w) => w.order < slot), painAt: ex.pain?.at });
    // En vekt jeg har skrevet inn, følger med til de neste settene.
    if (carried !== undefined && type === 'arbeid' && !done) s.kg = proposal.kgs && carried !== null && s.kg !== null ? Math.min(carried, s.kg) : carried;
    const { type: _type, ...typed } = draft, aim = draft.seconds ?? s.seconds;
    if (held?.slot === slot && held.sec) s.seconds = held.sec;
    const values: SetValues = done ?? { ...s, ...typed };
    if (type === 'arbeid') {
      workIndex++;
      if (done) carried = undefined;
      else if (draft.kg !== undefined) carried = draft.kg;
    }
    return { slot, done, type, values, aim, number: workIndex };
  });
  const firstKg = rows.find((r) => r.type === 'arbeid')?.values.kg ?? null;
  const light = isFree(scale) ? [] : lightSets(firstKg, exercise.type, scale, lightMode(ex.order, exercise.equipment, session.locationId !== 'senter', session.short));
  const active = rows.find((r) => !r.done);
  const loose = hasKg && !!setupFor(loc, exercise, firstKg ?? 0);
  /** Vekten som ligger på stangen nå, fra settet før. */
  const before = active && sets.filter((s) => s.order < active.slot).at(-1)?.kg;
  const sorePast = active && hasKg && active.type === 'arbeid' ? painNote({ type: exercise.type, kg: active.values.kg, hurt: history.hurt ?? [], past: history.past ?? [], now: session.startedAt }) : null;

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
    else {
      if (r.type === 'arbeid' && !!proposal.tempo !== !!ex.tempo && work.length === 0) await patchExercise(ex.id, { tempo: !!proposal.tempo && r.values.kg === proposal.kg });
      await completeSet(session, ex, r.slot, r.type, { kg: r.values.kg, reps: r.values.reps, meters: r.values.meters, seconds: r.values.seconds });
    }
  };
  const timer = async (r: (typeof rows)[number]) => {
    unlockAudio();
    const { seconds: _seconds, ...rest } = drafts[r.slot] ?? {};
    await patchSession(session.id, { restEndsAt: null, hold: startHold({ ex: ex.id, exerciseId: exercise.id, slot: r.slot, goal: r.aim ?? goal.max, sides: !!exercise.perSide }, Date.now(), settings.readySec) });
    setDrafts({ ...drafts, [r.slot]: rest });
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

  /** Et oppvarmingssett foreslås med den lette vekten, ikke arbeidsvekten. */
  const setType = (r: (typeof rows)[number], type: SetType) => {
    const { kg: _kg, reps: _reps, type: _type, ...rest } = drafts[r.slot] ?? {}, easy = light[Math.min(sets.filter((s) => s.type === 'oppvarming').length, light.length - 1)];
    setDrafts({ ...drafts, [r.slot]: { ...rest, type, ...(type === 'oppvarming' && easy && work.length === 0 ? { kg: easy.kg, reps: easy.reps } : {}) } });
  };
  const setKg = (r: (typeof rows)[number], n: number) => setDrafts({ ...drafts, [r.slot]: { ...drafts[r.slot], kg: n } });

  const edited = editing && rows[editing.slot];
  const lastRow = rows.at(-1), canSkip = !!ex.extra && !!active && !skipped && work.length === 0, canWait = !canSkip && !!onLater && !!active && !skipped;
  const openedRow = opened === null ? undefined : rows[opened];
  const nameOf = (r: (typeof rows)[number]) => (r.type === 'arbeid' ? `Sett ${r.number}` : LINE_NAME[r.type]);
  const amountUnit = `${FIELD[amountField].unit}${exercise.perSide ? ' per side' : ''}`;
  const kgName = kgUnit(exercise);
  const target = (r: (typeof rows)[number]) => !!proposal.orMore && r.type === 'arbeid' && !drafts[r.slot]?.reps && r.values.kg === (proposal.kgs?.[0] ?? proposal.kg);
  const heaviest = hasKg && !band && active === undefined && work.at(-1)?.kg !== null && work.at(-1)?.kg !== undefined && stepWeight(scale, work.at(-1)!.kg!, exercise.type === 'assistert' ? -1 : 1) === work.at(-1)!.kg;

  return (
    <>
      <main class="exercise" {...swipe}>
        {header}
        <div>
          <h1 class={exercise.name.length > 22 ? 'long' : undefined}><Name>{exercise.name}</Name></h1>
          {exercise.en && <p class="en">{exercise.en}</p>}
          <p class="soft body">Mål: {goalText({ ...goal, sets: ex.skipped ?? (Math.max(0, ex.plannedSets - sets.filter((s) => s.type === 'oppvarming').length) || goal.sets) }, exercise.type, exercise.perSide)}, skal kjennes {FEELS[exercise.id] ?? (session.phase === 'rolig' ? 'lett' : 'passe')}</p>
        </div>
        {showOther && (
          <section class="panel" aria-label="Alternativ øvelse">
            <p class="warn">{otherText}</p>
            {choices.length > 0 && !resting && choices.slice(0, 1).map((c) => <button key={c.id} class="wide" onClick={() => swapTo(c.id)}>Bytt til {c.name}</button>)}
            {choices.length === 0 && <p class="soft small">Ingen av alternativene passer her i dag. Hopp gjerne over øvelsen.</p>}
            {marked && !ex.pain && <button class="plain" onClick={() => clearPain(ex, true)}>Gjør ikke vondt lenger</button>}
          </section>
        )}
        <ExerciseArt id={exercise.id} name={exercise.name} hidden={hideArt || showOther || showStuck || showVariant} onOpen={() => setPanel('guide')} />
        <p class="cue"><span>{answer?.cue ?? exercise.cue}</span> <button class="text-link" onClick={() => setPanel('mer')}>{GEAR[exercise.id] && !answer ? GEAR[exercise.id]!.question : 'Les mer'}</button></p>
        {bandSafety(exercise) && <p class="small soft">{bandSafety(exercise)}</p>}
        <div class="facts small muted">
          {step && <p class="soft">{ex.path!.trying ? 'Nytt trinn' : stepNumber(pathOf(ex.path!.id), ex.path!.step, loc)} på «{pathOf(ex.path!.id).short}». Målet er {step.once ? 'én rep med god kontroll' : step.goalText}.{fresh ? ' Ta det rolig, og stopp mens du har litt igjen.' : ''}{barStep && <> <button class="text-link" onClick={() => setPanel('stang')}>Finner du ingen stang?</button></>}</p>}
          {care.map((t) => <p key={t.joint} class="soft"><b class="warn">Ta hensyn.</b> {t.joint[0]!.toUpperCase() + t.joint.slice(1)} belastes {t.grade}: {lower(t.tip)}</p>)}
          {!skipped && work.length > 0 && ex.pain && <p class="warn">Markert i dag: gjør vondt{inJoint(ex.pain.joint)}. {band ? 'Resten av settene har lettere strikk eller færre reps.' : hasKg ? 'Resten av settene er lettere.' : 'Ta det roligere, eller stopp.'}</p>}
          {history.last.length > 0 && <p class="soft">Sist, {dayText(history.lastAt!)}: {setsText(history.last, exercise)}{history.past?.find((p) => p.sets.length)?.tempo ? ', rolig tempo' : ''}</p>}
          {!skipped && work.length === 0 && !resting && !(fresh && !ex.pain) && <p class="why">{ex.pain ? (active?.values.kg === null && hasKg ? isFree(scale) ? 'Velg en lettere vekt du har, eller bytt øvelse.' : 'Det finnes ingen lettere vekt. Bytt gjerne øvelse.' : `Gjør vondt i dag: ${exercise.type === 'assistert' ? 'mer hjelp' : band ? 'lettere strikk eller færre reps' : hasKg ? 'lavere vekt' : 'ta det roligere'}.`) : proposal.rest ? band ? 'Gjør du den likevel, er forslaget lettere.' : 'Gjør du den likevel, er vekten lavere.' : proposal.reason.replaceAll(' %', '\u00a0%')}</p>}
          {work.length === 0 && !resting && light.length > 0 && <p class="soft">Lette sett først: {light.map((l) => `${kg(l.kg)}${exercise.type === 'assistert' ? ' hjelp' : ''} × ${l.reps}`).join(', ')}{loose && !light.some((l) => !setupFor(loc, exercise, l.kg)?.ok) && <>. <button class="text-link" onClick={() => setPanel('skiver')}>Vis skivene</button></>}</p>}
          {proposal.tempo && !resting && !skipped && active && <p class="why"><b>Rolig tempo:</b> 3 sekunder ned, hold i 1.</p>}
          {sorePast && !resting && <p class="warn">{hurtText(exercise.type, sorePast)}</p>}
          {history.note && <p class="soft">Notat fra sist: {history.note}</p>}
        </div>

        {skipped && (
          <section class="panel" aria-label="Hoppet over">
            <p class="warn">{sets.length ? 'Resten av settene er hoppet over' : 'Øvelsen er hoppet over'}.{ex.pain ? ` Gjør vondt${inJoint(ex.pain.joint)}.` : ''}</p>
            <p class="soft small">Settene du ikke gjorde, teller ikke mot deg i neste forslag.</p>
            <button class="plain" onClick={() => undoSkip(ex)}>Angre, og vis settene igjen</button>
          </section>
        )}
        {showVariant && (
          <section class="panel" aria-label="Tyngre variant">
            <p>{variant?.text ?? 'Velg gjerne en tyngre variant av øvelsen.'}</p>
            {variantReady ? <button onClick={() => swapTo(variantReady.id)}>Bytt til {variantReady.name}</button>
              : variant?.id && others.inSession.includes(variant.id) ? <p class="soft small">Den er alt med i økten i dag.</p>
                : <button onClick={() => setPanel('bytt')}>Bytt øvelse</button>}
            <button onClick={() => patchExercise(ex.id, { chose: 'fortsett' })}>Fortsett som nå</button>
          </section>
        )}
        {showStuck && (
          <section class="panel" aria-label="Øvelsen står stille">
            <p>Tre økter på rad uten flere reps. Hva vil du gjøre?</p>
            <button onClick={() => patchExercise(ex.id, { chose: 'fortsett' })}>Fortsett som nå</button>
            {!isFree(scale) && oneDown !== null && oneDown !== proposal.kg && <button onClick={() => { setDrafts({}); void patchExercise(ex.id, { chose: 'ned' }); }}>Gå til {loadText(exercise, oneDown)}, og bygg opp igjen</button>}
            <button onClick={() => setPanel('bytt')}>Bytt øvelse</button>
          </section>
        )}
        {ex.chose && work.length === 0 && <button class="plain small how" onClick={() => patchExercise(ex.id, { chose: null })}>Angre valget: {ex.chose === 'ned' ? 'ett steg ned' : 'fortsett som nå'}</button>}

        {!resting && <section class="sets" aria-label="Sett">
          {rows.map((r) => (r.done ? (<div key={r.slot} class={r.type === 'oppvarming' ? 'warm-done' : undefined}>
            <button class="item set-line" aria-label={`${nameOf(r)} fullført, ${setText(r.done, exercise)}. Trykk for å endre`} onClick={() => setOpened(r.slot)}>
              <span>{nameOf(r)}</span>
              <span class="nowrap">{setText(r.done, exercise)}{feelOf(r.done) ? <span class="muted">, {feelOf(r.done)}</span> : null}</span>
              <Icon name="hake" class="ok" />
            </button>
            {r.type === 'oppvarming' && <button class="text-link small" onClick={() => retypeSet(r.done!.id, 'arbeid')}>Det var et vanlig sett</button>}</div>
          ) : r === active ? (
            <div key={r.slot} class={`panel active-set${r.type === 'oppvarming' ? ' warm' : ''}`}>
              <div class="row between">
                <h2>{r.type === 'oppvarming' ? 'Oppvarming, lett vekt' : nameOf(r)}</h2>
                {bare && r.type !== 'oppvarming' && <button class="small bare" onClick={() => setKg(r, r.values.kg === 0 ? stepWeight(scale, 0, 1) : 0)}>{r.values.kg === 0 ? 'Bruk vekt' : 'Uten vekt'}</button>}
                {r.type !== 'oppvarming' && <button class="plain small" aria-label={`${TYPE_NAME[r.type]}. Trykk for å endre type`} onClick={() => setType(r, r.type === 'arbeid' ? 'oppvarming' : 'arbeid')}>{TYPE_NAME[r.type]}</button>}
              </div>
              {r.type === 'oppvarming' && <div class="row"><button class="small" onClick={() => setType(r, 'arbeid')}>Dette er et vanlig sett</button>{bare ? <button class="small bare" onClick={() => setKg(r, r.values.kg === 0 ? stepWeight(scale, 0, 1) : 0)}>{r.values.kg === 0 ? 'Bruk vekt' : 'Uten vekt'}</button> : <button class="plain small" onClick={() => setType(r, 'dropp')}>Dropsett</button>}</div>}
              {(hasKg ? (['kg', amountField] as Field[]) : [amountField]).map((field) => (
                <div key={field} class="adjuster">
                  <button class="step" aria-label={field === 'kg' ? band ? 'Lettere strikk' : 'Mindre vekt' : `Færre ${FIELD[field].name.toLowerCase()}`} onClick={() => nudge(r, field, -1)}>−</button>
                  <button class="number" aria-label={`${field === 'kg' ? band ? 'Strikk' : 'Vekt' : FIELD[field].name} i sett ${r.slot + 1}`} onClick={() => setEditing({ slot: r.slot, field })}>
                    <b>{r.values[field] === null ? '–' : field === 'kg' && band ? cap(bandName(r.values.kg!)) : field === 'kg' && bare && r.values.kg === 0 ? <span class="none">Uten vekt</span> : num(r.values[field]!)}</b> <small>{field === 'kg' ? band ? 'strikk' : bare && r.values.kg === 0 ? '' : kgName : `${amountUnit}${target(r) ? ' eller flere' : ''}`}</small>
                  </button>
                  <button class="step" aria-label={field === 'kg' ? band ? 'Tyngre strikk' : 'Mer vekt' : `Flere ${FIELD[field].name.toLowerCase()}`} onClick={() => nudge(r, field, 1)}>+</button>
                </div>
              ))}
              {exercise.type === 'tid' && <div class="timer">
                <button class="wide" onClick={() => timer(r)}>{held?.slot === r.slot ? 'Start klokken på nytt' : 'Start klokken'}</button>
                <button class="text-link small" onClick={() => setPanel('klar')}>{settings.readySec ?? READY_SEC} sekunder til å komme på plass</button>
              </div>}
              {hasKg && <Plates loc={loc} exercise={exercise} kg={r.values.kg} from={before} onPick={(n) => setDrafts({ ...drafts, [r.slot]: { ...drafts[r.slot], kg: n } })} />}
            </div>
          ) : (
            <div key={r.slot} class="item set-line muted"><span>{nameOf(r)}</span><span class="nowrap">{r.values.kg === null && hasKg ? '' : setText({ ...r.values, kg: hasKg ? r.values.kg : null }, exercise)}{target(r) ? ' eller flere' : ''}</span></div>
          )))}
          <div class="row">
            <button class="plain small" onClick={() => patchExercise(ex.id, { plannedSets: slots + 1 })}>+ Sett</button>
            <button class="plain small" disabled={!lastRow || !!lastRow.done} onClick={() => patchExercise(ex.id, { plannedSets: slots - 1 })}>− Sett</button>
            <button class="plain small push" onClick={() => db.settings.update('app', { hideArt: !hideArt, updatedAt: Date.now() })}>{hideArt ? 'Vis bilder' : 'Skjul bilder'}</button>
          </div>
        </section>}
      </main>
      <div class="foot last close">
        {mini}
        <p class="next-line soft">{next.line}</p>
        <div class={`actions tight${canWait || canSkip ? ' four' : ''}`}>
          {canSkip && <button class="plain" onClick={next.onClick}>Hopp over</button>}
          {canWait && <button class="plain" aria-label="Opptatt, ta senere" onClick={onLater}>Opptatt,<br />ta senere</button>}
          <button class="plain" onClick={() => setPanel('bytt')}>Bytt øvelse</button>
          <button class="plain" onClick={() => setPanel('notat')}>{ex.note ? 'Notat ✓' : 'Notat'}</button>
          <button class="plain warn" onClick={() => setPanel('smerte')}>Gjør vondt</button>
        </div>
        {resting ? (
          <>
            {choices[0] ? <button class="primary" onClick={() => swapTo(choices[0]!.id)}>Bytt til {choices[0].name}</button> : sore?.rest ? <button class="primary" onClick={async () => { await skipExercise(ex); next.onClick(); }}>Hopp over øvelsen</button> : <button class="primary" onClick={next.onClick}>{next.action}</button>}
            <button class="plain" onClick={() => setAnyway(true)}>Gjør øvelsen likevel</button>
          </>
        ) : active
          ? <button class="primary" onClick={() => complete(active)}>Fullfør {active.type === 'arbeid' ? `sett ${active.number}` : LINE_NAME[active.type].toLowerCase()}</button>
          : <button class="primary" onClick={next.onClick}>{next.action}</button>}
        {!active && !resting && (next.skip || next.extra) && <div class="actions">{next.extra && <button class="plain" onClick={next.extra.onClick}>{next.extra.action}</button>}{next.skip && <button class="plain" onClick={next.skip.onClick}>{next.skip.action}</button>}</div>}
      </div>

      {openedRow?.done && (
        <SetSheet title={nameOf(openedRow)} set={openedRow.done} phase={session.phase} type={exercise.type} max={ceiling(scale, openedRow.done.kg, goal.max)} stop={hurting ? 'vondt' : session.light || session.easyWeek ? 'lett' : ex.tempo ? 'tempo' : isSplit(scale, work) ? 'hopp' : heaviest ? 'tyngst' : null} load={hasKg || openedRow.done.kg !== null ? { name: exercise.equipment === 'strikk' ? 'Strikk' : 'Vekt', text: loadText(exercise, openedRow.done.kg ?? 1) } : null}
          amount={{ field: amountField, name: FIELD[amountField].name, unit: amountUnit }}
          onEdit={(field) => setEditing({ slot: openedRow.slot, field })} onFeel={(feel) => patchSet(openedRow.done!.id, { feel })} onType={(type) => { setOpened(null); void retypeSet(openedRow.done!.id, type); }} onRemove={() => undo(openedRow.done!)} removeText="Angre settet" onClose={() => setOpened(null)} />
      )}
      {(panel === 'guide' || panel === 'mer') && <GuideSheet exercise={exercise} place={loc.id} full={panel === 'mer'} onImages={() => setPanel('bilder')} onClose={() => setPanel(null)} />}
      {panel === 'bilder' && <ImageSheet id={exercise.id} name={exercise.name} onClose={() => setPanel(null)} />}
      {panel === 'skiver' && firstKg !== null && <PlateSteps loc={loc} exercise={exercise} onClose={() => setPanel(null)} sets={[...light.map((l) => ({ name: `Lett sett: ${num(l.kg)} kg × ${l.reps}`, kg: l.kg })), { name: `Sett 1: ${num(firstKg)} kg`, kg: firstKg }]} />}
      {panel === 'klar' && (
        <Sheet title="Tid til å komme på plass" onClose={() => setPanel(null)}>
          <div class="segments" role="group" aria-label="Sekunder før klokken teller">{READY_CHOICES.map((s) => <button key={s} aria-pressed={s === (settings.readySec ?? READY_SEC)} onClick={async () => { await db.settings.update('app', { readySec: s, updatedAt: Date.now() }); setPanel(null); }}>{s} sek</button>)}</div>
          <p class="small muted">Gjelder alle øvelser på tid, og kan også endres under Mer.</p>
        </Sheet>
      )}
      {panel === 'stang' && (
        <Sheet title="Ingen stang på senteret?" onClose={() => setPanel(null)}>
          <p>Da gjør du assistert pull-up i dag, og veien fortsetter med mindre og mindre hjelp. Finner du en stang senere, kan du slå den på igjen under «Trinn for trinn».</p>
          <button class="main-button" onClick={async () => { setPanel(null); await noBarToday(session, ex); }}>Fortsett med assistert pull-up</button>
          <button class="plain wide" onClick={() => setPanel(null)}>Avbryt</button>
        </Sheet>
      )}
      {panel === 'notat' && (
        <Sheet title="Notat til neste gang" onClose={() => setPanel(null)}>
          <NoteField quiet label="Notat" rows={4} value={ex.note} onSave={(note) => patchExercise(ex.id, { note })} />
        </Sheet>
      )}
      {editing && edited && (editing.field === 'kg'
        ? <LoadPad key={`${editing.slot}kg`} exercise={exercise} scale={scale} value={edited.values.kg} onSave={save} onClose={() => setEditing(null)}
          plates={(n, pick) => <Plates loc={loc} exercise={exercise} kg={n} onPick={pick} />} onStep={'step' in scale ? (s) => void setStep(loc.id, exercise.id, s) : undefined} />
        : <Keypad key={`${editing.slot}${editing.field}`} title={FIELD[editing.field].name} unit={FIELD[editing.field].unit} decimals={false}
          value={edited.values[editing.field]} scale={{ step: FIELD[editing.field].step }} onSave={save} onClose={() => setEditing(null)} />
      )}
      {panel === 'smerte' && <PainSheet ex={ex} marked={marked} left={!!active} begun={sets.length > 0} onClose={() => setPanel(null)} onSwap={() => setPanel('bytt')} />}
      {panel === 'bytt' && (
        <ExercisePicker title="Bytt øvelse i dag" place={loc.id} current={exercise} fits={fits} first={hurting || sore ? (free ? choices : gentle).map((c) => c.id) : undefined} onClose={() => setPanel(null)}
          onPick={async (id) => { setPanel(null); await swapTo(id); }} />
      )}
    </>
  );
}
