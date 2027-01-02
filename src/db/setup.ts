import { LADDERS } from '../data/ladders';
import { DEFAULT_MOVES, DEFAULT_ROUNDS, MARCH } from '../data/moves';
import { PROGRAMS } from '../data/programs';
import { isStrength, easyLeftOf } from '../logic/plan';
import { type BasePlace, type Known, placesFor, placeWith, type Proposal, targetsAs } from '../logic/setup';
import { type GearChange, withPicks } from '../logic/gear';
import type { Kit, KitForm } from '../logic/kit';
import type { Answers, Location, Previous, Routine, Settings, TemplateExercise } from '../types';
import { type AccessForm, endedAnswered, saveAccess } from './access';
import { db, row } from './db';
import { syncPaths } from './paths';
import { currentPeriod, programRows, restoreRows } from './periods';
import { currentLocationId } from './queries';
import { known as movesOf, listFor } from './routine';
import { pushStep } from './seed';

/** Det forslaget bygger på: standardøktene, trinnene mine og utstyret. Leser bare. */
export async function setupView() {
  const [settings, locations, templates, sessions, rows] = await Promise.all([db.settings.get('app'), db.locations.toArray(), db.workoutTemplates.toArray(), db.sessions.toArray(), db.templateExercises.toArray()]);
  const s = settings!, used = sessions.some((x) => isStrength(x));
  const bases: BasePlace[] = PROGRAMS.map((p) => {
    const loc = locations.find((l) => l.id === p.locationId);
    return { id: p.locationId, rounds: DEFAULT_ROUNDS[p.locationId] ?? 1, stretch: loc?.stretch, workouts: p.workouts.map((w) => {
      const mine = templates.find((t) => t.id === w.id) ?? { id: w.id, routines: w.routines };
      return { id: w.id, name: w.name, items: w.items, routines: mine.routines.map((r) => ({ part: r.part, moves: movesOf(standardList(w.id, r, loc)) })) };
    }) };
  });
  const push = await pushStep(s.locationId), pull = LADDERS.pull.steps.slice(2).findLast((x) => rows.some((r) => r.exerciseId === x.id))?.id;
  // Knestående er standarden, og sier ikke noe om hva jeg har valgt.
  const k: Known = { ...(push && (used || push !== 'pushup-knestaende') ? { push } : {}), ...(pull ? { pull } : {}), places: [s.locationId], main: used || s.profile ? currentLocationId({ ...s, today: null }) : 'uten', days: used || s.profile ? s.weeklyGoal : 2, locations, used, switchSec: s.switchSec, size: s.size ?? 'full' };
  return { settings: s, access: locations.find((l) => l.id === 'senter')?.access, known: k, bases, used, /** Appen har alt et program som er valgt. */ old: used || s.setup !== 'ny', easy: easyLeftOf(sessions, s) > 0, focus: (await currentPeriod(sessions)).focus, active: sessions.some((x) => x.status === 'aktiv') };
}
export type SetupView = Awaited<ReturnType<typeof setupView>>;

/** Svarene fra forrige gang. Uten dem fylles sted, dager og utstyr ut fra det jeg bruker nå. */
export function firstAnswers(v: SetupView, mode: Answers['mode']): Answers {
  if (v.settings.profile) {
    const { at: _at, start, time: _time, ...a } = v.settings.profile;
    // Starten gjaldt den gangen. Er appen i bruk, foreslås «Fortsett der jeg er».
    return { ...a, size: v.known.size, ...(v.used ? {} : { start }), mode };
  }
  if (!v.used) return { mode, size: v.known.size };
  return { mode, size: v.known.size, places: [v.known.main], main: v.known.main, days: Math.min(4, Math.max(1, v.known.days)) as 1 | 2 | 3 | 4 };
}

/** Listen for delen, med spinning og tredemølle som i standarden når oppsettet tok dem ut. */
function standardList(workoutId: string, r: Routine, loc?: Location): string[] {
  const all = DEFAULT_MOVES[workoutId]?.[r.part] ?? [];
  if (r.part === 'kondisjon' && r.moves?.length === 0) return all;
  if (r.part === 'oppvarming' && isMarch(r)) return loc?.has?.['tredemølle'] === false ? MARCH : all;
  return listFor({ id: workoutId, routines: [] }, r);
}
const isMarch = (r: Routine) => JSON.stringify(r.moves) === JSON.stringify(MARCH);

function routinesWith(workoutId: string, routines: Routine[], loc: Pick<Location, 'has'>, spin: boolean): Routine[] {
  return routines.map((r) => {
    const { moves, swaps, ...rest } = r;
    if (r.part === 'kondisjon') return spin ? (moves?.length === 0 ? rest : r) : { ...rest, moves: [] };
    if (r.part !== 'oppvarming' || !DEFAULT_MOVES[workoutId]?.oppvarming?.includes('tredemolle')) return r;
    if (loc.has?.['tredemølle'] === false) return !moves || moves.includes('tredemolle') ? { ...rest, moves: MARCH, swaps: { marsj: 'tredemolle' } } : r;
    return isMarch(r) ? rest : r;
  });
}

const SETTINGS = ['locationId', 'today', 'weeklyGoal', 'size', 'sizeToday', 'easySkipped', 'easyRestart', 'easyEnd', 'easyDeclined', 'cardioGoal', 'profile'] as const;
const PLACE = ['has', 'band', 'stretch', 'extras', 'pullAsked', 'arrivedAt', 'endAnswered'] as const;
const pick = <T extends object, K extends keyof T>(x: T, keys: readonly K[]): Pick<T, K> => Object.fromEntries(keys.map((k) => [k, x[k]])) as Pick<T, K>;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const tables = () => [db.settings, db.locations, db.workoutTemplates, db.templateExercises, db.sessions];

/**
 * «Bruk programmet». Alt skjer i én transaksjon, og det som gjaldt før, lagres så det kan hentes tilbake.
 * Økter, sett, vekter, rekorder og perioden røres ikke. En økt som pågår, har sin egen kopi av øvelsene.
 */
export async function useProgram(answers: Answers, plan: Proposal, access?: AccessForm): Promise<void> {
  await applyProgram(answers, plan, access);
  await syncPaths();
}
async function applyProgram(answers: Answers, plan: Proposal, access?: AccessForm): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    // Tilgangen er ikke en del av programmet, så «Forrige program» rører den ikke.
    if (access && answers.places?.includes('senter')) await saveAccess(access);
    const now = Date.now(), s = (await db.settings.get('app'))!, sessions = await db.sessions.toArray(), used = sessions.some((x) => isStrength(x));
    const previous: Previous = { at: now, settings: pick(s, SETTINGS), programs: [], routines: [], locations: [] };
    const { ids, main } = placesFor(answers, { main: plan.main });
    for (const id of ids) {
      const loc = await db.locations.get(id), p = plan.places.find((x) => x.id === id);
      if (!loc || !p) continue;
      const list = await programRows(loc.programId), with_ = placeWith(answers, loc);
      previous.programs.push({ programId: loc.programId, list });
      const fresh: TemplateExercise[] = p.workouts.flatMap((w) => w.rows.map((r, order) => ({ ...row(), workoutId: w.id, order, exerciseId: r.exerciseId, ...r.targets, ...(r.afterEasy ? { afterEasy: true } : {}) })));
      await restoreRows(loc.programId, fresh);
      for (const w of p.workouts) {
        const old = await db.workoutTemplates.get(w.id);
        if (!old) continue;
        const routines = routinesWith(w.id, old.routines, with_, w.spin);
        if (same(routines, old.routines)) continue;
        previous.routines.push({ id: w.id, routines: old.routines });
        await db.workoutTemplates.update(w.id, { routines, updatedAt: now });
      }
      const stretch = p.workouts[0]?.stretch;
      await patchPlace(previous, loc, {
        ...pick(loc, PLACE), has: with_.has, band: with_.band, ...(stretch ? { stretch: Object.keys(stretch).length ? stretch : undefined } : {}), extras: undefined,
        ...(answers.gear && id === 'hjemme' && !answers.gear.includes('pullupstang') ? { pullAsked: true } : {}),
        // Som når jeg bytter sted selv: de første øktene på et nytt sted får forsiktige vekter.
        ...(id === main && main !== s.locationId && used ? { arrivedAt: now, ...(loc.endDate && loc.endDate <= new Date(now).toLocaleDateString('sv-SE') ? { endAnswered: loc.endDate } : {}) } : {}),
      }, now);
    }
    if (main === 'senter' && main !== s.locationId) await db.locations.where('id').equals('senter').modify((l) => { l.access = endedAnswered(l.access, now); });
    // Utstyr hjemme lagres også når programmet uten utstyr brukes i stedet.
    const home = answers.gear && answers.places?.includes('hjemme') && !ids.includes('hjemme') ? await db.locations.get('hjemme') : undefined;
    if (home) await patchPlace(previous, home, { ...pick(home, PLACE), has: placeWith(answers, home).has }, now);
    const easyNow = easyLeftOf(sessions, s);
    const { at: _old, ...rest } = { at: 0, ...answers };
    const patch: Partial<Settings> = {
      locationId: main, today: null, weeklyGoal: plan.days, size: plan.size, sizeToday: null, cardioGoal: plan.cardio || undefined, profile: { ...rest, at: now }, previous, setup: undefined,
      // «Fortsett der jeg er» rører verken rolig start eller perioden.
      ...(plan.start === 'fortsett' ? {} : plan.start === 'vanlig' ? { easySkipped: true, easyRestart: null } : !used ? { easySkipped: undefined, easyRestart: null, easyEnd: null } : easyNow > 0 ? {} : { easyRestart: { at: now, before: s.easyRestart ? { at: s.easyRestart.at } : null } }),
      updatedAt: now,
    };
    await db.settings.update('app', patch);
  });
}

async function patchPlace(previous: Previous, loc: Location, after: Partial<Location>, now: number): Promise<void> {
  previous.locations.push({ id: loc.id, before: pick(loc, PLACE), after: pick(after as Location, PLACE) });
  await db.locations.update(loc.id, { ...pick(after as Location, PLACE), updatedAt: now });
}

/** «Forrige program»: alt oppsettet endret, settes tilbake. Økter gjort i mellomtiden, og ting jeg har endret selv på stedet etterpå, blir stående. */
export async function usePrevious(): Promise<void> {
  await bringBack();
  await syncPaths();
}
async function bringBack(): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    const now = Date.now(), old = (await db.settings.get('app'))?.previous;
    if (!old) return;
    if (old.kind === 'utstyr') {
      for (const p of old.programs) await restoreRows(p.programId, p.list);
      await db.settings.update('app', { previous: old.older, updatedAt: now });
      return;
    }
    for (const p of old.programs) await restoreRows(p.programId, p.list);
    for (const r of old.routines) await db.workoutTemplates.update(r.id, { routines: r.routines, updatedAt: now });
    for (const l of old.locations) {
      const loc = await db.locations.get(l.id);
      if (loc) await db.locations.update(l.id, { ...Object.fromEntries(PLACE.filter((k) => same(loc[k], l.after[k])).map((k) => [k, l.before[k]])), updatedAt: now });
    }
    await db.settings.update('app', { ...pick(old.settings as Settings, SETTINGS), previous: undefined, updatedAt: now });
  });
}

/** Øvelsene hjemme og svarene som gjelder når utstyret endres. Leser bare. */
export async function gearView() {
  const loc = (await db.locations.get('hjemme'))!, s = (await db.settings.get('app'))!;
  const [rows, exercises, workouts] = await Promise.all([programRows(loc.programId), db.exercises.toArray(), db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order')]);
  return { loc, rows, answers: { joints: s.profile?.joints, avoid: s.profile?.avoid }, exercises: new Map(exercises.map((e) => [e.id, e])), workouts: new Map(workouts.map((w) => [w.id, w.name])), main: currentLocationId({ ...s, today: null }) };
}
/** Bytter bare øvelsene jeg har valgt. Det gamle programmet kan hentes tilbake, og en økt som pågår, har sin egen kopi. */
export async function swapForGear(changes: GearChange[], picks: Record<string, string>): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    const now = Date.now(), loc = (await db.locations.get('hjemme'))!, rows = await programRows(loc.programId), old = (await db.settings.get('app'))!.previous;
    const next = withPicks(rows, changes, picks);
    if (next.every((r, n) => r === rows[n])) return;
    for (const [n, r] of next.entries()) if (r !== rows[n]) await db.templateExercises.put({ ...r, updatedAt: now });
    await rememberRows(old, loc.programId, rows, now);
  });
}
async function rememberRows(old: Previous | undefined, programId: string, rows: TemplateExercise[], now: number): Promise<void> {
  const older = old?.kind === 'utstyr' ? old.older : old;
  await db.settings.update('app', { previous: { at: now, kind: 'utstyr', settings: {}, programs: [{ programId, list: rows }], routines: [], locations: [], ...(older ? { older } : {}) }, updatedAt: now });
}
/** Bytter eller tar ut (`to` null) en øvelse for godt i programmet på ett sted. Kan hentes tilbake, og økter og historikk røres ikke. En økt blir aldri tom. */
export async function changeInProgram(programId: string, from: string, to: string | null): Promise<void> {
  await db.transaction('rw', tables(), async () => {
    const now = Date.now(), rows = await programRows(programId);
    const next = rows.flatMap((r): TemplateExercise[] => {
      const mine = rows.filter((x) => x.workoutId === r.workoutId);
      if (r.exerciseId !== from || (to && mine.some((x) => x.exerciseId === to))) return [r];
      if (!to) return mine.length > 1 ? [] : [r];
      const { slow: _slow, ...rest } = r;
      return [{ ...rest, ...targetsAs(to, r), exerciseId: to, updatedAt: now }];
    });
    await restoreRows(programId, next);
    await rememberRows((await db.settings.get('app'))!.previous, programId, rows, now);
  });
}

/** Lagrer «Utstyr hjemme». Rører bare utstyret, ikke programmet eller økter. */
export async function saveKit(f: KitForm, kit: Kit): Promise<void> {
  await db.transaction('rw', db.locations, async () => {
    const at = { updatedAt: Date.now() };
    await db.locations.update('hjemme', { barbell: kit.barbell, dumbbells: kit.dumbbells, hand: kit.hand, kettlebells: kit.kettlebells, bands: kit.bands, has: { ...f.has }, kitSeen: true, ...at });
    // Strikkene er de samme uten annet utstyr. Om de brukes der, velges under Program.
    await db.locations.update('uten', { bands: f.has.strikk ? kit.bands : undefined, ...at });
  });
}

export const closeSetup = () => db.settings.update('app', { setup: undefined, updatedAt: Date.now() });
