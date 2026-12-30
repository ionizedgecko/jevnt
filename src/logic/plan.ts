import type { Phase, Session, SessionExercise, SetRow, Targets } from '../types';
import { weekStart } from './week';

type Done = Pick<Session, 'startedAt' | 'status' | 'bonus' | 'short' | 'kind' | 'uncounted'>;

/** Økter med bare tøying teller aldri i ukemål, periode eller rekke. */
export const isStrength = (s: Pick<Session, 'kind'>): boolean => s.kind !== 'tøying';

export function sessionsThisWeek(sessions: Done[], now: number): number {
  const from = weekStart(now);
  return sessions.filter((s) => isStrength(s) && !s.uncounted && s.status === 'fullført' && s.startedAt >= from && s.startedAt <= now).length;
}

/** Bonusøkter, korte økter og økter lagret uten å telle, er ikke med i perioden. */
export function countsInPeriod(s: Done): boolean {
  return isStrength(s) && s.status === 'fullført' && !s.bonus && !s.short && !s.uncounted;
}

/** Ny økt er bonus når ukemålet allerede er nådd. */
export function isBonus(sessions: Done[], now: number, weeklyGoal: number): boolean {
  return sessionsThisWeek(sessions, now) >= weeklyGoal;
}

/** Rolig start varer de første tellende øktene, uansett sted. */
export function phaseFor(sessions: Done[], easySessions: number): Phase {
  return sessions.filter(countsInPeriod).length < easySessions ? 'rolig' : 'styrke';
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

/** Fullførte og planlagte arbeidssett. Oppvarmingssett og dropsett regnes ikke med. */
export function workDone(exs: Pick<SessionExercise, 'id' | 'plannedSets'>[], sets: Pick<SetRow, 'sessionExerciseId' | 'type'>[]): { done: number; total: number } {
  let done = 0, total = 0;
  for (const e of exs) {
    const mine = sets.filter((s) => s.sessionExerciseId === e.id);
    const work = mine.filter((s) => s.type === 'arbeid').length;
    done += work;
    total += Math.max(work, e.plannedSets - (mine.length - work));
  }
  return { done, total };
}

/**
 * Hva «Avslutt og lagre» gjør. «ingenting»: tilby å forkaste. «teller»: minst halvparten er gjort.
 * «velg»: jeg bestemmer selv om økten teller. «uten»: ingen arbeidssett, så økten kan bare lagres uten å telle.
 */
export type EndChoice = 'ingenting' | 'teller' | 'velg' | 'uten' | 'tøying';
export function endChoice(s: { strength: boolean; done: number; total: number; anything: boolean }): EndChoice {
  if (!s.anything) return 'ingenting';
  if (!s.strength) return 'tøying';
  if (s.done === 0) return 'uten';
  return s.done * 2 >= s.total ? 'teller' : 'velg';
}

export const UNDO_MS = 10_000;
/** Millisekunder igjen til å angre. Er klokken på telefonen stilt bakover, er fristen ute. */
export function undoLeft(at: number, now: number): number {
  return now < at ? 0 : Math.max(0, at + UNDO_MS - now);
}
