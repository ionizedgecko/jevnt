import { buildPrompt, type Hints, type Part, type Prompt, type Weeks } from '../logic/prompt';
import type { Exercise, Location, Session, Settings } from '../types';
import { db, row } from './db';
import { currentLocationId } from './queries';
import { formToday, sessionExercises } from './sessions';

const WEEK = 7 * 86_400_000;
const recentIn = (sessions: Session[], weeks: number, now: number) => sessions.filter((s) => s.status === 'fullført' && s.startedAt >= now - weeks * WEEK && s.startedAt <= now);

/** Stedet der øvelsen sist ble gjort. Ellers stedet som er valgt i dag. */
async function placeFor(settings: Settings, exerciseId: string | null): Promise<Location> {
  const last = exerciseId ? await db.sets.where('[exerciseId+completedAt]').between([exerciseId, 0], [exerciseId, Infinity]).last() : undefined;
  return ((last && await db.locations.get(last.locationId)) ?? await db.locations.get(currentLocationId(settings)))!;
}

/** Det skjermen trenger for å vise valgene. Ingenting av dette blir med i teksten av seg selv. */
export async function claudeView(weeks: Weeks, exerciseId: string | null) {
  const settings = (await db.settings.get('app'))!;
  const now = Date.now(), recent = recentIn(await db.sessions.toArray(), weeks, now);
  const exs = await db.sessionExercises.where('sessionId').anyOf(recent.map((s) => s.id)).toArray();
  const painful = new Set(exs.filter((e) => e.pain).map((e) => e.sessionId));
  const hints: Hints = { formSessions: recent.filter((s) => s.light).length, painSessions: recent.filter((s) => painful.has(s.id) || !!s.cardio?.worse?.length).length };
  return {
    goals: settings.goals ?? '', hints, exercise: exerciseId ? await db.exercises.get(exerciseId) : undefined, place: (await placeFor(settings, exerciseId)).name,
    questions: await db.questions.orderBy('createdAt').reverse().toArray(),
  };
}

export async function makePrompt(o: { question: string; parts: ReadonlySet<Part>; weeks: Weeks; exerciseId: string | null }): Promise<Prompt> {
  const settings = (await db.settings.get('app'))!, now = Date.now();
  const [sessions, exercises, places, block, place] = await Promise.all([db.sessions.toArray(), db.exercises.toArray(), db.locations.toArray(), db.trainingBlocks.orderBy('start').last(), placeFor(settings, o.exerciseId)]);
  const recent = recentIn(sessions, o.weeks, now);
  const exs = (await Promise.all(recent.map((s) => sessionExercises(s.id)))).flat();
  // Rekorder bygger på alt som er gjort av øvelsene som er med. Resten av settene trengs bare for øktene i valgt tid.
  const ids = [...new Set([...exs.map((e) => e.exerciseId), ...(o.exerciseId ? [o.exerciseId] : [])])];
  const sets = o.parts.has('rekorder') ? (await Promise.all(ids.map((id) => db.sets.where('[exerciseId+completedAt]').between([id, 0], [id, Infinity]).toArray()))).flat()
    : await db.sets.where('sessionId').anyOf(recent.map((s) => s.id)).toArray();
  const workouts = await db.workoutTemplates.where('programId').equals(place.programId).toArray();
  const templates = await db.templateExercises.where('workoutId').anyOf(workouts.map((w) => w.id)).toArray();
  return buildPrompt({
    ...o, now, settings, period: { length: block?.length ?? 16, focus: block?.focus ?? 'grunnstyrke' }, place, places, sessions, exs, sets, exercises: exercises as Exercise[], workouts, templates, form: formToday(settings),
  });
}

export const setGoals = (goals: string) => db.settings.update('app', { goals, updatedAt: Date.now() });

/** Lagrer spørsmålet når teksten er kopiert eller delt. Gjør jeg det flere ganger, oppdateres den samme raden. */
export async function saveQuestion(id: string, question: string, prompt: string): Promise<void> {
  const old = await db.questions.get(id);
  await db.questions.put({ ...row(id), ...(old ? { createdAt: old.createdAt } : {}), question, prompt });
}
export const deleteQuestion = (id: string): Promise<void> => db.questions.delete(id);
