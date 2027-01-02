import { readinessOf } from '../logic/form';
import { isStrength } from '../logic/plan';
import { muchOn } from '../logic/joints';
import { skippedOften, type Turn } from '../logic/size';
import { options } from '../logic/setup';
import type { Exercise, Location, Session, Settings, TemplateExercise } from '../types';
import { db } from './db';

export interface Skip { exercise: Exercise; /** Øvelser som kan stå der i stedet. */ to: string[]; /** Kan tas ut uten at en økt blir tom. */ canRemove: boolean }

/** Øvelsene i neste økt som er hoppet over tre ganger på rad på dette stedet. Trinnene i «Trinn for trinn» styres der. Leser bare. */
export async function skipsNow(next: { rows: { exercise: Exercise; template: TemplateExercise }[] }, loc: Location, settings: Settings, sessions: Session[]): Promise<Skip[]> {
  const rows = next.rows.filter((r) => !r.template.path && !r.template.on), ids = rows.map((r) => r.exercise.id);
  // Bare økter fra etter at spørsmålet kom. Dårlige dager og hovne ledd regnes ikke med.
  const known = new Map(sessions.filter((s) => s.status === 'fullført' && isStrength(s) && !s.uncounted && !s.late && s.few !== undefined && s.locationId === loc.id && !s.light && !s.form?.swollen && readinessOf(s.form) !== 'dårlig').map((s) => [s.id, s.startedAt]));
  if (!ids.length || known.size < 3) return [];
  const exs = (await db.sessionExercises.where('exerciseId').anyOf(ids).toArray()).filter((e) => known.has(e.sessionId) && !e.extra);
  const sets = new Set((await db.sets.where('sessionExerciseId').anyOf(exs.map((e) => e.id)).toArray()).map((s) => s.sessionExerciseId));
  const turns = exs.sort((a, b) => known.get(b.sessionId)! - known.get(a.sessionId)!).map((e): Turn => ({ exerciseId: e.exerciseId, done: sets.has(e.id), excused: !!e.pain || (!!e.marked && !e.clearedAt) }));
  const found = skippedOften(ids, turns, settings.skipAsked);
  if (!found.length) return [];
  const workouts = await db.workoutTemplates.where('programId').equals(loc.programId).primaryKeys(), all = await db.templateExercises.where('workoutId').anyOf(workouts).toArray();
  const joints = settings.profile?.joints ?? [], avoid = settings.profile?.avoid ?? [];
  return found.map((id) => {
    const mine = workouts.map((w) => all.filter((t) => t.workoutId === w)).filter((l) => l.some((t) => t.exerciseId === id)), taken = [...new Set(mine.flat().map((t) => t.exerciseId))];
    return { exercise: rows.find((r) => r.exercise.id === id)!.exercise, canRemove: mine.every((l) => l.length > 1),
      to: options(id, taken, { id: loc.id, answers: { joints, avoid }, loc }, { all: true }).filter((c) => muchOn(c, joints).length <= muchOn(id, joints).length) };
  });
}

/** «Behold»: appen spør ikke om disse øvelsene igjen. */
export const keepSkipped = (ids: string[]) => db.settings.where('id').equals('app').modify((s) => { s.skipAsked = { ...s.skipAsked, ...Object.fromEntries(ids.map((id) => [id, Date.now()])) }; s.updatedAt = Date.now(); });
