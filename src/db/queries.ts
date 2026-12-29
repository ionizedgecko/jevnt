import { goalFor, isBonus, periodPosition, phaseFor, sessionsThisWeek } from '../logic/plan';
import { estimateMinutes } from '../logic/estimate';
import { lightMode } from '../logic/suggest';
import { dateKey } from '../logic/week';
import type { Exercise, Phase, Settings, WorkoutTemplate } from '../types';
import { db } from './db';
import { activeSession } from './sessions';

const LIGHT = { full: 2, ett: 1, ingen: 0 } as const;

export function currentLocationId(s: Settings): string {
  return s.today?.date === dateKey(Date.now()) ? s.today.locationId : s.locationId;
}

export async function workoutView(w: WorkoutTemplate, phase: Phase, home: boolean) {
  const items = await db.templateExercises.where('workoutId').equals(w.id).sortBy('order');
  const exercises = await db.exercises.bulkGet(items.map((i) => i.exerciseId));
  const rows = items.map((t, n) => {
    const exercise = exercises[n] as Exercise;
    return { exercise, template: t, goal: goalFor(t, phase) };
  });
  const minutes = estimateMinutes(rows.map((r, n) => ({
    targets: r.template, perSide: r.exercise.perSide, lightSets: LIGHT[lightMode(n, r.exercise.equipment, home)],
  })), w.routines, phase);
  return { workout: w, rows, minutes };
}

export async function todayView() {
  const settings = (await db.settings.get('app'))!;
  const now = Date.now();
  const [locations, sessions, active, block] = await Promise.all([
    db.locations.toArray(), db.sessions.toArray(), activeSession(), db.trainingBlocks.orderBy('start').last(),
  ]);
  const loc = locations.find((l) => l.id === currentLocationId(settings)) ?? locations[0]!;
  const workouts = await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order');
  const phase = phaseFor(sessions, settings.easySessions);
  const length = block?.length ?? 16;
  const next = workouts[loc.nextIndex % workouts.length]!;
  const finished = sessions.filter((s) => s.status === 'fullført').length;
  return {
    settings, locations: locations.sort((a, b) => b.id.localeCompare(a.id)), loc, active, workouts, phase,
    next: await workoutView(next, phase, loc.id !== 'senter'),
    week: sessionsThisWeek(sessions, now), bonus: isBonus(sessions, now, settings.weeklyGoal),
    period: { position: periodPosition(sessions, length), length },
    backupDue: finished - settings.sessionsAtBackup >= 10,
  };
}

/** Bytter sted. `onlyToday` lar det vanlige stedet stå. */
export async function setLocation(id: string, onlyToday: boolean): Promise<void> {
  await db.settings.update('app', onlyToday
    ? { today: { locationId: id, date: dateKey(Date.now()) }, updatedAt: Date.now() }
    : { locationId: id, today: null, updatedAt: Date.now() });
}
