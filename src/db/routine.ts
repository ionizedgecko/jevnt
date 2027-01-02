import { DEFAULT_MOVES, DEFAULT_ROUNDS, type Move, MOVES } from '../data/moves';
import { LONG_ROUNDS, SHORT, SHORT_STRETCH_SEC, SHORT_WARM_SEC } from '../data/programs';
import { EXERCISES } from '../data/exercises';
import { balanceRounds, WARM_MIN_SEC } from '../logic/paths';
import { phaseOf } from '../logic/plan';
import { type Change, changesIn, editMoves, editSwaps, fitStretch, type ListChanges, type Plan, planFor, secondsOf, speedIn, type Step, stepsOf, SWITCH_SEC, waiting } from '../logic/routine';
import type { Location, Routine, RoutinePart, RoutineRun, Session, WorkoutTemplate } from '../types';
import { db, row } from './db';
import { activeSession, markRoutine, patchSession } from './sessions';

const BY_ID = new Map(MOVES.map((m) => [m.id, m]));
export const known = (ids: string[]): Move[] => ids.flatMap((id) => BY_ID.get(id) ?? []);
type Workout = Pick<WorkoutTemplate, 'id' | 'routines'>;

export function listFor(w: Workout, r: Routine): string[] {
  return r.moves ?? DEFAULT_MOVES[w.id]?.[r.part] ?? [];
}

const roundsFor = (loc: Location) => loc.stretch?.rounds ?? DEFAULT_ROUNDS[loc.id] ?? 1;

export interface RoutineView { part: RoutinePart; title: string; steps: Step[]; note: string | null; sec: number; rounds: number; minutes: number;
  /** Km/t for stegene på tredemølle. */
  speeds: Record<string, number> }

/** Balansen fra «Trinn for trinn» kommer rett etter sykkel eller tredemølle, som kortes like mye, men aldri under tre minutter. */
function withBalance(steps: Step[], r: Routine): Step[] {
  const rounds = r.balance ? balanceRounds(r.balance) : [];
  if (!rounds.length) return steps;
  const mine = rounds.flatMap((p, i): Step[] => { const e = EXERCISES.find((x) => x.id === p.exerciseId)!; return (['venstre', 'høyre'] as const).map((side) => ({
    key: `${e.id}:${i + 1}:${side}`, side, round: i + 1, rounds: rounds.length, sec: p.goal, move: { id: e.id, name: e.name, kind: 'bevegelse', cue: e.cue, sec: p.goal, sides: true, path: true } })); });
  const at = steps.findIndex((s) => s.move.kind === 'varme'), used = mine.reduce((n, s) => n + s.sec! + SWITCH_SEC, 0);
  const shorter = steps.map((s, i) => (i === at && s.sec ? { ...s, sec: Math.min(s.sec, Math.max(WARM_MIN_SEC, s.sec - used)) } : s));
  return [...shorter.slice(0, at + 1), ...mine, ...shorter.slice(at + 1)];
}

/** Stegene i hver del av økten, med mine egne endringer. */
export function routinesOf(w: Workout | undefined, loc: Location, switchSec = SWITCH_SEC): RoutineView[] {
  return (w?.routines ?? []).flatMap((r) => {
    const steps = withBalance(stepsOf(planFor(known(listFor(w!, r)), roundsFor(loc), loc.stretch?.sec)), r);
    if (!steps.length) return [];
    const speeds = Object.fromEntries(steps.filter((s) => s.move.speed).map((s) => [s.move.id, loc.speeds?.[s.move.id] ?? speedIn(r.items.join(' '))]));
    // Egen tekst fra startfilen gjelder bare det opprinnelige steget. På tredemøllen vises farten jeg har valgt i stedet.
    const note = !r.moves && r.items.length === 1 && !steps[0]!.move.speed ? r.items[0]! : null;
    return [{ part: r.part, title: r.title, steps, note, sec: loc.stretch?.sec ?? 30, rounds: roundsFor(loc), minutes: Math.round(secondsOf(steps, switchSec) / 60), speeds }];
  });
}

/** Delene i «Lang økt»: tøyingen fra alle øktene på stedet, minst to runder, med pusten til slutt. */
export function longRoutines(w: Workout | undefined, all: Workout[], loc: Location, switchSec = SWITCH_SEC): RoutineView[] {
  const lists = [w, ...all.filter((x) => x.id !== w?.id)].flatMap((x) => (x?.routines ?? []).filter((r) => r.part === 'toying').flatMap((r) => known(listFor(x!, r))));
  const unique = [...new Set(lists)], rounds = Math.max(LONG_ROUNDS, roundsFor(loc));
  const steps = stepsOf(planFor([...unique.filter((m) => m.kind !== 'pust'), ...unique.filter((m) => m.kind === 'pust')], rounds, loc.stretch?.sec));
  return routinesOf(w, loc, switchSec).map((r) => (r.part === 'toying' ? { ...r, steps, rounds, note: null, minutes: Math.round(secondsOf(steps, switchSec) / 60) } : r));
}

/** Kort oppvarming og to tøyninger. Listen er fast, så endringer her påvirker aldri de andre øktene. */
export function shortRoutines(w: Workout | undefined, loc: Location, switchSec = SWITCH_SEC): RoutineView[] {
  const text = w?.routines.find((r) => r.part === 'oppvarming')?.items.join(' ');
  const s = SHORT[w?.id ?? `${loc.id}-a`] ?? SHORT['senter-a']!;
  const view = (part: RoutinePart, title: string, moves: Move[], sec: number): RoutineView => {
    const own = w?.routines.find((r) => r.part === part), plain = stepsOf(moves.map((move) => ({ move, rounds: 1, sec }))), steps = own ? withBalance(plain, own) : plain;
    return { part, title, steps, note: null, sec, rounds: 1, minutes: Math.round(secondsOf(steps, switchSec) / 60),
      speeds: Object.fromEntries(moves.filter((m) => m.speed).map((m) => [m.id, loc.speeds?.[m.id] ?? speedIn(text)])) };
  };
  return [view('oppvarming', 'Oppvarming', known([s.warm === 'tredemolle' && loc.has?.['tredemølle'] === false ? 'marsj' : s.warm]), SHORT_WARM_SEC), view('toying', 'Tøying', known(s.stretch), SHORT_STRETCH_SEC)];
}

/** Delene i Liten og Middels. Liten har kort oppvarming til jeg velger den vanlige, og ingen spinning. Middels har én runde tøying. */
export function sizedRoutines(size: 'liten' | 'middels', w: Workout | undefined, loc: Location, switchSec = SWITCH_SEC, fullWarm = false): RoutineView[] {
  const usual = routinesOf(w, size === 'middels' ? { ...loc, stretch: { ...loc.stretch, rounds: 1 } } : loc, switchSec);
  if (size === 'middels') return usual;
  const [warm, stretch] = shortRoutines(w, loc, switchSec), own = usual.find((r) => r.part === 'oppvarming');
  return [fullWarm && own ? own : warm!, stretch!];
}
/** Delene i økten jeg holder på med. */
export const routinesIn = (s: Pick<Session, 'size' | 'short' | 'long' | 'fullWarm'>, w: Workout | undefined, all: Workout[], loc: Location, switchSec?: number): RoutineView[] =>
  (s.long ? longRoutines(w, all, loc, switchSec) : s.short ? shortRoutines(w, loc, switchSec) : s.size ? sizedRoutines(s.size, w, loc, switchSec, s.fullWarm) : routinesOf(w, loc, switchSec));

export function stretchView(s: Session, switchSec = SWITCH_SEC): RoutineView[] {
  const steps = stepsOf((s.stretch?.moves ?? []).flatMap((m) => { const move = BY_ID.get(m.id); return move ? [{ move, rounds: m.rounds, sec: m.sec }] : []; }));
  return [{ part: 'toying', title: 'Tøying', steps, note: null, sec: 30, rounds: 1, minutes: Math.round(secondsOf(steps, switchSec) / 60), speeds: {} }];
}

/** Øvelsene for «Bare tøying»: 10 minutter bruker listen for neste økt, 20 minutter bruker alle listene på stedet. */
export function stretchPlan(loc: Location, workouts: Workout[], minutes: number, switchSec = SWITCH_SEC) {
  const first = loc.nextIndex % Math.max(1, workouts.length);
  const ordered = [...workouts.slice(first), ...workouts.slice(0, first)].slice(0, minutes > 10 ? undefined : 1);
  const plan = fitStretch(ordered.flatMap((w) => w.routines.filter((r) => r.part === 'toying').flatMap((r) => known(listFor(w, r)))), minutes, loc.stretch?.sec, switchSec);
  return { plan, minutes: Math.round(secondsOf(stepsOf(plan), switchSec) / 60) };
}

/** Starter en økt med bare tøying. Finnes det en uferdig økt, brukes den. */
export async function startStretch(locationId: string, minutes: number): Promise<void> {
  await db.transaction('rw', [db.sessions, db.settings, db.locations, db.workoutTemplates], async () => {
    if (await activeSession()) return;
    const loc = (await db.locations.get(locationId))!;
    const workouts = await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order');
    const settings = (await db.settings.get('app'))!;
    const { plan } = stretchPlan(loc, workouts, minutes, settings.switchSec);
    await db.sessions.add({
      ...row(), kind: 'tøying', locationId, workoutId: null, name: 'Tøying', startedAt: Date.now(), endedAt: null, status: 'aktiv',
      phase: phaseOf(await db.sessions.toArray(), settings), bonus: false, short: false, light: false, blockId: null, rating: null, note: '',
      currentIndex: 0, restEndsAt: null, part: 'toying', run: null,
      stretch: { minutes, moves: savedPlan(plan) },
    });
  });
}

const savedPlan = (plan: Plan[]) => plan.map((p) => ({ id: p.move.id, rounds: p.rounds, ...(p.sec ? { sec: p.sec } : {}) }));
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

export interface NamedChanges { swapped: { from: string | null; to: string }[]; removed: string[]; ids: string[] }

/** Hva jeg har byttet og fjernet i én del, samlet for alle øktene på stedet. */
export function changesAt(workouts: Workout[], part: RoutinePart): NamedChanges | null {
  const name = (id: string) => BY_ID.get(id)?.name ?? id;
  const all = workouts.flatMap((w) => w.routines.filter((r) => r.part === part && r.moves).map((r): ListChanges => changesIn(DEFAULT_MOVES[w.id]?.[part] ?? [], r.moves!, r.swaps)));
  const swapped = [...new Map(all.flatMap((c) => c.swapped).map((s) => [`${s.from}>${s.to}`, s])).values()];
  const removed = [...new Set(all.flatMap((c) => c.removed))];
  if (!swapped.length && !removed.length) return null;
  return { swapped: swapped.map((s) => ({ from: s.from && name(s.from), to: name(s.to) })), removed: removed.map(name), ids: swapped.map((s) => s.to) };
}

/** Slik det var rett før et bytte, så det kan angres. */
export interface Undo { part: RoutinePart; key: string | null; lists: { id: string; moves?: string[]; swaps?: Record<string, string> }[]; run: RoutineRun | null; stretch?: Session['stretch']; ended: boolean }

/** Bytter (`to`) eller fjerner en øvelse for godt, i alle øktene på stedet. Den siste i en liste blir alltid stående. */
export async function changeMove(session: Session, view: RoutineView, id: string, to: string | null): Promise<Undo> {
  return db.transaction('rw', [db.sessions, db.locations, db.workoutTemplates, db.routineSteps], async () => {
    const loc = (await db.locations.get(session.locationId))!;
    const before = await db.workoutTemplates.where('programId').equals(loc.programId).toArray();
    const current = (await db.sessions.get(session.id))!;
    const undo: Undo = {
      part: view.part, key: null, run: current.run ?? null, stretch: current.stretch, ended: !!(await db.routineSteps.get(`${session.id}:${view.part}`)),
      lists: before.map((w) => { const r = w.routines.find((x) => x.part === view.part); return { id: w.id, moves: r?.moves, swaps: r?.swaps }; }),
    };
    const edit = (list: string[]) => { const next = editMoves(list, id, to); return next.length ? next : list; };
    await db.workoutTemplates.where('programId').equals(loc.programId).modify((w) => {
      w.routines = w.routines.map((r) => {
        const list = listFor(w, r);
        if (r.part !== view.part || !list.includes(id)) return r;
        const { moves: _m, swaps, ...rest } = r;
        const moves = edit(list);
        // Er listen lik standarden igjen, lagres ingen egen liste.
        return JSON.stringify(moves) === JSON.stringify(DEFAULT_MOVES[w.id]?.[r.part]) ? rest : { ...rest, moves, swaps: editSwaps(swaps ?? {}, id, moves.includes(to ?? '') && !list.includes(to ?? '') ? to : null) };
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
      const w = session.workoutId ? await db.workoutTemplates.get(session.workoutId) : undefined;
      after = routinesIn(session, w, await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order'), loc).find((r) => r.part === view.part);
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
    return { ...undo, key: step?.key ?? null };
  });
}

/** Angrer byttet eller fjerningen, og går tilbake til steget jeg sto på. */
export async function undoChange(session: Session, u: Undo): Promise<void> {
  await db.transaction('rw', db.sessions, db.workoutTemplates, db.routineSteps, async () => {
    for (const l of u.lists) {
      await db.workoutTemplates.where('id').equals(l.id).modify((w) => {
        w.routines = w.routines.map((r) => {
          if (r.part !== u.part) return r;
          const { moves: _m, swaps: _s, ...rest } = r;
          return { ...rest, ...(l.moves ? { moves: l.moves } : {}), ...(l.swaps ? { swaps: l.swaps } : {}) };
        });
        w.updatedAt = Date.now();
      });
    }
    if (!u.ended) await markRoutine(session.id, u.part, '', null);
    await patchSession(session.id, { run: u.run, ...(u.stretch ? { stretch: u.stretch } : {}) });
  });
}

/** Tilbake til standardlisten for denne delen, i alle øktene på stedet. */
export async function resetMoves(session: Session, part: RoutinePart): Promise<void> {
  await db.transaction('rw', [db.sessions, db.locations, db.workoutTemplates, db.settings], async () => {
    const loc = (await db.locations.get(session.locationId))!;
    await db.workoutTemplates.where('programId').equals(loc.programId).modify((w) => {
      w.routines = w.routines.map((r) => { if (r.part !== part) return r; const { moves: _m, swaps: _s, ...rest } = r; return rest; });
      w.updatedAt = Date.now();
    });
    let stretch = session.stretch;
    if (stretch) {
      const workouts = await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order');
      stretch = { ...stretch, moves: savedPlan(stretchPlan(loc, workouts, stretch.minutes, (await db.settings.get('app'))?.switchSec).plan) };
    }
    await patchSession(session.id, { run: null, ...(stretch ? { stretch } : {}) });
  });
}

/** Husker farten til neste gang. */
export async function setSpeed(locationId: string, moveId: string, speed: number): Promise<void> {
  await db.locations.where('id').equals(locationId).modify((l) => { l.speeds = { ...l.speeds, [moveId]: speed }; l.updatedAt = Date.now(); });
}

/** Tid eller runder for alle tøyningene på stedet. */
export async function setStretch(session: Session, patch: { sec?: number; rounds?: number }): Promise<void> {
  await db.transaction('rw', db.sessions, db.locations, async () => {
    const loc = (await db.locations.get(session.locationId))!;
    await db.locations.update(loc.id, { stretch: { ...loc.stretch, ...patch }, updatedAt: Date.now() });
    await patchSession(session.id, { run: null });
  });
}
