import { countsInPeriod, goalFor, isBonus, isStrength, periodPosition, phaseFor, sessionsThisWeek } from '../logic/plan';
import { estimateMinutes } from '../logic/estimate';
import { lightMode } from '../logic/suggest';
import { dateKey } from '../logic/week';
import type { Exercise, Location, Phase, Settings, WorkoutTemplate } from '../types';
import { db } from './db';
import { routinesOf, stretchPlan } from './routine';
import { activeSession, sessionProgress } from './sessions';

const LIGHT = { full: 2, ett: 1, ingen: 0 } as const;

export function currentLocationId(s: Settings): string {
  return s.today?.date === dateKey(Date.now()) ? s.today.locationId : s.locationId;
}

export async function workoutView(w: WorkoutTemplate, phase: Phase, loc: Location, switchSec?: number) {
  const home = loc.id !== 'senter';
  const items = await db.templateExercises.where('workoutId').equals(w.id).sortBy('order');
  const exercises = await db.exercises.bulkGet(items.map((i) => i.exerciseId));
  const rows = items.map((t, n) => {
    const exercise = exercises[n] as Exercise;
    // Egen hviletid går foran den i programmet.
    const template = { ...t, restSec: loc.rest?.[t.exerciseId] ?? t.restSec };
    return { exercise, template, standardRest: t.restSec, goal: goalFor(t, phase) };
  });
  const minutes = estimateMinutes(rows.map((r, n) => ({
    targets: r.template, perSide: r.exercise.perSide, lightSets: LIGHT[lightMode(n, r.exercise.equipment, home)],
  })), routinesOf(w, loc, switchSec), phase);
  return { workout: w, rows, minutes };
}

export async function todayView() {
  const settings = (await db.settings.get('app'))!;
  const now = Date.now();
  const [locations, sessions, active, block] = await Promise.all([
    db.locations.toArray(), db.sessions.toArray(), activeSession(), db.trainingBlocks.orderBy('start').last(),
  ]);
  // Med en uferdig økt vises stedet og innholdet for den.
  const loc = locations.find((l) => l.id === (active?.locationId ?? currentLocationId(settings))) ?? locations[0]!;
  const workouts = await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order');
  const phase = phaseFor(sessions, settings.easySessions);
  const length = block?.length ?? 16;
  const next = workouts.find((w) => w.id === active?.workoutId) ?? workouts[loc.nextIndex % workouts.length]!;
  const period = periodPosition(sessions, length);
  const firstPeriod = sessions.filter(countsInPeriod).length < length;
  const finished = sessions.filter((s) => s.status === 'fullført' && isStrength(s)).length;
  return {
    progress: active && await sessionProgress(active),
    settings, locations: locations.sort((a, b) => b.id.localeCompare(a.id)), loc, active, workouts, phase,
    next: await workoutView(next, phase, loc, settings.switchSec),
    week: sessionsThisWeek(sessions, now), bonus: isBonus(sessions, now, settings.weeklyGoal),
    period: { position: period, length, easy: firstPeriod ? settings.easySessions : 0 },
    stretch: [10, 20].map((minutes) => ({ minutes, about: stretchPlan(loc, workouts, minutes, settings.switchSec).minutes })),
    backupDue: finished - settings.sessionsAtBackup >= 10,
  };
}

/** Bytter sted. `onlyToday` lar det vanlige stedet stå. */
export async function setLocation(id: string, onlyToday: boolean): Promise<void> {
  const settings = await db.settings.get('app');
  if (settings?.locationId === id) onlyToday = false;
  await db.settings.update('app', onlyToday
    ? { today: { locationId: id, date: dateKey(Date.now()) }, updatedAt: Date.now() }
    : { locationId: id, today: null, updatedAt: Date.now() });
}

/** Alt som trengs for å vise én øvelse i en økt: forrige gang, notat og smertemarkering. */
export async function exerciseHistory(sessionId: string, locationId: string, exercise: Exercise) {
  const anywhere = exercise.type === 'kroppsvekt';
  const prior = await db.sets.where('[exerciseId+completedAt]').between([exercise.id, 0], [exercise.id, Infinity]).reverse()
    .filter((s) => s.sessionId !== sessionId && s.type === 'arbeid' && (anywhere || s.locationId === locationId)).first();
  const last = prior
    ? (await db.sets.where('sessionExerciseId').equals(prior.sessionExerciseId).sortBy('order')).filter((s) => s.type === 'arbeid') : [];
  const earlier = (await db.sessionExercises.where('exerciseId').equals(exercise.id).toArray())
    .filter((e) => e.sessionId !== sessionId).sort((a, b) => b.createdAt - a.createdAt);
  return { last, lastAt: prior?.completedAt ?? null, note: earlier.find((e) => e.note)?.note ?? '', pain: earlier[0]?.pain ?? null };
}
