import { easySets, easyWeekLeft } from '../logic/periods';
import { goalFor, phaseFor } from '../logic/plan';
import { propose } from '../logic/progression';
import { scaleFor } from '../logic/weights';
import type { Exercise, Location, Readiness, Session, SessionExercise, Settings, Targets } from '../types';
import { STEADY } from '../data/extras';
import { db } from './db';
import { exerciseHistory } from './history';
import { currentPeriod, withFocus } from './periods';

/** Det samme forslaget som neste økt ville vist nå, og hvor mange sett det blir. */
export async function proposalFor(exercise: Exercise, place: Location, targets: Targets, sessions: Session[], settings: Settings, readiness: Readiness | null) {
  const phase = phaseFor(sessions, settings.easySessions, settings.easyRestart?.at, settings.easySkipped), goal = goalFor(targets, phase), easyWeek = easyWeekLeft(settings.easyWeek, sessions) > 0;
  const history = await exerciseHistory({ id: '', locationId: place.id }, exercise);
  return {
    sets: easyWeek ? easySets(goal.sets) : goal.sets,
    proposal: propose({
      type: exercise.type, scale: scaleFor(place, exercise), phase, slow: targets.slow, steady: STEADY.has(exercise.id), goal, now: Date.now(), history: history.past, strength: history.strength,
      readiness, pain: !!history.pain, reference: history.foreign ? undefined : place.references[exercise.id], other: history.other, easyWeek, arrivedAt: history.arrivedAt,
    }),
  };
}

/** Forslagene til neste gang for øvelsene jeg gjorde i økten. Målene hentes fra programmet når øvelsen er med der. */
export async function nextTime(session: Session, exs: SessionExercise[], exercises: Exercise[], place: Location, sessions: Session[]) {
  const settings = (await db.settings.get('app'))!, { focus } = await currentPeriod(sessions);
  const workouts = await db.workoutTemplates.where('programId').equals(place.programId).primaryKeys();
  const rows = await withFocus(await db.templateExercises.where('workoutId').anyOf(workouts).toArray(), place.id, focus);
  return new Map(await Promise.all(exs.map(async (e, i) => {
    const mine = rows.filter((t) => t.exerciseId === e.exerciseId && !!t.slow === !!e.targets.slow);
    const targets = mine.find((t) => t.workoutId === session.workoutId) ?? mine[0] ?? e.targets;
    return [e.id, await proposalFor(exercises[i]!, place, targets, sessions, settings, null)] as const;
  })));
}
