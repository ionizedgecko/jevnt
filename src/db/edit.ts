import { bonusChanges, chainIndex, goalFor, phaseOf } from '../logic/plan';
import type { Session, SessionExercise, SetRow, Workout } from '../types';
import { db, row } from './db';
import { exerciseHistory } from './history';
import { currentPeriod, withFocus } from './periods';
import { fewIn, newExercise, ownTargets, patchSession, restFor, sessionExercises, type SetValues } from './sessions';

/** Retting av økter som er avsluttet, og økter jeg legger inn i etterkant. Økten som pågår, endres aldri her. */
const editable = (s: Session | undefined): s is Session => !!s && s.status !== 'aktiv';

/** Kjører en endring og merker økten som endret. Utkast merkes ikke, for de er ikke lagret ennå. */
async function edit(sessionId: string, change: (s: Session) => Promise<void>): Promise<void> {
  await db.transaction('rw', [db.sessions, db.sessionExercises, db.sets, db.exercises, db.locations, db.workoutTemplates, db.templateExercises, db.trainingBlocks], async () => {
    const s = await db.sessions.get(sessionId);
    if (!editable(s)) return;
    await change(s);
    if (s.status === 'fullført') await patchSession(sessionId, { editedAt: Date.now(), ...(s.few === undefined ? {} : { few: await fewIn(sessionId) }) });
  });
}

export const editSet = (s: SetRow, patch: Partial<SetValues & Pick<SetRow, 'feel' | 'type'>>) => edit(s.sessionId, async () => { await db.sets.update(s.id, { ...patch, updatedAt: Date.now() }); });
export const removeSet = (s: SetRow) => edit(s.sessionId, () => db.sets.delete(s.id));

/** Et nytt sett fylles ut som det forrige, eller som sist jeg gjorde øvelsen før denne økten. */
export async function newSetValues(session: Session, ex: SessionExercise): Promise<SetValues> {
  const exercise = (await db.exercises.get(ex.exerciseId))!;
  const own = await db.sets.where('sessionExerciseId').equals(ex.id).sortBy('order');
  const from = own.at(-1) ?? (await exerciseHistory(session, exercise, session.startedAt)).last[0];
  if (from) return { kg: from.kg, reps: from.reps, meters: from.meters, seconds: from.seconds };
  const { min } = goalFor(ex.targets, session.phase);
  return { kg: null, reps: exercise.type === 'distanse' || exercise.type === 'tid' ? null : min, meters: exercise.type === 'distanse' ? min : null, seconds: exercise.type === 'tid' ? min : null };
}

export const addSet = (ex: SessionExercise, values: SetValues) => edit(ex.sessionId, async (s) => {
  const all = await db.sets.where('sessionId').equals(s.id).toArray();
  const order = Math.max(-1, ...all.filter((x) => x.sessionExerciseId === ex.id).map((x) => x.order)) + 1;
  const completedAt = Math.min(Date.now(), Math.max(s.startedAt, ...all.map((x) => x.completedAt)) + 1000);
  await db.sets.add({
    ...row(), sessionId: s.id, sessionExerciseId: ex.id, exerciseId: ex.exerciseId, locationId: s.locationId, order, type: 'arbeid', ...values, rir: null, feel: null, completedAt,
  });
});

/** En økt lagt inn i etterkant fjerner ikke «Gjør vondt» fra en tidligere økt. */
async function withMark(s: Session, e: SessionExercise): Promise<SessionExercise> {
  const exercise = await db.exercises.get(e.exerciseId);
  return exercise ? { ...e, marked: (await exerciseHistory(s, exercise, s.startedAt)).pain } : e;
}

export const addExerciseTo = (sessionId: string, exerciseId: string) => edit(sessionId, async (s) => {
  const list = await sessionExercises(sessionId);
  const plain = newExercise(s, exerciseId, list.length), own = await ownTargets(s.locationId, exerciseId, plain.targets);
  const e = await withMark(s, newExercise(s, exerciseId, list.length, { ...own, restSec: await restFor(s.locationId, exerciseId, own.restSec) }));
  await db.sessionExercises.add({ ...e, plannedSets: 0 });
});

export const removeExerciseFrom = (ex: SessionExercise) => edit(ex.sessionId, async () => {
  await db.sets.where('sessionExerciseId').equals(ex.id).delete();
  await db.sessionExercises.delete(ex.id);
  await db.sessionExercises.bulkPut((await sessionExercises(ex.sessionId)).map((e, order) => ({ ...e, order })));
});

export const editExerciseNote = (ex: SessionExercise, note: string) => edit(ex.sessionId, async () => { await db.sessionExercises.update(ex.id, { note, updatedAt: Date.now() }); });

export interface Chain { id: string; now: { index: number; name: string }; would: { index: number; name: string } }
/** Det som skjer med økten: ny dato, lagring av et utkast, eller sletting (null). */
export type Change = Partial<Pick<Session, 'startedAt' | 'status'>> | null;

/** Sier fra når en endring ville gitt en annen neste økt i A/B-rekken. Rekken flyttes bare når jeg velger det. */
export async function chainFor(sessionId: string, change: Change): Promise<Chain | null> {
  const s = await db.sessions.get(sessionId);
  const loc = s && await db.locations.get(s.locationId);
  if (!s || !loc) return null;
  const [all, workouts] = await Promise.all([db.sessions.toArray(), db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order')]);
  const mine = all.filter((x) => x.locationId === loc.id);
  const before = chainIndex(mine, workouts);
  const after = chainIndex(change ? mine.map((x) => (x.id === s.id ? { ...x, ...change } : x)) : mine.filter((x) => x.id !== s.id), workouts);
  const at = (index: number) => ({ index, name: (workouts[index % workouts.length] as Workout).name });
  const now = loc.nextIndex % workouts.length;
  return after === before || after === now ? null : { id: loc.id, now: at(now), would: at(after) };
}

const setNext = async (chain: Chain | null) => { if (chain) await db.locations.update(chain.id, { nextIndex: chain.would.index, updatedAt: Date.now() }); };

/** Regner ut på nytt hvilke økter som er bonus i ukene som er berørt. Gir tilbake det som gjaldt før. */
async function refreshBonus(times: number[]): Promise<{ id: string; bonus: boolean }[]> {
  const changes = bonusChanges(await db.sessions.toArray(), times, (await db.settings.get('app'))!.weeklyGoal);
  for (const c of changes) await patchSession(c.id, { bonus: c.bonus });
  return changes.map((c) => ({ id: c.id, bonus: !c.bonus }));
}
const tables = () => [db.sessions, db.sessionExercises, db.sets, db.routineSteps, db.discarded, db.settings, db.locations];

/** Ny dato, klokkeslett eller varighet. Settene flyttes like mye, så grafer og ukesummer stemmer. `chain` flytter A/B-rekken. */
export async function setTime(sessionId: string, startedAt: number, endedAt: number | null, chain: Chain | null): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    const s = await db.sessions.get(sessionId);
    if (!editable(s)) return;
    const moved = startedAt - s.startedAt;
    await patchSession(sessionId, { startedAt, endedAt, ...(s.status === 'fullført' ? { editedAt: Date.now() } : {}) });
    if (moved) {
      await db.sets.where('sessionId').equals(sessionId).modify((x) => { x.completedAt += moved; });
      await db.sessionExercises.where('sessionId').equals(sessionId).modify((x) => { if (x.clearedAt) x.clearedAt += moved; });
    }
    await refreshBonus([s.startedAt, startedAt]);
    await setNext(chain);
  });
}

/** Starter en økt jeg gjorde tidligere, som utkast. Den teller ikke før den lagres. */
export async function createDraft(locationId: string, workoutId: string | null, startedAt: number, endedAt: number | null): Promise<string> {
  return db.transaction('rw', [db.sessions, db.sessionExercises, db.settings, db.workoutTemplates, db.templateExercises, db.trainingBlocks, db.locations, db.sets, db.exercises], async () => {
    const all = await db.sessions.toArray();
    const earlier = all.filter((s) => s.startedAt < startedAt);
    const workout = workoutId ? await db.workoutTemplates.get(workoutId) : undefined;
    const blocks = await db.trainingBlocks.orderBy('start').toArray();
    const settings = (await db.settings.get('app'))!;
    const session: Session = {
      ...row(), locationId, workoutId: workout?.id ?? null, name: workout?.name ?? 'Egen økt', startedAt, endedAt, status: 'utkast', late: true,
      phase: phaseOf(earlier, settings, startedAt), bonus: false, short: false, light: false,
      blockId: (blocks.findLast((b) => b.start <= startedAt) ?? blocks[0])?.id ?? null, rating: null, note: '', currentIndex: 0, restEndsAt: null,
    };
    await db.sessions.add(session);
    const items = workout ? await withFocus(await db.templateExercises.where('workoutId').equals(workout.id).sortBy('order'), locationId, (await currentPeriod(all)).focus) : [];
    if (workout) await db.sessionExercises.bulkAdd(await Promise.all(items.map((t, i) => withMark(session, newExercise(session, t.exerciseId, i, t)))));
    return session.id;
  });
}

export async function saveDraft(sessionId: string, counts: boolean, chain: Chain | null): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    const s = await db.sessions.get(sessionId);
    if (s?.status !== 'utkast') return;
    await patchSession(sessionId, { status: 'fullført', few: await fewIn(sessionId), ...(counts ? {} : { uncounted: true }) });
    await refreshBonus([s.startedAt]);
    if (counts) await setNext(chain);
  });
}

/** Sletter en avsluttet økt eller et utkast. Alt ligger i `discarded` til fristen for å angre er ute. */
export async function deleteSession(sessionId: string, chain: Chain | null): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    const session = await db.sessions.get(sessionId);
    if (!editable(session)) return;
    const by = { sessionId };
    const [exercises, sets, steps] = await Promise.all([db.sessionExercises.where(by).toArray(), db.sets.where(by).toArray(), db.routineSteps.where(by).toArray()]);
    await Promise.all([db.sessionExercises.where(by).delete(), db.sets.where(by).delete(), db.routineSteps.where(by).delete()]);
    await db.sessions.delete(sessionId);
    const bonus = await refreshBonus([session.startedAt]);
    await setNext(chain);
    await db.discarded.clear();
    await db.discarded.add({
      id: sessionId, at: Date.now(), name: session.name, session, exercises, sets, steps,
      deleted: { bonus, chain: chain && { id: chain.id, before: chain.now.index, after: chain.would.index } },
    });
  });
}
