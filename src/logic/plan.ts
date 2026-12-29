import type { Phase, Session, Targets } from '../types';
import { weekStart } from './week';

type Done = Pick<Session, 'startedAt' | 'status' | 'bonus' | 'short' | 'kind'>;

/** Økter med bare tøying teller aldri i ukemål, periode eller rekke. */
export const isStrength = (s: Pick<Session, 'kind'>): boolean => s.kind !== 'tøying';

export function sessionsThisWeek(sessions: Done[], now: number): number {
  const from = weekStart(now);
  return sessions.filter((s) => isStrength(s) && s.status === 'fullført' && s.startedAt >= from && s.startedAt <= now).length;
}

/** Bonusøkter og korte økter teller ikke i perioden. */
export function countsInPeriod(s: Done): boolean {
  return isStrength(s) && s.status === 'fullført' && !s.bonus && !s.short;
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
