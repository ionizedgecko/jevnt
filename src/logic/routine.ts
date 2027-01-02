import type { Move } from '../data/moves';
import type { RoutineRun, Side } from '../types';

/** Byttetid: sekunder til å gjøre seg klar mellom to steg. */
export const SWITCH_SEC = 10;
export const SWITCH_CHOICES = [5, 7, 10, 15];
/** «−15 s» går aldri under dette. */
const MIN_MS = 5000;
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

/** Anslått tid i sekunder, med byttetid mellom stegene og 4 sekunder per rep. */
export function secondsOf(steps: Step[], switchSec = SWITCH_SEC): number {
  const work = steps.reduce((n, s) => n + (s.sec ?? parseInt(s.move.reps ?? '0', 10) * 4 * (s.move.unit ? 2 : 1)), 0);
  return work + Math.max(0, steps.length - 1) * switchSec;
}

/** «Bare tøying»: én runde av alt, og så flere runder ovenfra til tiden er brukt. Pusten står til slutt. */
export function fitStretch(moves: Move[], minutes: number, sec?: number, switchSec = SWITCH_SEC): Plan[] {
  const unique = moves.filter((m, i) => moves.findIndex((x) => x.id === m.id) === i);
  const plan = planFor([...unique.filter((m) => m.kind !== 'pust'), ...unique.filter((m) => m.kind === 'pust')], 1, sec);
  const total = () => secondsOf(stepsOf(plan), switchSec);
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

type Clock = Pick<RoutineRun, 'key' | 'stage' | 'endsAt' | 'left'>;
const stopped = (s: Step): Clock => ({ key: s.key, stage: 'aktiv', endsAt: null, left: s.sec === null ? null : s.sec * 1000 });

/** Klart til start, uten at klokken går. */
export function waiting(s: Step): ReturnType<typeof stopped> { return stopped(s); }

/** Går videre til steget: byttetid først, eller rett på når det ikke har klokke. */
export function entering(s: Step, from: number, switchSec = SWITCH_SEC): ReturnType<typeof stopped> {
  return s.sec === null ? stopped(s) : { key: s.key, stage: 'klar', endsAt: from + switchSec * 1000, left: null };
}

export interface Change { run: Clock | null; done?: Step; signal?: 'bytte' | 'ferdig' }

/**
 * Det klokken fører til akkurat nå. Null når ingenting skal skje. `run: null` betyr at delen er ferdig.
 * Side og runde i samme øvelse bytter av seg selv. Etter øvelsen venter appen på «Neste», hvis ikke `auto` er på.
 */
export function tick(steps: Step[], run: Clock, now: number, switchSec = SWITCH_SEC, auto = false): Change | null {
  if (run.endsAt === null || now < run.endsAt) return null;
  const i = steps.findIndex((s) => s.key === run.key);
  const step = steps[i];
  if (!step) return null;
  const late = now - run.endsAt > LATE_MS;
  if (run.stage === 'klar') return { run: late ? waiting(step) : { key: step.key, stage: 'aktiv', endsAt: run.endsAt + (step.sec ?? 0) * 1000, left: null } };
  const next = steps[i + 1], same = next?.move.id === step.move.id;
  return {
    done: step, signal: late ? undefined : same ? 'bytte' : 'ferdig',
    run: !next ? null : !same && !auto ? { key: step.key, stage: 'ferdig', endsAt: null, left: null } : late ? waiting(next) : entering(next, run.endsAt, switchSec),
  };
}

/** «Ferdig» eller «Hopp over»: rett videre til neste steg. */
export function advance(steps: Step[], run: Clock, now: number, switchSec = SWITCH_SEC): Clock | null {
  const next = steps[steps.findIndex((s) => s.key === run.key) + 1];
  return next ? entering(next, now, switchSec) : null;
}

export function goBack(steps: Step[], run: Clock, now: number, switchSec = SWITCH_SEC): Clock {
  const i = steps.findIndex((s) => s.key === run.key);
  // Er øvelsen nettopp ferdig, tas den siste siden om igjen.
  if (run.stage === 'ferdig') return entering(steps[i]!, now, switchSec);
  return i > 0 ? entering(steps[i - 1]!, now, switchSec) : run;
}

export function pause(run: Clock, now: number): Clock {
  return run.endsAt === null ? run : { ...run, endsAt: null, left: Math.max(0, run.endsAt - now) };
}

export function resume(run: Clock, now: number): Clock {
  return run.left === null ? run : { ...run, endsAt: now + run.left, left: null };
}

/** Mer eller mindre tid på steget jeg er på. Kortere stopper på 5 sekunder, og gjør aldri tiden lengre. */
export function adjust(run: Clock, seconds: number, now: number): Clock {
  const left = run.endsAt !== null ? run.endsAt - now : run.left;
  if (left === null) return run;
  const next = seconds < 0 ? Math.max(Math.min(left, MIN_MS), left + seconds * 1000) : left + seconds * 1000;
  return run.endsAt !== null ? { ...run, endsAt: now + next } : { ...run, left: next };
}

/** Hva jeg skal gjøre i byttetiden. */
export function switchText(steps: Step[], i: number): string {
  const step = steps[i]!, before = steps[i - 1];
  if (before?.move.id !== step.move.id) return step.side ? `Gjør deg klar, ${step.side} side først` : 'Gjør deg klar';
  return step.side && step.side !== before.side ? `Bytt til ${step.side} side` : 'Slapp av, så en runde til';
}

/** Bytter eller fjerner en øvelse i en liste. Finnes den nye fra før, blir den stående én gang. */
export function editMoves(list: string[], id: string, to: string | null): string[] {
  if (!list.includes(id)) return list;
  if (to === null || list.includes(to)) return list.filter((m) => m !== id);
  return list.map((m) => (m === id ? to : m));
}

export interface ListChanges { swapped: { from: string | null; to: string }[]; removed: string[] }

/** Det som skiller listen min fra standardlisten. `swaps` sier hva hver ny øvelse erstattet. */
export function changesIn(standard: string[], mine: string[], swaps: Record<string, string> = {}): ListChanges {
  const missing = standard.filter((m) => !mine.includes(m));
  const added = mine.filter((m) => !standard.includes(m));
  const from = new Map(added.flatMap((m) => (swaps[m] && missing.includes(swaps[m]) ? [[m, swaps[m]] as const] : [])));
  // Endringer fra før byttene ble lagret: like mange nye som manglende betyr at de er byttet, i samme rekkefølge.
  const loose = added.filter((m) => !from.has(m));
  const lost = missing.filter((m) => ![...from.values()].includes(m));
  if (loose.length === lost.length) loose.forEach((m, i) => from.set(m, lost[i]!));
  return { swapped: added.map((to) => ({ to, from: from.get(to) ?? null })), removed: missing.filter((m) => ![...from.values()].includes(m)) };
}

/** Oppdaterer oversikten over bytter. Bytter jeg flere ganger, huskes den opprinnelige øvelsen. */
export function editSwaps(swaps: Record<string, string>, id: string, to: string | null): Record<string, string> {
  const { [id]: origin, ...rest } = swaps;
  return to === null || to === origin ? rest : { ...rest, [to]: origin ?? id };
}

const SPEED_MIN = 0.5, SPEED_MAX = 20, SPEED_DEFAULT = 5;
/** Farten i en egen tekst, for eksempel «i 4,5–4,8 km/t». Det laveste tallet brukes. */
export function speedIn(text: string | undefined): number {
  const m = /(\d+(?:[.,]\d+)?)(?:\s*[–-]\s*\d+(?:[.,]\d+)?)?\s*km\/t/.exec(text ?? '');
  return m ? Number(m[1]!.replace(',', '.')) : SPEED_DEFAULT;
}
export function stepSpeed(speed: number, dir: 1 | -1): number {
  return Math.min(SPEED_MAX, Math.max(SPEED_MIN, Math.round(speed * 10 + dir) / 10));
}
