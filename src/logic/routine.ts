import type { Move } from '../data/moves';
import type { RoutineRun, Side } from '../types';

/** Tid til å gjøre seg klar mellom to steg. */
export const READY_MS = 5000;
/** Har appen vært borte lenger enn dette når klokken går ut, venter neste steg til jeg trykker start. */
const LATE_MS = 3000;

export interface Step {
  key: string; move: Move; side: Side | null; round: number; rounds: number;
  /** Sekunder på klokken, eller null når jeg teller reps selv. */
  sec: number | null;
}
export interface Plan { move: Move; rounds: number; sec?: number }

/** Tid og runder gjelder tøyninger med klokke. Pust, bevegelser og reps gjøres én gang. */
export function planFor(moves: Move[], rounds: number, sec?: number): Plan[] {
  return moves.map((move) => (move.kind === 'tøy' && move.sec ? { move, rounds, sec } : { move, rounds: 1 }));
}

/** Gjør listen om til ett steg per side og runde. */
export function stepsOf(plan: Plan[]): Step[] {
  return plan.flatMap(({ move, rounds, sec }) => Array.from({ length: rounds }, (_, r) => (move.sides ? (['venstre', 'høyre'] as const) : [null]).map((side): Step => ({
    key: `${move.id}:${r + 1}:${side ?? 'begge'}`, move, side, round: r + 1, rounds, sec: move.sec ? sec ?? move.sec : null,
  }))).flat());
}

/** Anslått tid i sekunder, med 5 sekunder mellom stegene og 4 sekunder per rep. */
export function secondsOf(steps: Step[]): number {
  const work = steps.reduce((n, s) => n + (s.sec ?? parseInt(s.move.reps ?? '0', 10) * 4 * (s.move.unit ? 2 : 1)), 0);
  return work + Math.max(0, steps.length - 1) * (READY_MS / 1000);
}

/** «Bare tøying»: én runde av alt, og så flere runder ovenfra til tiden er brukt. Pusten står til slutt. */
export function fitStretch(moves: Move[], minutes: number, sec?: number): Plan[] {
  const unique = moves.filter((m, i) => moves.findIndex((x) => x.id === m.id) === i);
  const plan = planFor([...unique.filter((m) => m.kind !== 'pust'), ...unique.filter((m) => m.kind === 'pust')], 1, sec);
  const total = () => secondsOf(stepsOf(plan));
  for (const limit of [2, 3]) {
    if (limit === 3 && total() >= minutes * 60 * 0.8) break;
    for (const p of plan) {
      if (p.move.kind !== 'tøy' || !p.move.sec || p.rounds >= limit) continue;
      p.rounds++;
      if (total() > minutes * 60 + 60) p.rounds--;
    }
  }
  return plan;
}

const stopped = (s: Step): Pick<RoutineRun, 'key' | 'stage' | 'endsAt' | 'left'> => ({ key: s.key, stage: 'aktiv', endsAt: null, left: s.sec === null ? null : s.sec * 1000 });

/** Klart til start, uten at klokken går. */
export function waiting(s: Step): ReturnType<typeof stopped> { return stopped(s); }

/** Går videre til steget: 5 sekunder til å gjøre seg klar, eller rett på når det ikke har klokke. */
export function entering(s: Step, from: number): ReturnType<typeof stopped> {
  return s.sec === null ? stopped(s) : { key: s.key, stage: 'klar', endsAt: from + READY_MS, left: null };
}

type Clock = ReturnType<typeof stopped>;
export interface Change { run: Clock | null; done?: Step; signal?: 'bytte' | 'ferdig' }

/** Det klokken fører til akkurat nå. Null når ingenting skal skje. `run: null` betyr at delen er ferdig. */
export function tick(steps: Step[], run: Clock, now: number): Change | null {
  if (run.endsAt === null || now < run.endsAt) return null;
  const i = steps.findIndex((s) => s.key === run.key);
  const step = steps[i];
  if (!step) return null;
  const late = now - run.endsAt > LATE_MS;
  if (run.stage === 'klar') return { run: late ? waiting(step) : { key: step.key, stage: 'aktiv', endsAt: run.endsAt + (step.sec ?? 0) * 1000, left: null } };
  const next = steps[i + 1];
  return {
    done: step, signal: late ? undefined : next?.move.id === step.move.id ? 'bytte' : 'ferdig',
    run: !next ? null : late ? waiting(next) : entering(next, run.endsAt),
  };
}

/** «Ferdig» eller «Hopp over»: rett videre til neste steg. */
export function advance(steps: Step[], run: Clock, now: number): Clock | null {
  const next = steps[steps.findIndex((s) => s.key === run.key) + 1];
  return next ? entering(next, now) : null;
}

export function goBack(steps: Step[], run: Clock, now: number): Clock {
  const i = steps.findIndex((s) => s.key === run.key);
  return i > 0 ? entering(steps[i - 1]!, now) : run;
}

export function pause(run: Clock, now: number): Clock {
  return run.endsAt === null ? run : { ...run, endsAt: null, left: Math.max(0, run.endsAt - now) };
}

export function resume(run: Clock, now: number): Clock {
  return run.left === null ? run : { ...run, endsAt: now + run.left, left: null };
}

export function extend(run: Clock, seconds: number): Clock {
  if (run.endsAt !== null) return { ...run, endsAt: run.endsAt + seconds * 1000 };
  return run.left === null ? run : { ...run, left: run.left + seconds * 1000 };
}

/** Bytter eller fjerner en øvelse i en liste. Finnes den nye fra før, blir den stående én gang. */
export function editMoves(list: string[], id: string, to: string | null): string[] {
  if (!list.includes(id)) return list;
  if (to === null || list.includes(to)) return list.filter((m) => m !== id);
  return list.map((m) => (m === id ? to : m));
}
