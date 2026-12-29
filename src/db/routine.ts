import { DEFAULT_MOVES, DEFAULT_ROUNDS, type Move, MOVES } from '../data/moves';
import { phaseFor } from '../logic/plan';
import { type Change, editMoves, fitStretch, planFor, secondsOf, type Step, stepsOf, waiting } from '../logic/routine';
import type { Location, Routine, RoutinePart, RoutineRun, Session, WorkoutTemplate } from '../types';
import { db, row } from './db';
import { activeSession, markRoutine, patchSession } from './sessions';

const BY_ID = new Map(MOVES.map((m) => [m.id, m]));
const known = (ids: string[]): Move[] => ids.flatMap((id) => BY_ID.get(id) ?? []);
type Workout = Pick<WorkoutTemplate, 'id' | 'routines'>;

function listFor(w: Workout, r: Routine): string[] {
  return r.moves ?? DEFAULT_MOVES[w.id]?.[r.part] ?? [];
}

const roundsFor = (loc: Location) => loc.stretch?.rounds ?? DEFAULT_ROUNDS[loc.id] ?? 1;

export interface RoutineView { part: RoutinePart; title: string; steps: Step[]; note: string | null; changed: boolean; sec: number; rounds: number; minutes: number }

/** Stegene i hver del av økten, med mine egne endringer. */
export function routinesOf(w: Workout | undefined, loc: Location): RoutineView[] {
  return (w?.routines ?? []).flatMap((r) => {
    const steps = stepsOf(planFor(known(listFor(w!, r)), roundsFor(loc), loc.stretch?.sec));
    if (!steps.length) return [];
    // Egen tekst fra startfilen, for eksempel farten på tredemøllen, gjelder bare det opprinnelige steget.
    const note = !r.moves && r.items.length === 1 ? r.items[0]! : null;
    return [{ part: r.part, title: r.title, steps, note, changed: !!r.moves, sec: loc.stretch?.sec ?? 30, rounds: roundsFor(loc), minutes: Math.round(secondsOf(steps) / 60) }];
  });
}

export function stretchView(s: Session): RoutineView[] {
  const steps = stepsOf((s.stretch?.moves ?? []).flatMap((m) => { const move = BY_ID.get(m.id); return move ? [{ move, rounds: m.rounds, sec: m.sec }] : []; }));
  return [{ part: 'toying', title: 'Tøying', steps, note: null, changed: false, sec: 30, rounds: 1, minutes: Math.round(secondsOf(steps) / 60) }];
}

/** Øvelsene for «Bare tøying»: 10 minutter bruker listen for neste økt, 20 minutter bruker alle listene på stedet. */
export function stretchPlan(loc: Location, workouts: Workout[], minutes: number) {
  const first = loc.nextIndex % Math.max(1, workouts.length);
  const ordered = [...workouts.slice(first), ...workouts.slice(0, first)].slice(0, minutes > 10 ? undefined : 1);
  const plan = fitStretch(ordered.flatMap((w) => w.routines.filter((r) => r.part === 'toying').flatMap((r) => known(listFor(w, r)))), minutes, loc.stretch?.sec);
  return { plan, minutes: Math.round(secondsOf(stepsOf(plan)) / 60) };
}

/** Starter en økt med bare tøying. Finnes det en uferdig økt, brukes den. */
export async function startStretch(locationId: string, minutes: number): Promise<void> {
  await db.transaction('rw', [db.sessions, db.settings, db.locations, db.workoutTemplates], async () => {
    if (await activeSession()) return;
    const loc = (await db.locations.get(locationId))!;
    const workouts = await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order');
    const { plan } = stretchPlan(loc, workouts, minutes);
    const settings = (await db.settings.get('app'))!;
    await db.sessions.add({
      ...row(), kind: 'tøying', locationId, workoutId: null, name: 'Tøying', startedAt: Date.now(), endedAt: null, status: 'aktiv',
      phase: phaseFor(await db.sessions.toArray(), settings.easySessions), bonus: false, short: false, light: false, blockId: null, rating: null, note: '',
      currentIndex: 0, restEndsAt: null, part: 'toying', run: null,
      stretch: { minutes, moves: plan.map((p) => ({ id: p.move.id, rounds: p.rounds, ...(p.sec ? { sec: p.sec } : {}) })) },
    });
  });
}

const stepId = (sessionId: string, part: RoutinePart, key: string) => `${sessionId}:${part}:${key}`;
const same = (a: RoutineRun | null | undefined, b: RoutineRun | null | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Lagrer steget og hvor jeg er videre, i samme transaksjon. Har noe annet endret klokken i mellomtiden, skjer ingenting.
 * `run: null` betyr at delen er ferdig.
 */
export async function saveRun(session: Session, view: RoutineView, change: Omit<Change, 'signal'> & { status?: 'fullført' | 'hoppet over'; reopen?: string }): Promise<boolean> {
  return db.transaction('rw', db.sessions, db.routineSteps, async () => {
    const now = await db.sessions.get(session.id);
    if (!now || now.status !== 'aktiv' || !same(now.run, session.run)) return false;
    const s = change.done;
    if (s) {
      await db.routineSteps.put({
        ...row(stepId(session.id, view.part, s.key)), sessionId: session.id, part: view.part, key: s.key, name: s.move.name, side: s.side,
        sec: s.sec, reps: s.move.reps ? `${s.move.reps}${s.move.unit ? ` ${s.move.unit}` : ''}` : null, status: change.status ?? 'fullført',
      });
    }
    if (change.reopen) await db.routineSteps.delete(stepId(session.id, view.part, change.reopen));
    if (!change.run) await markRoutine(session.id, view.part, view.title, 'fullført');
    // Starter jeg her, er hvilen etter siste sett over.
    await patchSession(session.id, { part: view.part, restEndsAt: null, run: change.run ? { ...change.run, part: view.part } : null });
    return true;
  });
}

/** Avslutter eller hopper over hele delen. Steg som alt er gjort, blir stående. */
export async function endPart(session: Session, view: RoutineView, status: 'fullført' | 'hoppet over'): Promise<void> {
  await db.transaction('rw', db.sessions, db.routineSteps, async () => {
    await markRoutine(session.id, view.part, view.title, status);
    await patchSession(session.id, { run: null });
  });
}

export async function restartPart(session: Session, part: RoutinePart): Promise<void> {
  await db.transaction('rw', db.sessions, db.routineSteps, async () => {
    await db.routineSteps.where('sessionId').equals(session.id).filter((s) => s.part === part).delete();
    await patchSession(session.id, { run: null });
  });
}

/** Bytter (`to`) eller fjerner en øvelse for godt, i alle øktene på stedet. Den siste i en liste blir alltid stående. */
export async function changeMove(session: Session, view: RoutineView, id: string, to: string | null): Promise<void> {
  await db.transaction('rw', [db.sessions, db.locations, db.workoutTemplates, db.routineSteps], async () => {
    const loc = (await db.locations.get(session.locationId))!;
    const edit = (list: string[]) => { const next = editMoves(list, id, to); return next.length ? next : list; };
    await db.workoutTemplates.where('programId').equals(loc.programId).modify((w) => {
      w.routines = w.routines.map((r) => {
        const list = listFor(w, r);
        return r.part === view.part && list.includes(id) ? { ...r, moves: edit(list) } : r;
      });
      w.updatedAt = Date.now();
    });
    let after: RoutineView | undefined;
    if (session.stretch) {
      const old = session.stretch.moves;
      const moves = edit(old.map((m) => m.id)).map((m) => {
        const from = old.find((x) => x.id === m) ?? old.find((x) => x.id === id)!;
        return { ...from, id: m, rounds: BY_ID.get(m)?.sec ? from.rounds : 1 };
      });
      const stretch = { ...session.stretch, moves };
      await patchSession(session.id, { stretch });
      after = stretchView({ ...session, stretch })[0];
    } else {
      after = routinesOf(session.workoutId ? await db.workoutTemplates.get(session.workoutId) : undefined, loc).find((r) => r.part === view.part);
    }
    // Fortsett på den nye øvelsen, eller på den som kommer etter den som ble fjernet.
    const order = [...new Set(view.steps.map((s) => s.move.id))];
    const following = order.slice(order.indexOf(id) + 1);
    const target = to && !order.includes(to) ? [to] : following;
    const step = target.map((m) => after?.steps.find((s) => s.move.id === m)).find((s) => s !== undefined);
    if (step) await patchSession(session.id, { run: { ...waiting(step), part: view.part } });
    else {
      await markRoutine(session.id, view.part, view.title, 'fullført');
      await patchSession(session.id, { run: null });
    }
  });
}

/** Tilbake til standardlisten for denne delen, i alle øktene på stedet. */
export async function resetMoves(session: Session, part: RoutinePart): Promise<void> {
  await db.transaction('rw', db.sessions, db.locations, db.workoutTemplates, async () => {
    const loc = (await db.locations.get(session.locationId))!;
    await db.workoutTemplates.where('programId').equals(loc.programId).modify((w) => {
      w.routines = w.routines.map(({ moves, ...r }) => (r.part === part || !moves ? r : { ...r, moves }));
      w.updatedAt = Date.now();
    });
    await patchSession(session.id, { run: null });
  });
}

/** Tid eller runder for alle tøyningene på stedet. */
export async function setStretch(session: Session, patch: { sec?: number; rounds?: number }): Promise<void> {
  await db.transaction('rw', db.sessions, db.locations, async () => {
    const loc = (await db.locations.get(session.locationId))!;
    await db.locations.update(loc.id, { stretch: { ...loc.stretch, ...patch }, updatedAt: Date.now() });
    await patchSession(session.id, { run: null });
  });
}
