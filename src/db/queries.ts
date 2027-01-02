import { easyBars, cardioThisWeek, goalFor, isBonus, isStrength, periodPosition, restartState, sessionsThisWeek, strengthRun } from '../logic/plan';
import { readinessOf, setsToday } from '../logic/form';
import { estimateMinutes } from '../logic/estimate';
import { LIGHT, lightMode } from '../logic/suggest';
import { STEADY } from '../data/extras';
import { accessEnd, accessStart } from '../logic/access';
import { endState, moveTo } from '../logic/move';
import { longStop } from '../logic/extras';
import { easySets, easyWeekLeft, type Focus } from '../logic/periods';
import { byPlace } from '../logic/place';
import { dateKey } from '../logic/week';
import type { Access, Exercise, Location, Phase, Readiness, RoutinePart, Settings, TemplateExercise, WorkoutTemplate } from '../types';
import { endedAnswered, patchAccess } from './access';
import { db } from './db';
import { pathsNow } from './paths';
import { currentPeriod, withFocus } from './periods';
import { routinesIn, stretchPlan } from './routine';
import { isSmall, type Size, sizeNow } from '../logic/size';
import { skipsNow } from './skips';
import { activeSession, formToday, longExtras, restIn, sessionProgress, sizedItems, withSteps } from './sessions';


export function currentLocationId(s: Settings): string {
  return s.today?.date === dateKey(Date.now()) ? s.today.locationId : s.locationId;
}

export async function workoutView(w: WorkoutTemplate, phase: Phase, loc: Location, switchSec?: number, readiness: Readiness | null = null, size: Size = 'full', plan: { focus: Focus; easyWeek?: boolean } = { focus: 'grunnstyrke' }, all = false) {
  const small = isSmall(size), settings = (await db.settings.get('app'))!;
  const usual = await withSteps(await withFocus(await sizedItems(w.id, phase, all ? 'full' : size, settings), loc.id, plan.focus), settings, all || phase === 'rolig' || !!plan.easyWeek || readiness === 'dårlig');
  const extras = size === 'lang' ? longExtras(w, usual, loc, await db.exercises.toArray(), settings.profile) : null;
  const items = [...usual, ...(extras?.rows ?? [])];
  const setsNow = (n: number) => setsToday(plan.easyWeek ? easySets(n) : n, readiness);
  const exercises = await db.exercises.bulkGet(items.map((i) => i.exerciseId));
  const rows = items.map((t, n) => {
    const exercise = exercises[n] as Exercise;
    // Egen hviletid går foran den i programmet.
    const template = { ...t, sets: setsNow(t.sets), easySets: setsNow(t.easySets), restSec: restIn(loc, t.exerciseId, t.restSec, small) };
    return { exercise, template, standardRest: t.restSec, goal: goalFor(template, phase), extra: n >= usual.length };
  });
  const parts = routinesIn({ short: false, long: size === 'lang', size: small ? size : undefined }, w, size === 'lang' ? await db.workoutTemplates.where('programId').equals(w.programId).sortBy('order') : [], loc, switchSec);
  // Tøyingen i Liten og spinningen i Middels er frivillig, så tiden er uten dem.
  const before = parts.filter((r) => (size === 'liten' ? r.part === 'oppvarming' : size === 'middels' ? r.part !== 'kondisjon' : true));
  const stop = extras && longStop({ poor: readiness === 'dårlig', easyWeek: !!plan.easyWeek, extras: extras.ids.length });
  return { workout: w, size, rows, before, stop, minutes: minutesOfRows(rows, before, loc.id, phase), extras: extras && { ...extras, pool: (await db.exercises.bulkGet(extras.pool)) as Exercise[] } };
}

export type ViewRow = { exercise: Exercise; template: TemplateExercise; standardRest: number; goal: ReturnType<typeof goalFor>; extra: boolean };
/** Anslått tid for øvelsene, med delene som regnes med. Brukes også mens jeg velger øvelser. */
export const minutesOfRows = (rows: ViewRow[], parts: { part: RoutinePart; minutes: number }[], place: string, phase: Phase) => estimateMinutes(rows.map((r, n) => ({
  targets: r.template, perSide: r.exercise.perSide, lightSets: LIGHT[lightMode(n, r.exercise.equipment, place !== 'senter')],
  ...(STEADY.has(r.exercise.id) ? { setSec: r.goal.max * (r.exercise.perSide ? 2 : 1) + 15 } : {}),
})), parts, phase);

/** Har økten spinning som en fast del? Da legges det ikke til annen kondisjon. */
export const spins = (w: WorkoutTemplate): boolean => w.routines.some((r) => r.part === 'kondisjon' && r.moves?.length !== 0);

export async function todayView() {
  const settings = (await db.settings.get('app'))!;
  const now = Date.now();
  const [locations, sessions, active] = await Promise.all([db.locations.toArray(), db.sessions.toArray(), activeSession()]);
  // Med en uferdig økt vises stedet og innholdet for den.
  const loc = locations.find((l) => l.id === (active?.locationId ?? currentLocationId(settings))) ?? locations[0]!;
  const workouts = await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order');
  const easy = restartState(sessions, settings, now), phase: Phase = easy.left > 0 ? 'rolig' : 'styrke';
  const { length, focus, number, choices } = await currentPeriod(sessions);
  const easyLeft = easyWeekLeft(settings.easyWeek, sessions), plan = { focus, easyWeek: active ? !!active.easyWeek : easyLeft > 0 };
  const next = workouts.find((w) => w.id === active?.workoutId) ?? workouts[loc.nextIndex % workouts.length]!;
  const period = periodPosition(sessions, length);
  const usual = locations.find((l) => l.id === settings.locationId), end = usual && (usual.id === 'senter' ? accessEnd(usual.access, now) : endState(usual, settings.locationId, now));
  const gym = locations.find((l) => l.id === 'senter'), start = !active && gym && usual && usual.id !== 'senter' ? accessStart(gym.access, usual.arrivedAt, now) : null;
  const form = formToday(settings);
  const wanted = sizeNow(settings, dateKey(now)), view = (w: WorkoutTemplate, s: Size, all = false) => workoutView(w, phase, loc, settings.switchSec, readinessOf(form), s, plan, all);
  const sizes = await Promise.all((['liten', 'middels', 'full'] as const).map((s) => view(next, s))), long = await Promise.all(workouts.map((w) => view(w, 'lang')));
  // Kan ikke lang økt gjøres i dag, vises den vanlige, og grunnen.
  const mine = long.find((l) => l.workout.id === next.id)!, noLong = wanted === 'lang' ? mine.stop : null, size: Size = noLong ? settings.size ?? 'full' : wanted;
  const chosen = size === 'lang' ? mine : sizes.find((s) => s.size === size)!, longCardio = size === 'lang' && !spins(next) ? settings.sizeToday?.cardio : undefined;
  return {
    progress: active && await sessionProgress(active),
    settings, locations: locations.sort(byPlace), loc, active, workouts, phase,
    form, easy,
    next: chosen, size, sizes, noLong, longCardio, minutes: chosen.minutes.total + (longCardio?.minutes ?? 0),
    /** Hele økten med korte pauser, til «Bare noen øvelser». */
    pick: await view(next, 'liten', true),
    long,
    skips: active ? [] : await skipsNow(chosen, loc, settings, sessions),
    end: end && { ...end, access: (end as { access?: Access }).access, from: usual, to: moveTo(locations, usual.id) }, paths: active ? [] : await pathsNow(),
    /** En tilgang som har startet mens jeg trener et annet sted. */
    start,
    /** Perioden som nettopp er ferdig, til jeg har valgt noe eller gjort neste vanlige økt. */
    review: !active && number > 1 && period === 1 && choices.length === 0 ? number - 1 : null, easyLeft: active ? 0 : easyLeft,
    cardio: settings.cardioGoal ? { done: cardioThisWeek(sessions, now), goal: settings.cardioGoal } : null,
    /** Rådet om høyst to styrkedager på rad gjelder når jeg trener fire dager i uka. */
    inRow: !active && settings.weeklyGoal >= 4 && strengthRun(sessions, now) >= 2 ? strengthRun(sessions, now) : 0,
    week: sessionsThisWeek(sessions, now), bonus: isBonus(sessions, now, settings.weeklyGoal),
    period: { position: period, length, easy: number === 1 ? easyBars(sessions, settings) : 0 },
    stretch: [10, 20].map((minutes) => ({ minutes, about: stretchPlan(loc, workouts, minutes, settings.switchSec).minutes })),
  };
}

/** Påminnelsen om sikkerhetskopi, som vises etter økten. */
export async function backupDue(): Promise<boolean> {
  const [sessions, settings] = await Promise.all([db.sessions.toArray(), db.settings.get('app')]);
  return sessions.filter((s) => s.status === 'fullført' && isStrength(s)).length - (settings?.sessionsAtBackup ?? 0) >= 10;
}

/** Hva som endres i neste økt når rolig start avsluttes. Leser bare. */
export async function easyPreview() {
  const settings = (await db.settings.get('app'))!, [sessions, active] = await Promise.all([db.sessions.toArray(), activeSession()]);
  const loc = (await db.locations.get(currentLocationId(settings)))!, workouts = await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order');
  const at = workouts.findIndex((w) => w.id === active?.workoutId), w = workouts[(at < 0 ? loc.nextIndex : at + 1) % workouts.length]!, { focus } = await currentPeriod(sessions);
  const [now, then] = await Promise.all((['rolig', 'styrke'] as const).map((phase) => workoutView(w, phase, loc, settings.switchSec, null, sizeNow(settings, dateKey(Date.now())), { focus })));
  return { name: w.name, minutes: [now!.minutes.total, then!.minutes.total], rows: then!.rows.map((r) => ({ id: r.exercise.id, name: r.exercise.name, from: now!.rows.find((x) => x.exercise.id === r.exercise.id)?.goal.sets ?? null, to: r.goal.sets })) };
}

/** Bytter sted. `onlyToday` lar det vanlige stedet stå. */
export async function setLocation(id: string, onlyToday: boolean): Promise<void> {
  const settings = await db.settings.get('app');
  if (settings?.locationId === id) onlyToday = false;
  if (!onlyToday && settings && settings.locationId !== id) {
    const to = await db.locations.get(id), now = Date.now();
    // Bytter jeg tilbake til et sted etter sluttdatoen, har jeg alt svart på spørsmålet.
    const passed = !!to?.endDate && to.endDate <= dateKey(now);
    await db.locations.update(id, { arrivedAt: now, ...(id === 'senter' ? { access: endedAnswered(to?.access, now) } : {}), ...(passed ? { endAnswered: to.endDate! } : {}), updatedAt: now });
  }
  await db.settings.update('app', onlyToday
    ? { today: { locationId: id, date: dateKey(Date.now()) }, updatedAt: Date.now() }
    : { locationId: id, today: null, updatedAt: Date.now() });
}

/** Svaret på spørsmålet om sluttdatoen. Uten bytte blir jeg på stedet, og appen spør ikke igjen. */
export async function answerEnd(from: Location, moveToId: string | null, accessId?: string): Promise<void> {
  await db.transaction('rw', db.locations, db.settings, async () => {
    if (accessId) await patchAccess(accessId, { endAnswered: true });
    else await db.locations.update(from.id, { endAnswered: from.endDate ?? undefined, updatedAt: Date.now() });
    if (moveToId) await setLocation(moveToId, false);
  });
}
/** «Ikke nå» før datoen: varselet er borte til selve dagen. */
export const dismissWarning = (from: Location, date: string, accessId?: string) => (accessId ? patchAccess(accessId, { warnAnswered: date }) : db.locations.update(from.id, { warnAnswered: date, updatedAt: Date.now() }));
/** Svaret når en ny tilgang har startet. */
export async function answerStart(accessId: string, move: boolean): Promise<void> {
  await db.transaction('rw', db.locations, db.settings, async () => {
    await patchAccess(accessId, { startAnswered: true });
    if (move) await setLocation('senter', false);
  });
}
/** Husker dagen spørsmålet først ble vist, så hele spørsmålet ikke kommer igjen hver dag. */
export const markEndAsked = (id: string) => db.locations.where('id').equals(id).modify((l) => { l.endAsked ??= dateKey(Date.now()); });
export const setEndDate = (id: string, endDate: string | null) => db.locations.update(id, { endDate, endAnswered: undefined, endAsked: undefined, endEdited: true, updatedAt: Date.now() });

/** Alt jeg trenger for å gjøre klart et sted: øktene slik de blir, og stedet med utstyret. */
export async function prepareView(id: string) {
  const [settings, loc, locations] = await Promise.all([db.settings.get('app'), db.locations.get(id), db.locations.toArray()]);
  if (!settings || !loc) return null;
  const { focus } = await currentPeriod(await db.sessions.toArray());
  const workouts = await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order');
  return { loc, from: locations.find((l) => l.id === settings.locationId && l.id !== id), workouts: await Promise.all(workouts.map((w) => workoutView(w, 'styrke', loc, settings.switchSec, null, 'full', { focus }))) };
}
