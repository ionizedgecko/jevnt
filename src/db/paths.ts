import { type Path, PATHS, pathOf, type PathStep } from '../data/paths';
import { exerciseFeel } from '../logic/feel';
import { readinessOf } from '../logic/form';
import { active, goesStraight, joinRow, leaveRow, nextStep, notesFor, onPath, type PathDay, type PathRun, type PathSet, replay, rowAt, settleBar, spotsIn, stepAt, stepBelow, stepInProgram } from '../logic/paths';
import { easyWeekLeft } from '../logic/periods';
import { byPlace } from '../logic/place';
import { goalFor, phaseOf } from '../logic/plan';
import { scaleFor, stepWeight } from '../logic/weights';
import type { Location, PathId, PathState, Session, SessionExercise, SetRow, Settings, TemplateExercise } from '../types';
import { db } from './db';
import { currentLocationId } from './queries';
import { formToday, newExercise, patchExercise, removeExercise, swapExercise } from './sessions';

const tables = () => [db.settings, db.sessions, db.sessionExercises, db.sets, db.routineSteps, db.templateExercises, db.workoutTemplates, db.locations, db.exercises, db.trainingBlocks];
/** Fra og med «svært hardt» regnes en tur som tung. */
const HARD = 9;

interface Done { days: PathDay[]; ids: string[] }
/** Øktene som sier noe om trinnet, eldste først. Bare avsluttede økter er med. */
async function daysFor(p: Path, step: PathStep, next?: PathStep): Promise<Done> {
  const all = (await db.sessions.orderBy('startedAt').toArray()).filter((s) => s.status === 'fullført');
  const base = (s: Session) => ({ at: s.startedAt, rolig: !!s.easyWeek || (s.phase === 'rolig' && s.kind !== 'kondisjon'), kort: s.short, form: readinessOf(s.form) });
  const out: { day: PathDay; id: string }[] = [];
  if (p.cardio) {
    for (const s of all) {
      const c = s.cardio;
      if (!c || (p.cardio === 'gange' ? c.activity !== 'gange' || !c.minutes : c.stairs?.step !== step.key || c.stairs.ok === null)) continue;
      out.push({ id: s.id, day: { ...base(s), kort: false, planned: 1, now: [{ amount: p.cardio === 'gange' ? c.minutes! : Number(c.stairs!.ok), kg: null }], next: [], tungt: (c.effort ?? 0) >= HARD, vondt: !!c.worse?.length } });
    }
    return { days: out.map((x) => x.day), ids: out.map((x) => x.id) };
  }
  const wanted = [step.exerciseId!, ...(next?.exerciseId ? [next.exerciseId] : [])], known = new Map(all.map((s) => [s.id, s]));
  const exs = (await db.sessionExercises.where('exerciseId').anyOf([...new Set(wanted)]).toArray()).filter((e) => known.has(e.sessionId) && !e.targets.slow);
  const sets = await db.sets.where('sessionExerciseId').anyOf(exs.map((e) => e.id)).toArray();
  const warm = p.warm ? await db.routineSteps.where('sessionId').anyOf([...known.keys()]).filter((r) => r.status === 'fullført' && !!r.key && wanted.includes(r.key.split(':')[0]!)).toArray() : [];
  for (const s of all) {
    const mine = exs.filter((e) => e.sessionId === s.id), day: PathDay = { ...base(s), planned: 0, now: [], next: [] }, feel: { now: SetRow[]; next: SetRow[] } = { now: [], next: [] };
    for (const e of mine) {
      const work = sets.filter((x) => x.sessionExerciseId === e.id && x.type === 'arbeid').sort((a, b) => a.order - b.order), on = e.path?.id === p.id ? e.path : undefined;
      const split = on?.tries && on.next === next?.key ? on.tries : 0, trying = (!!on?.trying && on.step === next?.key) || (e.exerciseId !== step.exerciseId);
      const put = (rows: SetRow[], to: 'now' | 'next') => { feel[to].push(...rows); day[to].push(...rows.map((x): PathSet => ({ amount: x.reps ?? x.seconds ?? x.meters ?? 0, kg: x.kg }))); };
      if (trying) put(work, 'next'); else { put(work.slice(0, split), 'next'); put(work.slice(split), 'now'); day.planned += Math.max(1, goalFor(e.targets, s.phase).sets - split); }
      if (e.pain || (e.marked && !e.clearedAt)) day.vondt = true;
    }
    // Balansen i oppvarmingen: én runde er begge sider.
    const rounds = new Map<string, number[]>();
    for (const r of warm.filter((x) => x.sessionId === s.id)) { const k = r.key!.split(':').slice(0, 2).join(':'); rounds.set(k, [...(rounds.get(k) ?? []), r.sec ?? 0]); }
    for (const [k, secs] of rounds) {
      if (secs.length < 2) continue;
      const amount = Math.min(...secs), id = k.split(':')[0], isNext = next && next.exerciseId === id && amount >= next.goal;
      if (isNext) day.next.push({ amount, kg: null }); else if (id === step.exerciseId) { day.now.push({ amount, kg: null }); day.planned = Math.max(day.planned, 2); }
    }
    if (rounds.size) { day.rolig = !!s.easyWeek; if (day.next.length) day.planned = day.now.length; }
    if (feel.now.length || feel.next.length) day.tungt = exerciseFeel(feel.next.length ? feel.next : feel.now) === 'tungt';
    if (day.now.length || day.next.length || day.vondt) out.push({ id: s.id, day });
  }
  return { days: out.map((x) => x.day), ids: out.map((x) => x.id) };
}

const IDLE: Omit<PathRun, 'reachedAt'> = { run: 0, up: false, down: null, tries: 0, done: false, back: null };
async function runOf(s: PathState, without?: string): Promise<PathRun> {
  const p = pathOf(s.id), step = stepAt(p, s.step), next = s.tryAt != null ? stepAt(p, s.next) : undefined;
  if (!step) return { ...IDLE, reachedAt: null };
  const { days, ids } = await daysFor(p, step, next);
  return replay(step, next, s, days.filter((_, n) => ids[n] !== without));
}
/** Så mange sett på neste trinn hver vei får i neste økt. */
export async function triesNow(states: PathState[] | undefined): Promise<Partial<Record<PathId, number>>> {
  const trying = active(states).filter((s) => s.tryAt != null);
  return Object.fromEntries(await Promise.all(trying.map(async (s) => [s.id, (await runOf(s)).tries] as const)));
}

export interface PathPlace { loc: Location; rows: TemplateExercise[]; workouts: { id: string; name: string }[]; /** Balansen ligger i oppvarmingen her. */ warm: boolean }
async function placesNow(): Promise<PathPlace[]> {
  const [locations, templates, rows] = await Promise.all([db.locations.toArray(), db.workoutTemplates.toArray(), db.templateExercises.toArray()]);
  templates.sort((a, b) => a.order - b.order); rows.sort((a, b) => a.order - b.order);
  return locations.sort(byPlace).map((loc) => {
    const mine = templates.filter((w) => w.programId === loc.programId);
    return { loc, workouts: mine, rows: rows.filter((r) => mine.some((w) => w.id === r.workoutId)), warm: mine.some((w) => w.routines.some((r) => r.balance)) };
  });
}

export interface PathNow { path: Path; state: PathState; step: PathStep; next?: PathStep; below?: PathStep; run: PathRun;
  /** Trinnet ligger i programmet på disse stedene. */
  places: Location[];
  /** Spørsmålet som vises nå. */
  ask: 'opp' | 'ned' | null }
async function nowOf(s: PathState, places: PathPlace[], loc: Location, settings: Settings, sessions: Session[]): Promise<PathNow> {
  const path = pathOf(s.id), step = stepAt(path, s.step)!, run = await runOf(s), here = places.filter((x) => x.rows.some((r) => onPath(r, s.id)) || (path.warm && x.warm));
  // Trinnet følger stedet jeg trener på. Er veien bare med på et annet sted, gjelder det.
  const at = here.find((x) => x.loc.id === loc.id)?.loc ?? here[0]?.loc ?? loc, next = s.tryAt != null ? stepAt(path, s.next) : nextStep(path, s, at, settings.profile?.avoid);
  const ready = readinessOf(formToday(settings)), calm = phaseOf(sessions, settings) === 'styrke' && easyWeekLeft(settings.easyWeek, sessions) === 0 && ready !== 'middels' && ready !== 'dårlig';
  const inUse = !!path.cardio || here.length > 0, below = stepBelow(path, s.step, at, settings.profile?.avoid);
  return { path, state: s, step, next, below, run, places: here.map((x) => x.loc), ask: !inUse ? null : run.down && below ? 'ned' : run.up && next && calm && s.tryAt == null ? 'opp' : null };
}

/** Veiene jeg følger, på «I dag» og i Program. */
export async function pathsNow(): Promise<PathNow[]> {
  const settings = (await db.settings.get('app'))!, list = active(settings.paths);
  if (!list.length) return [];
  const [places, sessions] = await Promise.all([placesNow(), db.sessions.toArray()]), loc = places.find((x) => x.loc.id === currentLocationId(settings))?.loc ?? places[0]!.loc;
  return Promise.all(list.map((s) => nowOf(s, places, loc, settings, sessions)));
}

/** Alt én vei trenger på skjermen. Leser bare. */
export async function pathView(id: PathId) {
  const settings = (await db.settings.get('app'))!, [places, sessions, exercises] = await Promise.all([placesNow(), db.sessions.toArray(), db.exercises.toArray()]);
  const loc = (places.find((x) => x.loc.id === currentLocationId({ ...settings, today: null })) ?? places[0]!).loc, path = pathOf(id), state = settings.paths?.find((s) => s.id === id);
  const on = state && !state.ended ? await nowOf(state, places, loc, settings, sessions) : null;
  return { path, loc, places, on, old: state?.ended ? state : null, states: settings.paths ?? [], avoid: settings.profile?.avoid ?? [], joints: settings.profile?.joints ?? [], exercises: new Map(exercises.map((e) => [e.id, e])),
    /** Push-up- eller pull-up-trinnet som alt er med i programmet. */
    inProgram: (stepInProgram(path, places.find((x) => x.loc.id === loc.id)!.rows) ?? stepInProgram(path, places.flatMap((x) => x.rows)))?.key ?? null,
    reached: { ...(await reachedBefore(path)), ...state?.reached }, busy: sessions.some((s) => s.status === 'aktiv') };
}
export type PathView = NonNullable<Awaited<ReturnType<typeof pathView>>>;

/** Trinn historikken viser at jeg har klart. Gjetter aldri. */
async function reachedBefore(p: Path): Promise<Record<string, number>> {
  const found = await Promise.all(p.steps.map(async (step) => [step.key, step.load === 'mer' ? null : replay(step, null, { at: 0, startedAt: Infinity }, (await daysFor(p, step)).days).reachedAt] as const));
  return Object.fromEntries(found.flatMap(([k, at]) => (at === null ? [] : [[k, at]])));
}

const patchState = async (id: PathId, make: (s: PathState) => PathState) => { await db.settings.where('id').equals('app').modify((s) => { s.paths = (s.paths ?? []).map((x) => (x.id === id ? make(x) : x)); s.updatedAt = Date.now(); }); };
const idle = async () => !(await db.sessions.where('status').equals('aktiv').count());

/** Retter radene og balansen etter trinnet jeg er på. Merker fra veier jeg ikke følger, fjernes. */
async function align(): Promise<void> {
  const states = active((await db.settings.get('app'))?.paths), now = Date.now();
  for (const { loc, rows } of await placesNow()) {
    for (const r of rows) {
      const mine = r.path ? states.find((s) => s.id === r.path) : undefined, next = !r.path ? r : mine ? rowAt(r, mine, loc) : leaveRow(r);
      if (next !== r) await db.templateExercises.put({ ...next, updatedAt: now });
    }
    // Etter et nytt oppsett står push-up- og pull-up-trinnene der fortsatt, men uten merket.
    for (const s of states.filter((x) => pathOf(x.id).keep && !rows.some((r) => r.path === x.id))) {
      const p = pathOf(s.id), row = rows.find((r) => p.steps.some((x) => x.exerciseId === r.exerciseId && x.key === s.step));
      if (row) for (const spot of spotsIn(p, stepAt(p, s.step)!, rows)) if (p.steps.some((x) => x.exerciseId === spot.row.exerciseId)) await db.templateExercises.put({ ...joinRow(spot.row, s, loc), updatedAt: now });
    }
  }
  const b = states.find((s) => pathOf(s.id).warm), tries = b ? (await triesNow([b])).balanse : undefined;
  const want = b && { step: b.step, ...(b.tryAt != null && b.next ? { next: b.next, tries: tries ?? 1 } : {}) };
  await db.workoutTemplates.toCollection().modify((w) => {
    if (!w.routines.some((r) => r.balance)) return;
    w.routines = w.routines.map((r) => { if (!r.balance) return r; const { balance: _b, ...rest } = r; return want ? { ...rest, balance: want } : rest; });
  });
}

/** Vekten målet gjelder på det siste trinnet med handleposer: to vekttrinn over den jeg brukte. */
async function heavier(s: PathState, next: PathStep): Promise<number | null> {
  if (next.load !== 'mer') return null;
  const { days } = await daysFor(pathOf(s.id), stepAt(pathOf(s.id), s.step)!), kgs = days.at(-1)?.now.flatMap((x) => (x.kg === null ? [] : [x.kg])) ?? [];
  const at = (await placesNow()).find((x) => x.rows.some((r) => onPath(r, s.id)))?.loc, e = await db.exercises.get(next.exerciseId!);
  if (!kgs.length || !at || !e) return null;
  const scale = scaleFor(at, e);
  return stepWeight(scale, stepWeight(scale, Math.min(...kgs), 1), 1);
}

/** Begynner på en vei. `rows` er øvelsene jeg har godkjent at trinnet tar plassen til, og `warm` er stedene der balansen legges i oppvarmingen. */
export async function followPath(id: PathId, step: string, goal: string, rows: string[], warm: string[] = []): Promise<boolean> {
  return db.transaction('rw', tables(), async () => {
    if (!(await idle())) return false;
    const now = Date.now(), p = pathOf(id), settings = (await db.settings.get('app'))!, old = settings.paths?.find((s) => s.id === id), again = old && !old.ended && old.step === step;
    const state: PathState = again ? { ...old, goal } : { id, start: old && !old.ended ? old.start : step, startedAt: old && !old.ended ? old.startedAt : now, step, goal, at: old ? now : 0, reached: { ...(await reachedBefore(p)), ...old?.reached } };
    await db.settings.update('app', { paths: [...(settings.paths ?? []).filter((s) => s.id !== id), state], updatedAt: now });
    for (const { loc, rows: here } of await placesNow()) {
      for (const r of here) if (rows.includes(r.id)) await db.templateExercises.put({ ...joinRow(r, state, loc), updatedAt: now });
      if (warm.includes(loc.id)) await db.workoutTemplates.where('programId').equals(loc.programId).modify((w) => { w.routines = w.routines.map((r) => (r.part === 'oppvarming' ? { ...r, balance: { step } } : r)); });
    }
    await align();
    return true;
  });
}

const change = (id: PathId, make: (s: PathState, p: Path) => Promise<PathState> | PathState) => db.transaction('rw', tables(), async () => {
  const s = active((await db.settings.get('app'))?.paths).find((x) => x.id === id);
  if (!s || !(await idle())) return;
  const next = await make(s, pathOf(id));
  await patchState(id, () => next);
  await align();
});
const settled = { tryAt: null, next: null, laterAt: null };
/** «Prøv»: neste trinn i ett sett. Kondisjon og tyngre vekt har ingen sett å dele, og går rett videre. */
export const tryNext = (id: PathId, next: string) => change(id, async (s, p) => {
  const to = stepAt(p, next)!;
  return goesStraight(p, to) ? { ...s, ...settled, step: next, at: Date.now(), kg: await heavier(s, to) } : { ...s, tryAt: Date.now(), next, laterAt: null };
});
/** «Ikke ennå» og «Bli her». */
export const notYet = (id: PathId) => change(id, (s) => ({ ...s, tryAt: null, next: null, laterAt: Date.now() }));
export const setPathStep = (id: PathId, step: string) => change(id, (s, p) => ({ ...s, ...settled, step, at: Date.now(), kg: null, goal: p.steps.findIndex((x) => x.key === step) > p.steps.findIndex((x) => x.key === s.goal) ? step : s.goal }));
export const setPathGoal = (id: PathId, goal: string) => change(id, (s) => ({ ...s, goal }));
/** Øvelsene som sto der før, kommer tilbake. Det jeg har klart, huskes. */
export const endPath = (id: PathId) => change(id, (s) => ({ ...s, ...settled, ended: true }));

/** Flytter pull-up-veien til et trinn som kan gjøres når senteret får eller mister stangen. Aldri midt i en økt. */
async function alignBar(): Promise<void> {
  const s = active((await db.settings.get('app'))?.paths).find((x) => x.id === 'pullup');
  if (!s || !(await idle())) return;
  const next = settleBar(s, (await placesNow()).filter((x) => x.rows.some((r) => onPath(r, 'pullup'))).map((x) => x.loc));
  if (next !== s) await patchState('pullup', () => next);
}
/** Om senteret har stang til pull-up. */
export async function setBarAt(locationId: string, has: boolean): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    await db.locations.update(locationId, { noBar: !has, updatedAt: Date.now() });
    if (await idle()) { await alignBar(); await align(); }
  });
}
/** Jeg fant ingen stang midt i økten. I dag byttes øvelsen, og veien og programmet følger etter når økten er lagret. */
export async function noBarToday(session: Session, ex: SessionExercise): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    await setBarAt(session.locationId, false);
    const step = stepAt(pathOf('pullup'), 'assistert-10')!, id = step.exerciseId!;
    const same = (await db.sessionExercises.where('sessionId').equals(session.id).toArray()).find((e) => e.exerciseId === id && e.id !== ex.id);
    // Var resten av settene alt assistert pull-up, blir det bare flere av dem.
    if (same && await removeExercise(ex)) { await patchExercise(same.id, { plannedSets: same.plannedSets + ex.plannedSets }); return; }
    const at = await swapExercise(session, ex, id), now = (await db.sessionExercises.where('sessionId').equals(session.id).sortBy('order'))[at]!;
    if (at !== ex.order) await db.sessions.update(session.id, { currentIndex: at });
    const { targets, plannedSets } = newExercise(session, id, ex.order, step.targets);
    await patchExercise(now.id, { targets, plannedSets });
  });
}

/** Går gjennom veiene etter en økt: husker det jeg har klart, og flytter settene når neste trinn gikk bra eller ble for tungt. */
export async function syncPaths(sessionId?: string): Promise<void> {
  const settings = await db.settings.get('app');
  if (!settings?.paths?.length) return;
  await db.transaction('rw', tables(), async () => {
    const session = sessionId ? await db.sessions.get(sessionId) : undefined, notes: string[] = [];
    await alignBar();
    for (const s of active((await db.settings.get('app'))!.paths)) {
      const p = pathOf(s.id), step = stepAt(p, s.step), next = s.tryAt != null ? stepAt(p, s.next) : undefined;
      if (!step) continue;
      const { days, ids } = await daysFor(p, step, next), run = replay(step, next, s, days), mine = sessionId !== undefined && ids.includes(sessionId), reached = { ...s.reached };
      const known = reached[step.key] !== undefined && reached[step.key] !== session?.startedAt;
      if (run.reachedAt !== null) reached[step.key] ??= run.reachedAt;
      else if (session && reached[step.key] === session.startedAt) delete reached[step.key];
      // Den første push-upen eller pull-upen er klart også når jeg bare prøver den i ett sett.
      const first = next?.once && reached[next.key] === undefined ? days.find((d) => d.at >= s.tryAt! && !d.vondt && d.next.some((x) => x.amount >= next.goal)) : undefined;
      if (first) { reached[next!.key] = first.at; if (mine) notes.push(`Du klarte ${next!.did}.`); }
      if (mine) notes.push(...notesFor(p, step, next, replay(step, next, s, days.filter((_, n) => ids[n] !== sessionId)), run, known));
      const moved: Partial<PathState> = run.done ? { ...settled, step: next!.key, at: Date.now(), kg: null } : run.back ? { tryAt: null, next: null, laterAt: Date.now() } : {};
      await patchState(s.id, (x) => ({ ...x, ...moved, reached }));
    }
    if (session && (notes.length || session.pathNotes?.length) && (notes.length || session.kind === 'kondisjon')) await db.sessions.update(session.id, { pathNotes: notes });
    await align();
  });
}

/** Veiene som kan velges, i den rekkefølgen de vises. */
export async function pathList() {
  const settings = (await db.settings.get('app'))!;
  return { mine: await pathsNow(), states: settings.paths ?? [], wishes: settings.profile?.wishes ?? [], others: PATHS.filter((p) => !active(settings.paths).some((s) => s.id === p.id)) };
}
