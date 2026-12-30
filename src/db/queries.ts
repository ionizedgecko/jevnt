import { countsInPeriod, goalFor, isBonus, isStrength, periodPosition, phaseFor, sessionsThisWeek } from '../logic/plan';
import { readinessOf, setsToday } from '../logic/form';
import { estimateMinutes } from '../logic/estimate';
import { lightMode } from '../logic/suggest';
import { dateKey } from '../logic/week';
import type { Exercise, Location, Phase, Readiness, Settings, WorkoutTemplate } from '../types';
import { db } from './db';
import { routinesOf, shortRoutines, stretchPlan } from './routine';
import { activeSession, formToday, sessionProgress, shortItems } from './sessions';

const LIGHT = { full: 2, ett: 1, ingen: 0 } as const;

export function currentLocationId(s: Settings): string {
  return s.today?.date === dateKey(Date.now()) ? s.today.locationId : s.locationId;
}

export async function workoutView(w: WorkoutTemplate, phase: Phase, loc: Location, switchSec?: number, readiness: Readiness | null = null, short = false) {
  const home = loc.id !== 'senter';
  const items = short ? await shortItems(w) : await db.templateExercises.where('workoutId').equals(w.id).sortBy('order');
  const exercises = await db.exercises.bulkGet(items.map((i) => i.exerciseId));
  const rows = items.map((t, n) => {
    const exercise = exercises[n] as Exercise;
    // Egen hviletid går foran den i programmet.
    const template = { ...t, sets: setsToday(t.sets, readiness), easySets: setsToday(t.easySets, readiness), restSec: (short ? undefined : loc.rest?.[t.exerciseId]) ?? t.restSec };
    return { exercise, template, standardRest: t.restSec, goal: goalFor(template, phase) };
  });
  const minutes = estimateMinutes(rows.map((r, n) => ({
    targets: r.template, perSide: r.exercise.perSide, lightSets: LIGHT[lightMode(n, r.exercise.equipment, home, short)],
  })), short ? shortRoutines(w, loc, switchSec) : routinesOf(w, loc, switchSec), phase);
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
  const form = formToday(settings);
  const finished = sessions.filter((s) => s.status === 'fullført' && isStrength(s)).length;
  return {
    progress: active && await sessionProgress(active),
    settings, locations: locations.sort((a, b) => b.id.localeCompare(a.id)), loc, active, workouts, phase,
    form,
    next: await workoutView(next, phase, loc, settings.switchSec, readinessOf(form)),
    short: await Promise.all(workouts.map((w) => workoutView(w, phase, loc, settings.switchSec, readinessOf(form), true))),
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
