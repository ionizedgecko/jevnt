import type { Answers, Cardio, Exercise, Form, Joint, Location, Phase, RoutinePart, Session, SessionExercise, SetRow, SetType, Settings, Targets, TemplateExercise, WorkoutTemplate } from '../types';
import type { Table } from 'dexie';
import { readinessOf, setsToday } from '../logic/form';
import { adjustRest } from '../logic/rest';
import { dateKey } from '../logic/week';
import { doNow, exerciseDone, type Item, moveBy, takeLater } from '../logic/order';
import { goalFor, isBonus, isStrength, nextIndex, phaseOf, undoLeft, workDone } from '../logic/plan';
import { EXERCISES } from '../data/exercises';
import { EXTRAS, extraOf, INSTEAD, LONG, STEADY } from '../data/extras';
import { extrasAt, longStop, pickExtras, standardExtras, trueName } from '../logic/extras';
import { muchOn } from '../logic/joints';
import { expand, keepSteps } from '../logic/paths';
import { pathTargets } from '../data/paths';
import { PROGRAMS, SHORT_REST_MAX, SHORT_SETS } from '../data/programs';
import { EASY_LEAST, exercisesDone, isSmall, pickSize, type Size, type SizeChoice, SMALL_REST } from '../logic/size';
import { closeCardio, hasCardio } from '../logic/cardio';
import { easySets, easyWeekLeft } from '../logic/periods';
import { currentPeriod, withFocus } from './periods';
import { db, row } from './db';
import { syncPaths, triesNow } from './paths';
import { exerciseHistory } from './history';

export async function activeSession(): Promise<Session | undefined> {
  return db.sessions.where('status').equals('aktiv').first();
}

export async function sessionExercises(sessionId: string): Promise<SessionExercise[]> {
  return db.sessionExercises.where('sessionId').equals(sessionId).sortBy('order');
}

/** Øvelsene i programmet. Ekstra fokus fra oppsettet venter til rolig start er over. */
export const itemsOf = async (workoutId: string, phase: Phase): Promise<TemplateExercise[]> =>
  (await db.templateExercises.where('workoutId').equals(workoutId).sortBy('order')).filter((t) => phase === 'styrke' || !t.afterEasy);

/** Øvelsene i størrelsen, eller bare dem jeg har valgt (`only`). Trinnet fra «Trinn for trinn» er alltid med i Liten og Middels. */
export async function sizedItems(workoutId: string, phase: Phase, size: Size, settings: Settings, only?: string[]): Promise<TemplateExercise[]> {
  const all = await itemsOf(workoutId, phase);
  if (only) return all.filter((t) => only.includes(t.id));
  if (!isSmall(size)) return all;
  const pool = size === 'liten' ? all.filter((t) => !t.afterEasy) : all, picked = keepSteps(pickSize(all, size), pool, settings.paths);
  // Et ekstra sett for fokus er heller ikke med i Liten.
  return all.filter((t) => picked.includes(t)).map((t) => (size === 'liten' && t.sets > 3 ? { ...t, sets: 3 } : t));
}
/** Hviletiden jeg får foreslått. Liten og Middels har høyst 90 sekunder, med mindre jeg har valgt noe annet der. */
export const restIn = (loc: Pick<Location, 'rest' | 'restSmall'>, exerciseId: string, program: number, small: boolean): number => (small ? loc.restSmall?.[exerciseId] ?? Math.min(SMALL_REST, loc.rest?.[exerciseId] ?? program) : loc.rest?.[exerciseId] ?? program);
/** Størrelsen for i dag, eller fra nå av på alle stedene. */
export const setSize = (size: SizeChoice, onlyToday: boolean) => db.settings.update('app', { ...(onlyToday ? { sizeToday: { size, date: dateKey(Date.now()) } } : { size, sizeToday: null }), updatedAt: Date.now() });

/** «Lang» bare for i dag, med kondisjonen jeg valgte. */
export const setLong = (cardio?: { minutes: number; activity: string }) => db.settings.update('app', { sizeToday: { size: 'lang', date: dateKey(Date.now()), ...(cardio ? { cardio } : {}) }, updatedAt: Date.now() });

/** De to ekstra øvelsene i «Lang økt», og alle jeg kan velge mellom. I rolig start har de to lette sett. */
export function longExtras(w: Pick<WorkoutTemplate, 'id'>, items: Pick<TemplateExercise, 'exerciseId'>[], loc: Location, exercises: Exercise[], profile?: Pick<Answers, 'joints' | 'avoid'>) {
  const taken = items.map((t) => t.exerciseId);
  const pool = extrasAt(EXTRAS.map((e) => e.exerciseId), exercises, loc, INSTEAD).filter((id) => !taken.includes(id) && !profile?.avoid?.includes(id));
  const joints = profile?.joints ?? [], chosen = loc.extras?.[w.id], ids = pickExtras({ chosen, standard: standardExtras(LONG[w.id] ?? [], pool, exercises, joints), pool, taken, load: (id) => muchOn(id, joints).length });
  return { ids, pool, own: !!chosen, rows: ids.map((id, n): TemplateExercise => ({ ...row(`${w.id}-lang-${n}`), workoutId: w.id, order: items.length + n, ...extraOf(id)! })) };
}
/** Husker valget for denne økten på dette stedet. Null henter tilbake standarden. */
export async function setExtras(locationId: string, workoutId: string, ids: string[] | null): Promise<void> {
  await db.locations.where('id').equals(locationId).modify((l) => {
    const { [workoutId]: _old, ...rest } = l.extras ?? {};
    l.extras = ids ? { ...rest, [workoutId]: ids } : rest;
    l.updatedAt = Date.now();
  });
}

/** Trinnene fra «Trinn for trinn» slik de blir i økten. `off`: bare trinnet jeg er på, uten noe nytt. */
export const withSteps = async (items: TemplateExercise[], settings: Settings, off: boolean): Promise<TemplateExercise[]> => (settings.paths?.length ? expand(items, settings.paths, off ? {} : await triesNow(settings.paths), off) : items);

/** Starter en økt. Finnes det allerede en uferdig økt, brukes den. `workoutId` null gir en tom økt. `only` er radene jeg valgte i «Bare noen øvelser». En lang økt er bare lang når de ekstra øvelsene blir med. Ellers blir den vanlig. */
export async function startSession(locationId: string, workoutId: string | null, size: Size = 'full', cardio?: Cardio, only?: string[]): Promise<Session> {
  return db.transaction('rw', [db.sessions, db.sessionExercises, db.settings, db.workoutTemplates, db.templateExercises, db.trainingBlocks, db.locations, db.sets, db.exercises, db.routineSteps], async () => {
    const existing = await activeSession();
    if (existing) return existing;
    const settings = (await db.settings.get('app'))!;
    const all = await db.sessions.toArray();
    const now = Date.now();
    const phase: Phase = phaseOf(all, settings);
    const workout = workoutId ? await db.workoutTemplates.get(workoutId) : undefined;
    const { block, focus } = await currentPeriod(all);
    const form = formToday(settings), small = !workout ? undefined : only ? 'liten' : isSmall(size) ? size : undefined;
    const easyWeek = easyWeekLeft(settings.easyWeek, all) > 0, loc = (await db.locations.get(locationId))!;
    const usual = workout ? await withSteps(await withFocus(await sizedItems(workout.id, phase, size, settings, only), locationId, focus), settings, phase === 'rolig' || easyWeek || readinessOf(form) === 'dårlig') : [];
    const extras = workout && size === 'lang' && !only ? longExtras(workout, usual, loc, await db.exercises.toArray(), settings.profile).rows : [];
    const long = extras.length > 0 && longStop({ poor: readinessOf(form) === 'dårlig', easyWeek, extras: extras.length }) === null;
    const session: Session = {
      ...row(), locationId, workoutId: workout?.id ?? null, name: `${workout?.name ?? 'Egen økt'}${long ? ' (lang)' : ''}`,
      startedAt: now, endedAt: null, status: 'aktiv', phase, bonus: isBonus(all, now, settings.weeklyGoal),
      short: false, light: readinessOf(form) === 'dårlig', blockId: block?.id ?? null, rating: null, note: '', currentIndex: 0, restEndsAt: null,
      ...(form ? { form } : {}), ...(easyWeek ? { easyWeek } : {}), ...(small ? { size: small, ...(only ? { picked: true } : {}) } : {}), ...(long ? { long, ...(cardio ? { cardio } : {}) } : {}),
    };
    await db.sessions.add(session);
    if (workout) {
      const items = long ? [...usual, ...extras] : usual;
      await db.sessionExercises.bulkAdd(await Promise.all(items.map((t, order) => withPrior(session, newExercise(session, t.exerciseId, order, { ...t, restSec: restIn(loc, t.exerciseId, t.restSec, !!small) }, order >= usual.length)))));
    }
    return session;
  });
}

/** Dagsformen jeg har oppgitt i dag, eller null. */
export function formToday(s: Settings): Form | null {
  if (s.form?.date !== dateKey(Date.now())) return null;
  const { date: _date, ...form } = s.form;
  return form;
}

export async function setForm(form: Form | null): Promise<void> {
  await db.settings.update('app', { form: form && { ...form, date: dateKey(Date.now()) }, updatedAt: Date.now() });
}

const DEFAULT_TARGETS: Targets = { sets: 3, min: 6, max: 10, easySets: 2, easyMin: 10, easyMax: 10, restSec: 120 };

/** Forrige gang hentes når øvelsen legges i økten, og endres ikke mens økten pågår. */
async function withPrior(session: Session, e: SessionExercise): Promise<SessionExercise> {
  const exercise = await db.exercises.get(e.exerciseId);
  if (!exercise) return e;
  const prior = await exerciseHistory(session, exercise);
  return { ...e, prior, marked: prior.pain };
}

export function newExercise(session: Session, exerciseId: string, order: number, t: Targets & Pick<TemplateExercise, 'on'> = DEFAULT_TARGETS, extra = false): SessionExercise {
  const targets: Targets = {
    sets: t.sets, min: t.min, max: t.max, easySets: t.easySets, easyMin: t.easyMin, easyMax: t.easyMax, restSec: session.short ? Math.min(SHORT_REST_MAX, t.restSec) : t.restSec, ...(t.slow ? { slow: true } : {}),
  };
  const sets = goalFor(targets, session.phase).sets;
  return { ...row(), sessionId: session.id, exerciseId, order, note: '', pain: null, targets, plannedSets: setsToday(session.short ? Math.min(SHORT_SETS, sets) : session.easyWeek ? easySets(sets) : sets, readinessOf(session.form)), ...(extra ? { extra } : {}), ...(t.on ? { path: t.on } : {}) };
}

export async function patchSession(id: string, patch: Partial<Session>): Promise<void> {
  await db.sessions.update(id, { ...patch, updatedAt: Date.now() });
}

export async function patchExercise(id: string, patch: Partial<SessionExercise>): Promise<void> {
  await db.sessionExercises.update(id, { ...patch, updatedAt: Date.now() });
}

export type SetValues = Pick<SetRow, 'kg' | 'reps' | 'meters' | 'seconds'>;

/** Et oppvarmingssett kommer i tillegg til arbeidssettene, så det tar aldri plassen til et av dem. */
async function addPlanned(exId: string, by: 1 | -1): Promise<void> {
  await db.sessionExercises.where('id').equals(exId).modify((e) => { e.plannedSets = Math.max(0, e.plannedSets + by); e.updatedAt = Date.now(); });
}

/** Lagrer settet og hviletiden i samme transaksjon. `slot` er raden i listen, så et dobbelttrykk ikke gir to sett. */
export async function completeSet(session: Session, ex: SessionExercise, slot: number, type: SetType, values: SetValues): Promise<void> {
  await db.transaction('rw', db.sets, db.sessions, db.sessionExercises, async () => {
    const now = Date.now();
    const id = `${ex.id}:${slot}`;
    if (await db.sets.get(id)) return;
    await db.sets.add({
      ...row(id), sessionId: session.id, sessionExerciseId: ex.id, exerciseId: ex.exerciseId, locationId: session.locationId,
      order: slot, type, ...values, rir: null, feel: null, completedAt: now,
    });
    if (type === 'oppvarming') await addPlanned(ex.id, 1);
    await patchSession(session.id, { restEndsAt: type === 'oppvarming' ? null : now + ex.targets.restSec * 1000, ...(session.hold ? { hold: null } : {}) });
  });
}

/** Hviletiden i programmet, eller null når øvelsen ikke er med der. */
export async function programRest(locationId: string, exerciseId: string): Promise<number | null> {
  const loc = await db.locations.get(locationId);
  const workouts = loc ? await db.workoutTemplates.where('programId').equals(loc.programId).primaryKeys() : [];
  return (await db.templateExercises.where('workoutId').anyOf(workouts).filter((t) => t.exerciseId === exerciseId).first())?.restSec ?? extraOf(exerciseId)?.restSec ?? null;
}

/** Egen hviletid for én øvelse på ett sted. Null henter tilbake standarden. */
export async function setRest(locationId: string, exerciseId: string, sec: number | null): Promise<void> {
  await db.locations.where('id').equals(locationId).modify((l) => {
    const { [exerciseId]: _old, ...rest } = l.rest ?? {};
    l.rest = sec === null ? rest : { ...rest, [exerciseId]: sec };
    l.updatedAt = Date.now();
  });
}

/** Egen hviletid i Liten og Middels, så pausene i Full ikke endres. */
async function setRestSmall(locationId: string, exerciseId: string, sec: number | null): Promise<void> {
  await db.locations.where('id').equals(locationId).modify((l) => {
    const { [exerciseId]: _old, ...rest } = l.restSmall ?? {};
    l.restSmall = sec === null ? rest : { ...rest, [exerciseId]: sec };
    l.updatedAt = Date.now();
  });
}

/** Endrer hviletiden mens jeg hviler. Gjelder også pausen som går, og resten av settene i dag. */
export async function setRestNow(session: Session, ex: SessionExercise, sec: number, standard: boolean): Promise<void> {
  await db.transaction('rw', db.sessions, db.sessionExercises, db.locations, async () => {
    const [s, e] = await Promise.all([db.sessions.get(session.id), db.sessionExercises.get(ex.id)]);
    if (!s || !e || s.status !== 'aktiv') return;
    // Pausene i en kort økt er kortere enn ellers, og skal ikke huskes for de vanlige øktene.
    if (!s.short) await (s.size ? setRestSmall : setRest)(s.locationId, e.exerciseId, standard ? null : sec);
    await patchExercise(e.id, { targets: { ...e.targets, restSec: sec } });
    const now = Date.now();
    if (s.restEndsAt && s.restEndsAt > now) await patchSession(s.id, { restEndsAt: adjustRest(s.restEndsAt, now, sec - e.targets.restSec) });
  });
}

/** Vektsteg for én øvelse på ett sted. */
export async function setStep(locationId: string, exerciseId: string, step: number): Promise<void> {
  await db.locations.where('id').equals(locationId).modify((l) => { l.steps[exerciseId] = step; l.updatedAt = Date.now(); });
}

/** Svaret på for eksempel «Har du stropp?». Gjelder stedet, og alle øvelser som bruker det samme. */
export async function setGear(locationId: string, gear: string, answer: string): Promise<void> {
  await db.locations.where('id').equals(locationId).modify((l) => { l.gear = { ...l.gear, [gear]: answer }; l.updatedAt = Date.now(); });
}

/** Hva stangen veier for én øvelse på ett sted. */
export async function setBar(locationId: string, exerciseId: string, kg: number): Promise<void> {
  await db.locations.where('id').equals(locationId).modify((l) => { l.bars = { ...l.bars, [exerciseId]: kg }; l.updatedAt = Date.now(); });
}

export async function patchSet(id: string, patch: Partial<SetRow>): Promise<void> {
  await db.sets.update(id, { ...patch, updatedAt: Date.now() });
}

/** Angrer ett sett. Raden blir stående som ikke utført. */
export async function undoSet(id: string): Promise<void> {
  await db.transaction('rw', db.sets, db.sessionExercises, async () => {
    const s = await db.sets.get(id);
    if (!s) return;
    await db.sets.delete(id);
    if (s.type === 'oppvarming') await addPlanned(s.sessionExerciseId, -1);
  });
}
/** Retter typen på et fullført sett i økten som pågår. */
export async function retypeSet(id: string, type: SetType): Promise<void> {
  await db.transaction('rw', db.sets, db.sessionExercises, async () => {
    const s = await db.sets.get(id);
    if (!s || s.type === type) return;
    await patchSet(id, { type, ...(type === 'arbeid' ? {} : { feel: null }) });
    if (s.type === 'oppvarming') await addPlanned(s.sessionExerciseId, -1);
    if (type === 'oppvarming') await addPlanned(s.sessionExerciseId, 1);
  });
}

const restTables = () => [db.sessionExercises, db.locations, db.workoutTemplates, db.templateExercises, db.sessions, db.sets, db.exercises, db.trainingBlocks];
export async function restFor(locationId: string, exerciseId: string, other: number, small = false): Promise<number> {
  return restIn((await db.locations.get(locationId)) ?? {}, exerciseId, await programRest(locationId, exerciseId) ?? other, small);
}

const BANDED = new Set(EXERCISES.filter((e) => e.equipment === 'strikk').map((e) => e.id));
type Range = Pick<Targets, 'min' | 'max' | 'easyMin' | 'easyMax'>;
const RANGE: Record<Exercise['type'], Range> = {
  vekt: { min: 8, max: 12, easyMin: 10, easyMax: 10 }, assistert: { min: 6, max: 10, easyMin: 6, easyMax: 8 }, kroppsvekt: { min: 8, max: 12, easyMin: 8, easyMax: 12 },
  distanse: { min: 20, max: 30, easyMin: 20, easyMax: 20 }, tid: { min: 20, max: 30, easyMin: 20, easyMax: 30 },
};
/**
 * Målet øvelsen selv har når jeg bytter eller legger den til i økten: fra programmet på stedet, ellers fra standardprogrammene, ellers et vanlig mål for typen.
 * Repsene til øvelsen den erstatter, følger aldri med. Antall sett følger plassen i økten (`slot`).
 */
export async function ownTargets(locationId: string, exerciseId: string, slot: Targets, extra = false): Promise<Targets> {
  const own = pathTargets(exerciseId) ?? (extra || STEADY.has(exerciseId) ? extraOf(exerciseId) : undefined);
  if (own) return own;
  const loc = await db.locations.get(locationId), workouts = loc ? await db.workoutTemplates.where('programId').equals(loc.programId).primaryKeys() : [];
  const mine = (await db.templateExercises.where('workoutId').anyOf(workouts).toArray()).filter((t) => t.exerciseId === exerciseId);
  const row = mine.length ? (await withFocus(mine.slice(0, 1), locationId, (await currentPeriod(await db.sessions.toArray())).focus))[0] : undefined;
  const standard = [...PROGRAMS].sort((a, b) => Number(b.locationId === locationId) - Number(a.locationId === locationId)).flatMap((p) => p.workouts.flatMap((w) => w.items)).find((t) => t.exerciseId === exerciseId);
  const type = (await db.exercises.get(exerciseId))?.type ?? 'vekt';
  const from: Range & Pick<Targets, 'slow'> = row ?? standard ?? extraOf(exerciseId) ?? (BANDED.has(exerciseId) ? { min: 10, max: 15, easyMin: 10, easyMax: 15 } : RANGE[type]);
  return { sets: slot.sets, easySets: slot.easySets, restSec: slot.restSec, min: from.min, max: from.max, easyMin: from.easyMin, easyMax: from.easyMax, ...(from.slow ? { slow: true } : {}) };
}

export async function addExercise(session: Session, exerciseId: string): Promise<number> {
  return db.transaction('rw', restTables(), async () => {
    const list = await sessionExercises(session.id);
    await db.sessionExercises.add(await withPrior(session, newExercise(session, exerciseId, list.length, { ...await ownTargets(session.locationId, exerciseId, DEFAULT_TARGETS), restSec: await restFor(session.locationId, exerciseId, DEFAULT_TARGETS.restSec, !!session.size) })));
    return list.length;
  });
}

/** «Ta én til»: øvelsene i dagens økt som ikke er med ennå, slik de står i programmet. */
export async function restOfWorkout(session: Session): Promise<TemplateExercise[]> {
  if (!session.workoutId) return [];
  const [exs, settings] = await Promise.all([sessionExercises(session.id), db.settings.get('app')]), taken = new Set(exs.map((e) => e.exerciseId));
  const all = (await itemsOf(session.workoutId, session.phase)).filter((t) => !taken.has(t.exerciseId) && !(session.size && !session.picked && t.afterEasy));
  return withSteps(await withFocus(all, session.locationId, (await currentPeriod(await db.sessions.toArray())).focus), settings!, true);
}
export async function addFromProgram(session: Session, t: TemplateExercise): Promise<void> {
  await db.transaction('rw', restTables(), async () => {
    const list = await sessionExercises(session.id), loc = (await db.locations.get(session.locationId))!;
    if (list.some((e) => e.exerciseId === t.exerciseId)) return;
    await db.sessionExercises.add(await withPrior(session, newExercise(session, t.exerciseId, list.length, { ...t, restSec: restIn(loc, t.exerciseId, t.restSec, !!session.size) })));
    await patchSession(session.id, { part: 'styrke', restEndsAt: null, currentIndex: list.length });
  });
}

/** Bytter øvelse i dag. Er det alt gjort sett, blir de stående, og den nye øvelsen legges rett etter. */
export async function swapExercise(session: Session, old: SessionExercise, exerciseId: string): Promise<number> {
  return db.transaction('rw', restTables(), async () => {
    const list = await sessionExercises(session.id);
    const at = list.findIndex((e) => e.id === old.id);
    const ex = list[at] ?? old;
    const done = await db.sets.where('sessionExerciseId').equals(ex.id).toArray();
    const fresh = await withPrior(session, newExercise(session, exerciseId, at, { ...await ownTargets(session.locationId, exerciseId, ex.targets, ex.extra), restSec: await restFor(session.locationId, exerciseId, ex.targets.restSec, !!session.size) }, !!ex.extra));
    if (done.length === 0) {
      // Smertemarkeringen gjelder den gamle øvelsen, og må bevares selv om den ikke ble gjort.
      if (!ex.pain && !ex.clearedAt) {
        await patchExercise(ex.id, { exerciseId, note: '', targets: fresh.targets, ...(ex.extra ? { plannedSets: fresh.plannedSets } : {}), prior: fresh.prior, marked: fresh.marked, chose: null, path: undefined });
        return at;
      }
      await patchExercise(ex.id, { plannedSets: 0 });
    } else {
      const work = done.filter((s) => s.type === 'arbeid').length;
      fresh.plannedSets = Math.max(1, (ex.skipped ?? ex.plannedSets) - work);
      await patchExercise(ex.id, { plannedSets: Math.max(...done.map((s) => s.order)) + 1 });
    }
    const order = [...list.slice(0, at + 1), fresh, ...list.slice(at + 1)];
    await db.sessionExercises.bulkPut(order.map((e, i) => (e.id === ex.id ? null : { ...e, order: i })).filter((e) => e !== null));
    await patchExercise(ex.id, { order: at });
    return at + 1;
  });
}

/** Endrer rekkefølgen i dagens økt. Settene følger øvelsen, og programmet røres ikke. `show` er øvelsen som skal vises etterpå. */
async function reorder(sessionId: string, change: (items: Item[], current: string | undefined) => { ids: string[]; show: string | undefined } | null): Promise<void> {
  await db.transaction('rw', db.sessionExercises, db.sets, db.sessions, async () => {
    const [session, list, sets] = await Promise.all([db.sessions.get(sessionId), sessionExercises(sessionId), db.sets.where('sessionId').equals(sessionId).toArray()]);
    if (session?.status !== 'aktiv') return;
    const items = list.map((e) => ({ id: e.id, done: exerciseDone(e, sets.filter((s) => s.sessionExerciseId === e.id).length) }));
    const next = change(items, list[Math.min(session.currentIndex, list.length - 1)]?.id);
    if (!next) return;
    for (const e of list) { const order = next.ids.indexOf(e.id); if (order !== e.order) await patchExercise(e.id, { order }); }
    const at = next.show === undefined ? -1 : next.ids.indexOf(next.show);
    if (at >= 0 && at !== session.currentIndex) await patchSession(sessionId, { currentIndex: at });
  });
}
/** Én plass opp eller ned. Øvelsen jeg holder på med, vises fortsatt. */
export const moveExercise = (sessionId: string, id: string, by: 1 | -1) => reorder(sessionId, (items, current) => ({ ids: moveBy(items, id, by), show: current }));
export const doExerciseNow = (sessionId: string, id: string) => reorder(sessionId, (items, current) => ({ ids: doNow(items, current, id), show: id }));
export const takeExerciseLater = (sessionId: string, id: string) => reorder(sessionId, (items) => { const x = takeLater(items, id); return x && { ids: x.ids, show: x.next }; });

/** Fjerner en øvelse fra dagens økt. Øvelser med fullførte sett fjernes ikke. */
export async function removeExercise(ex: SessionExercise): Promise<boolean> {
  return db.transaction('rw', db.sessionExercises, db.sets, db.sessions, async () => {
    if (await db.sets.where('sessionExerciseId').equals(ex.id).count()) return false;
    const [session, old] = await Promise.all([db.sessions.get(ex.sessionId), sessionExercises(ex.sessionId)]);
    await db.sessionExercises.delete(ex.id);
    const list = old.filter((e) => e.id !== ex.id);
    await db.sessionExercises.bulkPut(list.map((e, i) => ({ ...e, order: i })));
    // Øvelsen jeg holder på med, vises fortsatt når en øvelse før den fjernes.
    if (session && old.findIndex((e) => e.id === ex.id) < session.currentIndex) await patchSession(session.id, { currentIndex: session.currentIndex - 1 });
    return true;
  });
}

export async function setPain(ex: SessionExercise, joint: Joint | null): Promise<void> {
  await patchExercise(ex.id, { pain: { joint, at: ex.pain?.at ?? Date.now() }, clearedAt: null });
}
/** Markerer og hopper over settene som er igjen. De regnes ikke som planlagt lenger. */
export async function skipRest(ex: SessionExercise, joint: Joint | null): Promise<void> {
  await db.transaction('rw', db.sessionExercises, db.sets, async () => {
    const done = await db.sets.where('sessionExerciseId').equals(ex.id).toArray();
    await setPain(ex, joint);
    await patchExercise(ex.id, { skipped: ex.skipped ?? ex.plannedSets, plannedSets: Math.max(0, ...done.map((s) => s.order + 1)) });
  });
}
/** Hopper over en øvelse jeg ikke har begynt på, uten å merke den med «Gjør vondt». Gjelder bare denne økten. */
export const skipExercise = (ex: SessionExercise) => patchExercise(ex.id, { skipped: ex.skipped ?? ex.plannedSets, plannedSets: 0 });
/** Henter tilbake settene jeg hoppet over. */
const unskip = (ex: SessionExercise): Partial<SessionExercise> => (ex.skipped == null ? {} : { skipped: null, plannedSets: Math.max(ex.skipped, ex.plannedSets) });
export async function undoSkip(ex: SessionExercise): Promise<void> {
  await patchExercise(ex.id, unskip(ex));
}
/** Fjerner markeringen, både den fra i dag og den fra en tidligere økt. */
export async function clearPain(ex: SessionExercise, marked: boolean): Promise<void> {
  await patchExercise(ex.id, { pain: null, clearedAt: marked ? Date.now() : null, ...unskip(ex) });
}

export async function markRoutine(sessionId: string, part: RoutinePart, name: string, status: 'fullført' | 'hoppet over' | null): Promise<void> {
  const id = `${sessionId}:${part}`;
  if (status === null) await db.routineSteps.delete(id);
  else await db.routineSteps.put({ ...row(id), sessionId, part, name, status });
}

/** Tall for en økt som pågår: det som er gjort, og det som er planlagt. */
export async function sessionProgress(session: Session) {
  const [exs, sets, steps] = await Promise.all([
    sessionExercises(session.id), db.sets.where('sessionId').equals(session.id).toArray(), db.routineSteps.where('sessionId').equals(session.id).toArray(),
  ]);
  const moves = new Set(steps.filter((s) => s.key && s.status === 'fullført').map((s) => s.name)).size;
  return { session, strength: isStrength(session), ...workDone(exs, sets), sets: sets.length, moves, anything: sets.length > 0 || moves > 0 || (!!session.cardio && hasCardio(session.cardio, Date.now())) };
}
export type SessionProgress = Awaited<ReturnType<typeof sessionProgress>>;

/** Fullfører økten og flytter A/B-rekken. Bonusøkter flytter også rekken. Med `counts` false endres verken rekke, ukemål eller periode. */
export async function finishSession(id: string, counts = true): Promise<void> {
  await closeSession(id, counts);
  // Økten er alt lagret. Veiene regnes ut etterpå uten å holde igjen skjermen, og også når appen åpnes.
  void syncPaths(id).catch((e: unknown) => console.error(e));
}
/** Øktene med navnet slik det skal vises. «(lang)» vises bare når de ekstra øvelsene ble gjort. Endrer ingenting som er lagret. */
export async function withTrueNames(list: Session[]): Promise<Session[]> {
  const long = list.filter((s) => s.long).map((s) => s.id);
  if (!long.length) return list;
  const [exs, sets] = await Promise.all([db.sessionExercises.where('sessionId').anyOf(long).toArray(), db.sets.where('sessionId').anyOf(long).toArray()]);
  return list.map((s) => (s.long ? { ...s, name: trueName(s.name, exs.filter((e) => e.sessionId === s.id), sets) } : s));
}
/** Færre enn tre øvelser gjort? Styrer bare om rolig start går videre. */
export async function fewIn(id: string): Promise<boolean> {
  const [exs, sets] = await Promise.all([db.sessionExercises.where('sessionId').equals(id).toArray(), db.sets.where('sessionId').equals(id).toArray()]);
  return exercisesDone(exs, sets) < EASY_LEAST;
}
async function closeSession(id: string, counts: boolean): Promise<void> {
  await db.transaction('rw', [db.sessions, db.locations, db.workoutTemplates, db.sessionExercises, db.sets, db.settings], async () => {
    const s = await db.sessions.get(id);
    if (!s || s.status !== 'aktiv') return;
    const now = Date.now();
    await patchSession(id, {
      status: 'fullført', endedAt: now, restEndsAt: null, ...(s.hold ? { hold: null } : {}), ...(isStrength(s) ? { few: await fewIn(id) } : {}), ...(counts ? {} : { uncounted: true }),
      ...(s.cardio ? { cardio: s.kind === 'kondisjon' || hasCardio(s.cardio, now) ? closeCardio(s.cardio, now) : null } : {}),
    });
    await db.sessionExercises.where('sessionId').equals(id).modify((e) => { delete e.prior; });
    // «Lang» gjelder én økt. Er den gjort, er neste økt vanlig igjen.
    if (s.long) await db.settings.where('id').equals('app').modify((x) => { if (x.sizeToday?.size === 'lang') x.sizeToday = null; });
    if (!counts) return;
    const workout = s.workoutId ? await db.workoutTemplates.get(s.workoutId) : undefined;
    const loc = await db.locations.get(s.locationId);
    if (!workout || !loc) return;
    const count = await db.workoutTemplates.where('programId').equals(workout.programId).count();
    await db.locations.update(loc.id, { nextIndex: nextIndex(workout.order, count), updatedAt: Date.now() });
  });
}

const sessionTables = () => [db.sessions, db.sessionExercises, db.sets, db.routineSteps, db.discarded];

/** Forkaster økten som pågår. Alt flyttes til `discarded` i samme transaksjon, så det kan angres. */
export async function discardSession(id: string): Promise<void> {
  await db.transaction('rw', sessionTables(), async () => {
    const session = await db.sessions.get(id);
    if (!session || session.status !== 'aktiv') return;
    const mine = <T extends { sessionId: string }>(t: Table<T, string>) => t.where('sessionId').equals(id);
    const [exercises, sets, steps] = await Promise.all([mine(db.sessionExercises).toArray(), mine(db.sets).toArray(), mine(db.routineSteps).toArray()]);
    await db.discarded.clear();
    await db.discarded.add({ id, at: Date.now(), name: session.name, session, exercises, sets, steps });
    await Promise.all([mine(db.sessionExercises).delete(), mine(db.sets).delete(), mine(db.routineSteps).delete()]);
    await db.sessions.delete(id);
  });
}

/** Henter tilbake økten, nøyaktig slik den var. En avsluttet økt kan hentes tilbake også mens en annen pågår. */
export async function undoDiscard(id: string): Promise<boolean> {
  return db.transaction('rw', [...sessionTables(), db.locations], async () => {
    const d = await db.discarded.get(id);
    if (!d || (!d.deleted && await activeSession())) return false;
    await db.sessions.add(d.session);
    await db.sessionExercises.bulkAdd(d.exercises);
    await db.sets.bulkAdd(d.sets);
    await db.routineSteps.bulkAdd(d.steps);
    for (const b of d.deleted?.bonus ?? []) await patchSession(b.id, { bonus: b.bonus });
    const chain = d.deleted?.chain;
    // Har rekken flyttet seg videre i mellomtiden, får den stå.
    if (chain) await db.locations.where('id').equals(chain.id).modify((l) => { if (l.nextIndex === chain.after) l.nextIndex = chain.before; });
    await db.discarded.delete(id);
    return true;
  });
}

/** Sletter forkastede økter for godt når fristen for å angre er ute. */
export async function purgeDiscarded(): Promise<void> {
  await db.discarded.filter((d) => undoLeft(d.at, Date.now()) === 0).delete();
}
