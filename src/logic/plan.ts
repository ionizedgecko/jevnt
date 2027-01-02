import type { Phase, Session, SessionExercise, SetRow, Settings, Targets } from '../types';
import { daysBetween, weekStart } from './week';

export type Done = Pick<Session, 'startedAt' | 'status' | 'bonus' | 'short' | 'kind' | 'uncounted' | 'easyWeek' | 'few'>;

/** Økter med bare tøying eller kondisjon teller aldri i ukemål, periode eller rekke. */
export const isStrength = (s: Pick<Session, 'kind'>): boolean => s.kind === undefined || s.kind === 'styrke';

export function sessionsThisWeek(sessions: Done[], now: number): number {
  const from = weekStart(now);
  return sessions.filter((s) => isStrength(s) && !s.uncounted && s.status === 'fullført' && s.startedAt >= from && s.startedAt <= now).length;
}

/** Bonusøkter, korte økter, lettere uke og økter lagret uten å telle, er ikke med i perioden. */
export function countsInPeriod(s: Done): boolean {
  return isStrength(s) && s.status === 'fullført' && !s.bonus && !s.short && !s.uncounted && !s.easyWeek;
}

/** Ny økt er bonus når ukemålet allerede er nådd. */
export function isBonus(sessions: Done[], now: number, weeklyGoal: number): boolean {
  return sessionsThisWeek(sessions, now) >= weeklyGoal;
}

/** Rolige økter igjen. Rolig start varer de første tellende øktene med minst tre øvelser, uansett sted, og like mange fra `restart` når jeg har valgt den på nytt. */
export function easyLeft(sessions: Done[], easySessions: number, restart?: number | null, skipped = false): number {
  const done = sessions.filter((s) => countsInPeriod(s) && !s.few);
  const left = (list: Done[]) => Math.max(0, easySessions - list.length);
  const first = skipped ? 0 : left(done);
  return restart == null ? first : Math.max(first, left(done.filter((s) => s.startedAt >= restart)));
}
export function phaseFor(sessions: Done[], easySessions: number, restart?: number | null, skipped = false): Phase {
  return easyLeft(sessions, easySessions, restart, skipped) > 0 ? 'rolig' : 'styrke';
}

type Easy = Pick<Settings, 'easySessions' | 'easyRestart' | 'easySkipped' | 'easyEnd'>;
/** Rolige økter igjen etter valgene mine. `at` gir svaret slik det var på et tidligere tidspunkt, for økter jeg registrerer i etterkant. */
export function easyLeftOf(sessions: Done[], s: Easy, at?: number): number {
  const before = (t: number | undefined) => t !== undefined && (at === undefined || t <= at), restart = s.easyRestart?.at, end = s.easyEnd?.at;
  const from = before(restart) ? restart! : null, ended = before(end);
  return ended && (from === null || from <= end!) ? 0 : easyLeft(sessions, s.easySessions, from, s.easySkipped || ended);
}
export const phaseOf = (sessions: Done[], s: Easy, at?: number): Phase => (easyLeftOf(sessions, s, at) > 0 ? 'rolig' : 'styrke');
/** Søylene som er lave i den første perioden: de rolige øktene, eller de jeg rakk før jeg gikk over til vanlig trening. */
export const easyBars = (sessions: Done[], s: Easy): number => {
  if (s.easySkipped) return 0;
  const list = sessions.filter((x) => countsInPeriod(x) && (!s.easyEnd || x.startedAt < s.easyEnd.at)).sort((a, b) => a.startedAt - b.startedAt);
  let left = s.easySessions, bars = 0;
  for (const x of list) { if (!left) break; bars++; if (!x.few) left--; }
  return bars + (s.easyEnd ? 0 : left);
};

/** Så lenge uten styrkeøkt før appen foreslår rolig start på nytt. */
export const LONG_BREAK = 28;
/** Alt om rolig start på nytt: om jeg kan velge den, om valget kan angres, og dagene når appen bør foreslå den. */
export function restartState(sessions: Done[], s: Easy & Pick<Settings, 'easyDeclined'>, now: number) {
  const at = s.easyRestart?.at, left = easyLeftOf(sessions, s), again = left > easyLeftOf(sessions, { ...s, easyRestart: null }), end = s.easyEnd?.at;
  const last = Math.max(0, ...sessions.filter((x) => isStrength(x) && x.status === 'fullført' && x.startedAt <= now).map((x) => x.startedAt));
  const can = left < s.easySessions, days = last ? daysBetween(last, now) : 0;
  return {
    left, again, can, last,
    /** Før den første styrkeøkten etter valget. */
    undo: again && !sessions.some((x) => isStrength(x) && x.startedAt >= at!),
    /** Gikk nettopp over til vanlig trening, og kan angre til neste styrkeøkt er startet. */
    ended: end !== undefined && left === 0 && !sessions.some((x) => isStrength(x) && x.startedAt >= end),
    suggest: can && days >= LONG_BREAK && s.easyDeclined !== last ? days : null,
  };
}

/** Økt nummer i perioden, fra 1. En ny periode starter av seg selv når den forrige er full. */
export function periodPosition(sessions: Done[], length: number): number {
  return (sessions.filter(countsInPeriod).length % length) + 1;
}

/** Neste plass i A/B-rekken etter økten som ble gjort, også når den var bonus. */
export function nextIndex(doneIndex: number, workoutCount: number): number {
  return (doneIndex + 1) % workoutCount;
}

export function goalFor(t: Targets, phase: Phase): { sets: number; min: number; max: number } {
  return phase === 'rolig' ? { sets: t.easySets, min: t.easyMin, max: t.easyMax } : { sets: t.sets, min: t.min, max: t.max };
}

/** Fullførte og planlagte arbeidssett. Oppvarmingssett og dropsett regnes ikke med. Ekstra øvelser i «Lang økt» teller bare med det jeg har gjort. */
export function workDone(exs: Pick<SessionExercise, 'id' | 'plannedSets' | 'extra'>[], sets: Pick<SetRow, 'sessionExerciseId' | 'type'>[]): { done: number; total: number } {
  let done = 0, total = 0;
  for (const e of exs) {
    const mine = sets.filter((s) => s.sessionExerciseId === e.id);
    const work = mine.filter((s) => s.type === 'arbeid').length;
    done += work;
    total += e.extra ? work : Math.max(work, e.plannedSets - (mine.length - work));
  }
  return { done, total };
}

/**
 * Hva «Avslutt og lagre» gjør. «ingenting»: tilby å forkaste. «teller»: minst ett arbeidssett er gjort.
 * «uten»: ingen arbeidssett, så økten kan bare lagres uten å telle.
 * «tøying»: tøying eller kondisjon, som aldri teller som styrkeøkt.
 */
export type EndChoice = 'ingenting' | 'teller' | 'uten' | 'tøying';
export function endChoice(s: { strength: boolean; done: number; anything: boolean }): EndChoice {
  if (!s.anything) return 'ingenting';
  if (!s.strength) return 'tøying';
  return s.done === 0 ? 'uten' : 'teller';
}

export const UNDO_MS = 10_000;
/** Millisekunder igjen til å angre. Er klokken på telefonen stilt bakover, er fristen ute. */
export function undoLeft(at: number, now: number): number {
  return now < at ? 0 : Math.max(0, at + UNDO_MS - now);
}

type Kept = Done & Pick<Session, 'id' | 'workoutId'>;
const counted = (s: Done) => isStrength(s) && s.status === 'fullført' && !s.uncounted;

/** Økter som skal bytte mellom vanlig og bonus i ukene til `times`, etter at en økt er flyttet, slettet eller lagt til. */
export function bonusChanges(sessions: Pick<Kept, 'id' | keyof Done>[], times: number[], weeklyGoal: number): { id: string; bonus: boolean }[] {
  const weeks = new Set(times.map(weekStart));
  const perWeek = new Map<number, number>();
  return sessions.filter((s) => counted(s) && weeks.has(weekStart(s.startedAt))).sort((a, b) => a.startedAt - b.startedAt).flatMap((s) => {
    const week = weekStart(s.startedAt), n = perWeek.get(week) ?? 0;
    perWeek.set(week, n + 1);
    const bonus = n >= weeklyGoal;
    return bonus === s.bonus ? [] : [{ id: s.id, bonus }];
  });
}

/** Neste plass i rekken, regnet ut fra den siste økten som teller. */
export function chainIndex(sessions: Kept[], workouts: { id: string; order: number }[]): number {
  let last: { at: number; order: number } | null = null;
  for (const s of sessions) {
    const w = counted(s) ? workouts.find((x) => x.id === s.workoutId) : undefined;
    if (w && (!last || s.startedAt > last.at)) last = { at: s.startedAt, order: w.order };
  }
  return last ? nextIndex(last.order, workouts.length) : 0;
}

/** Dager på rad med styrke, frem til i går. Null når jeg alt har trent styrke i dag. */
export function strengthRun(sessions: Done[], now: number): number {
  const days = new Set(sessions.filter((s) => isStrength(s) && s.status === 'fullført' && s.startedAt <= now).map((s) => daysBetween(s.startedAt, now)));
  if (days.has(0)) return 0;
  let n = 0;
  while (days.has(n + 1)) n++;
  return n;
}
/** Rolige kondisjonsøkter denne uka. Kondisjon i en styrkeøkt er ikke med. */
export function cardioThisWeek(sessions: Done[], now: number): number {
  const from = weekStart(now);
  return sessions.filter((s) => s.kind === 'kondisjon' && s.status === 'fullført' && s.startedAt >= from && s.startedAt <= now).length;
}
