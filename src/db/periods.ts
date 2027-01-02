import { STEADY } from '../data/extras';
import { LADDERS, type LadderId, PULL_AFTER } from '../data/ladders';
import { BAND, TOWEL } from '../data/programs';
import { gentler } from '../logic/joints';
import { alternativesFor } from '../logic/form';
import { ladderPlan, type LadderPlan, ladderReady, stepsAt } from '../logic/ladder';
import { type Focus, FOCUS, focusOf, focusTargets, periodNumber, periodsOf } from '../logic/periods';
import { byPlace, equipmentAt, hasGear, sameEverywhere } from '../logic/place';
import { restartState } from '../logic/plan';
import { FIELD, standsStill } from '../logic/progression';
import { changeOf, metricsFor, pointsFor, valueOf } from '../logic/progress';
import type { Exercise, Joint, Location, PeriodChoice, Session, TemplateExercise, TrainingBlock } from '../types';
import { db, row } from './db';
import { gymAt, gyms, isMachine } from '../logic/access';
import { exerciseHistory } from './history';

const DEFAULT_LENGTH = 16;

/** Perioden jeg er i. Uten et eget valg fortsetter fokuset fra perioden før. */
export async function currentPeriod(sessions: Session[]) {
  const blocks = await db.trainingBlocks.orderBy('start').toArray();
  const length = blocks.at(-1)?.length ?? DEFAULT_LENGTH, number = periodNumber(sessions, length);
  const block = blocks.filter((b) => (b.number ?? 1) <= number).sort((a, b) => (a.number ?? 1) - (b.number ?? 1)).at(-1);
  return { length, number, focus: focusOf(block?.focus), block, choices: (block?.number ?? 1) === number ? block?.choices ?? [] : [] };
}

/** Repsmålene med fokuset som gjelder. Programmet i databasen endres ikke. */
export async function withFocus(items: TemplateExercise[], locationId: string, focus: Focus): Promise<TemplateExercise[]> {
  if (focus === 'grunnstyrke') return items;
  return Promise.all(items.map(async (t) => {
    const exercise = focus === 'tyngre styrke' ? await db.exercises.get(t.exerciseId) : undefined;
    return focusTargets(t, t.exerciseId, focus, !!exercise && !!(await exerciseHistory({ id: '', locationId }, exercise)).pain);
  }));
}

export const programRows = async (programId: string): Promise<TemplateExercise[]> =>
  db.templateExercises.where('workoutId').anyOf(await db.workoutTemplates.where('programId').equals(programId).primaryKeys()).sortBy('order');

/** Alt gjennomgangen viser for en ferdig periode. Null når perioden ikke finnes eller ikke er ferdig. */
export async function periodReview(number: number) {
  const [sessions, settings] = await Promise.all([db.sessions.toArray(), db.settings.get('app')]);
  const now = await currentPeriod(sessions);
  const period = periodsOf(sessions, now.length).find((p) => p.number === number);
  if (!period?.finished || !settings) return null;
  const byId = new Map(period.sessions.map((s) => [s.id, s])), ids = [...byId.keys()];
  const [exs, sets, exercises, places] = await Promise.all([
    db.sessionExercises.where('sessionId').anyOf(ids).toArray(), db.sets.where('sessionId').anyOf(ids).toArray(), db.exercises.toArray(), db.locations.toArray(),
  ]);
  const known = new Map(exercises.map((e) => [e.id, e])), placeName = new Map(places.map((p) => [p.id, p.name]));
  // Vekter fra ulike steder sammenlignes ikke. Øvelser uten vekt har felles historikk.
  const access = places.find((p) => p.id === 'senter')?.access;
  const gymOf = (exercise: Exercise, s: Session) => (s.locationId === 'senter' && isMachine(exercise.equipment) ? gymAt(access, s.startedAt) : '');
  const keys = new Map<string, { exercise: Exercise; locationId: string; gym: string }>();
  for (const e of exs) {
    const exercise = known.get(e.exerciseId), session = byId.get(e.sessionId)!;
    if (exercise) keys.set(sameEverywhere(exercise) ? exercise.id : `${exercise.id}|${session.locationId}|${gymOf(exercise, session)}`, { exercise, locationId: session.locationId, gym: gymOf(exercise, session) });
  }
  const severalGyms = new Set([...keys.values()].map((k) => k.gym).filter(Boolean)).size > 1, gymName = new Map(gyms(access).map((g) => [g.gym, g.name]));
  const rows = await Promise.all([...keys.values()].map(async ({ exercise, locationId, gym }) => {
    const here = (id: string) => sameEverywhere(exercise) || (byId.get(id)!.locationId === locationId && gymOf(exercise, byId.get(id)!) === gym);
    const end = Math.max(...period.sessions.filter((s) => here(s.id)).map((s) => s.startedAt)) + 1;
    const points = pointsFor(exercise, sets.filter((s) => s.exerciseId === exercise.id && here(s.sessionId)), byId);
    const metric = metricsFor(exercise.type)[0]!, first = points[0], last = points.at(-1);
    const past = (await exerciseHistory({ id: '', locationId }, exercise, end)).past.filter((p) => p.at >= period.from);
    const pain = exs.filter((e) => e.exerciseId === exercise.id && e.pain && here(e.sessionId));
    return {
      exercise, locationId, place: (severalGyms && gym && gymName.get(gym)) || (placeName.get(locationId) ?? ''), metric, times: points.length,
      first: first ? valueOf(metric, first) : null, last: last ? valueOf(metric, last) : null, change: changeOf(metric, points),
      stuck: !STEADY.has(exercise.id) && standsStill(past.filter((p) => p.sets.length), FIELD[exercise.type]), pain: pain.length, joints: [...new Set(pain.flatMap((e) => (e.pain!.joint ? [e.pain!.joint] : [])))],
    };
  }));
  const count = (f: (s: Session) => boolean) => period.sessions.filter(f).length;
  return {
    period, rows: rows.filter((r) => r.times || r.pain).sort((a, b) => b.times - a.times), manyPlaces: severalGyms || new Set(period.sessions.map((s) => s.locationId)).size > 1,
    extra: { bonus: count((s) => s.bonus), short: count((s) => s.short), easy: count((s) => !!s.easyWeek) },
    /** Etter et nytt oppsett kan ikke eldre valg angres, for de ville hentet tilbake det gamle programmet. */
    canUndo: (now.choices.at(-1)?.at ?? 0) > Math.max(settings.profile?.at ?? 0, settings.previous?.kind === 'utstyr' ? settings.previous.at : 0),
    /** Bare den siste ferdige perioden gir valg. */
    open: now.number === number + 1, focus: now.focus, choices: now.number === number + 1 ? now.choices : [], place: places.find((p) => p.id === settings.locationId) ?? places[0]!, weeklyGoal: settings.weeklyGoal,
  };
}
export type Review = NonNullable<Awaited<ReturnType<typeof periodReview>>>;

/** Øvelsene i programmet med alternativer, de som sto stille eller gjorde vondt først. */
export async function swapOptions(r: Review) {
  const [rows, everything, settings] = await Promise.all([programRows(r.place.programId), db.exercises.toArray(), db.settings.get('app')]);
  const all = everything.filter((e) => !settings?.profile?.avoid?.includes(e.id) || rows.some((t) => t.exerciseId === e.id));
  const ids = [...new Set(rows.map((t) => t.exerciseId))], known = new Map(all.map((e) => [e.id, e]));
  const marks = new Map(await Promise.all(all.map(async (e) => [e.id, !!(await exerciseHistory({ id: '', locationId: r.place.id }, e)).pain] as const)));
  const hurting = [...marks].flatMap(([id, on]) => (on ? [id] : []));
  return ids.flatMap((id) => {
    const exercise = known.get(id), mine = r.rows.find((x) => x.exercise.id === id && (x.locationId === r.place.id || sameEverywhere(x.exercise)));
    if (!exercise) return [];
    const joints: Joint[] = mine?.joints ?? [];
    const options = alternativesFor(gentler(exercise, joints), all.filter((e) => hasGear(e.id, r.place)), { available: equipmentAt(r.place), inSession: ids, hurting });
    return options.length ? [{ exercise, stuck: !!mine?.stuck, pain: mine?.pain ?? 0, options }] : [];
  }).sort((a, b) => Number(!!b.pain) - Number(!!a.pain) || Number(b.stuck) - Number(a.stuck));
}

const tables = () => [db.trainingBlocks, db.sessions, db.settings, db.templateExercises, db.workoutTemplates, db.locations, db.exercises, db.sessionExercises, db.sets];

/** Lagrer et valg på perioden jeg er i, sammen med det som gjaldt før. Treningsdata og vekter røres aldri. */
async function choose(text: string, change: (b: TrainingBlock) => Promise<{ before: PeriodChoice['before']; block?: Partial<TrainingBlock> }>): Promise<void> {
  const now = await currentPeriod(await db.sessions.toArray());
  let block = now.block;
  if (!block || (block.number ?? 1) !== now.number) {
    block = { ...row(), start: Date.now(), end: null, focus: now.focus, length: now.length, number: now.number };
    await db.trainingBlocks.add(block);
  }
  const { before, block: patch } = await change(block);
  await db.trainingBlocks.update(block.id, { ...patch, choices: [...(block.choices ?? []), { at: Date.now(), text, before }], updatedAt: Date.now() });
}
const inOne = <T,>(f: () => Promise<T>): Promise<T> => db.transaction('rw', tables(), f);

export const keepGoing = () => inOne(() => choose('Fortsett som nå', async () => ({ before: {} })));
export const chooseFocus = (focus: Focus) => inOne(() => choose(`Fokus: ${FOCUS.find((f) => f.id === focus)!.name.toLowerCase()}`, async (b) => ({ before: { focus: b.focus }, block: { focus } })));
export const chooseEasyWeek = () => inOne(async () => {
  const s = (await db.settings.get('app'))!;
  await choose(`Lettere uke: ${s.weeklyGoal} økter`, async () => { await db.settings.update('app', { easyWeek: { at: Date.now(), count: s.weeklyGoal }, updatedAt: Date.now() }); return { before: { easyWeek: s.easyWeek ?? null } }; });
});
/** Bytter øvelser for godt i programmet på stedet. Høyst to. Historikken til de gamle blir stående. */
export const chooseSwaps = (programId: string, swaps: { from: Exercise; to: { id: string; name: string } }[]) => inOne(() => choose(
  swaps.slice(0, 2).map((s) => `${s.from.name} er byttet med ${s.to.name}`).join('. '), async () => {
    const list = await programRows(programId);
    for (const s of swaps.slice(0, 2)) for (const t of list.filter((x) => x.exerciseId === s.from.id)) await db.templateExercises.update(t.id, { exerciseId: s.to.id, updatedAt: Date.now() });
    return { before: { rows: { programId, list } } };
  }));

export async function restoreRows(programId: string, list: TemplateExercise[]): Promise<void> {
  await db.templateExercises.bulkDelete((await programRows(programId)).map((t) => t.id));
  await db.templateExercises.bulkAdd(list);
}
/** Når øvelser sist ble byttet etter en endring i utstyret. Eldre valg kan ikke angres etterpå. */
const gearAt = async () => { const p = (await db.settings.get('app'))?.previous; return p?.kind === 'utstyr' ? p.at : 0; };
/** Angrer det siste valget. Økter som er gjort i mellomtiden, blir stående. */
export const undoChoice = () => inOne(async () => {
  const { block, choices } = await currentPeriod(await db.sessions.toArray());
  const last = choices.at(-1);
  if (!block || !last || ((await db.settings.get('app'))?.profile?.at ?? 0) > last.at || (await gearAt()) > last.at) return;
  const { focus, rows, more, easyWeek } = last.before;
  for (const r of [...(rows ? [rows] : []), ...(more ?? [])]) await restoreRows(r.programId, r.list);
  if (easyWeek !== undefined) await db.settings.update('app', { easyWeek, updatedAt: Date.now() });
  await db.trainingBlocks.update(block.id, { choices: choices.slice(0, -1), ...(focus === undefined ? {} : { focus }), updatedAt: Date.now() });
});

/** Rolig start på nytt fra neste økt. Periode, historikk og vekter røres ikke. */
export const restartEasy = () => db.settings.where('id').equals('app').modify((s) => { s.easyRestart = { at: Date.now(), before: s.easyRestart ? { at: s.easyRestart.at } : null }; s.updatedAt = Date.now(); });
/** Angrer valget, så lenge ingen styrkeøkt er startet etterpå. */
export const undoRestart = () => db.transaction('rw', db.settings, db.sessions, async () => {
  const s = await db.settings.get('app');
  if (!s?.easyRestart || !restartState(await db.sessions.toArray(), s, Date.now()).undo) return;
  const { before } = s.easyRestart;
  await db.settings.update('app', { easyRestart: before && { at: before.at, before: null }, updatedAt: Date.now() });
});
/** Går over til vanlig trening fra neste økt. Periode, historikk og vekter røres ikke. */
export const endEasy = () => db.settings.where('id').equals('app').modify((s) => { s.easyEnd = { at: Date.now(), before: s.easyEnd?.at ?? null }; s.updatedAt = Date.now(); });
/** Angrer, så lenge ingen styrkeøkt er startet etterpå. */
export const undoEnd = () => db.transaction('rw', db.settings, db.sessions, async () => {
  const s = await db.settings.get('app');
  if (!s?.easyEnd || !restartState(await db.sessions.toArray(), s, Date.now()).ended) return;
  await db.settings.update('app', { easyEnd: s.easyEnd.before === null ? null : { at: s.easyEnd.before, before: null }, updatedAt: Date.now() });
});
export const declineRestart = (last: number) => db.settings.update('app', { easyDeclined: last, updatedAt: Date.now() });

/** Trinnene for ett sted: hvor jeg er, og om jeg er klar for neste. */
export async function ladderView(loc: Location) {
  const [rows, exercises, workouts, places] = await Promise.all([programRows(loc.programId), db.exercises.toArray(), db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order'), db.locations.toArray()]);
  const others = await Promise.all(places.filter((p) => p.id !== loc.id).sort(byPlace).map(async (p) => ({ loc: p, rows: await programRows(p.programId) })));
  const known = new Map(exercises.map((e) => [e.id, e])), available = equipmentAt(loc);
  const list = await Promise.all((Object.keys(LADDERS) as LadderId[]).map(async (id) => {
    const steps = stepsAt(LADDERS[id].steps, known, available).filter((s) => hasGear(s.id, loc));
    // Er flere trinn med, gjelder det øverste.
    const at = steps.findLastIndex((s) => rows.some((r) => r.exerciseId === s.id && !r.slow)), step = steps[at], exercise = step && known.get(step.id);
    const past = exercise ? (await exerciseHistory({ id: '', locationId: loc.id }, exercise)).past.filter((p) => !p.slow) : [];
    return { id, name: LADDERS[id].name, steps: steps.map((s) => { const { name, en, primary, secondary } = known.get(s.id)!; return { ...s, name, en, primary, secondary }; }), at, ready: !!step && at < steps.length - 1 && ladderReady(past, step, exercise?.type === 'tid') };
  }));
  return { rows, workouts, others, names: new Map(exercises.map((e) => [e.id, e.name])), ladders: list.filter((l) => l.steps.length) };
}
export type LadderView = Awaited<ReturnType<typeof ladderView>>;

const PRESS = 'brystpress';
export const planStep = (v: LadderView, ladder: LadderId, to: string): LadderPlan =>
  ladderPlan(v.rows, v.ladders.find((l) => l.id === ladder)!.steps, to, ladder === 'pull' ? { after: PULL_AFTER } : { after: {}, instead: PRESS });

/** Push-up-trinnet er felles: programmene på de andre stedene følger etter når de har et trinn. */
const planOthers = (v: LadderView, ladder: LadderId, to: string) => (ladder === 'pull' ? [] : v.others.flatMap((o) => {
  const plan = ladderPlan(o.rows, LADDERS.push.steps, to, { after: {} });
  return plan.swaps.length ? [{ loc: o.loc, rows: o.rows, plan }] : [];
}));
export const otherPlaces = (v: LadderView, ladder: LadderId, to: string): Location[] => planOthers(v, ladder, to).map((o) => o.loc);

/** Hva trinnet endrer, med vanlige ord. */
export function planLines(v: LadderView, p: LadderPlan): string[] {
  const workout = (id: string) => (v.workouts.find((w) => w.id === id)?.name ?? '').replace(/^Ø/, 'ø'), name = (id: string) => v.names.get(id) ?? '';
  return [...p.swaps.map((s) => `${name(s.row.exerciseId)} byttes med ${name(s.to)}${s.row.slow ? ' i rolig tempo' : ''} i ${workout(s.row.workoutId)}`), ...(p.add ? [`${name(p.add.to)} legges til i ${workout(p.add.workoutId)}`] : [])];
}

async function applyPlan(p: LadderPlan): Promise<void> {
  for (const s of p.swaps) await db.templateExercises.update(s.row.id, { exerciseId: s.to, ...s.targets, updatedAt: Date.now() });
  const { add } = p;
  if (add) {
    await db.templateExercises.where('workoutId').equals(add.workoutId).modify((t) => { if (t.order >= add.order) t.order++; });
    await db.templateExercises.add({ ...row(), workoutId: add.workoutId, order: add.order, exerciseId: add.to, ...add.targets });
  }
}
/** Bytter trinn. Fra gjennomgangen lagres det som et valg som kan angres. */
export const setStepTo = (loc: Location, ladder: LadderId, to: string, asChoice: boolean) => inOne(async () => {
  const v = await ladderView(loc), plan = planStep(v, ladder, to), others = planOthers(v, ladder, to);
  if (!plan.swaps.length && !plan.add && !others.length) return;
  const apply = async () => { for (const p of [plan, ...others.map((o) => o.plan)]) await applyPlan(p); };
  if (asChoice) await choose(planLines(v, plan).join('. '), async () => { await apply(); return { before: { rows: { programId: loc.programId, list: v.rows }, more: others.map((o) => ({ programId: o.loc.programId, list: o.rows })) } }; });
  else await apply();
  if (ladder === 'pull') await db.locations.update(loc.id, { pullAsked: true, updatedAt: Date.now() });
});

/** Tar pull-up-trinnene ut av økten de ble lagt til i. Historikken blir stående. */
export const removePull = (loc: Location) => inOne(async () => {
  const mine = new Set(LADDERS.pull.steps.map((s) => s.id));
  for (const r of await programRows(loc.programId)) if (PULL_AFTER[r.workoutId] && mine.has(r.exerciseId)) {
    await db.templateExercises.delete(r.id);
    await db.templateExercises.where('workoutId').equals(r.workoutId).modify((t) => { if (t.order > r.order) t.order--; });
  }
  await db.locations.update(loc.id, { pullAsked: true, updatedAt: Date.now() });
});
/** Med strikk byttes håndkleroingen med roing med strikk, og tilbake når valget slås av. Gjelder fra neste økt. */
export const setBand = (loc: Location, on: boolean) => inOne(async () => {
  const [from, to] = on ? [TOWEL, BAND] : [BAND, TOWEL];
  for (const r of await programRows(loc.programId)) if (r.exerciseId === from.exerciseId) await db.templateExercises.update(r.id, { ...to, updatedAt: Date.now() });
  await db.locations.update(loc.id, { band: on, updatedAt: Date.now() });
});
export const declinePull = (id: string) => db.locations.update(id, { pullAsked: true, updatedAt: Date.now() });
