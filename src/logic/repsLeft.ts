import type { Phase, SetRow } from '../types';

/** Hvor lenge spørsmålet står før det forsvinner av seg selv. */
export const ASK_MS = 30_000;

type S = Pick<SetRow, 'id' | 'type' | 'rir' | 'completedAt'>;

/** Reps igjen for en øvelse: svaret fra siste sett. Er flere arbeidssett besvart, gjelder det laveste. */
export function repsLeft(sets: Pick<SetRow, 'type' | 'rir'>[]): number | null {
  const answers = sets.filter((s) => s.type === 'arbeid' && s.rir !== null).map((s) => s.rir as number);
  return answers.length ? Math.min(...answers) : null;
}

/** Settet det skal spørres om: bare siste arbeidssett, bare rett etterpå, og bare når det er ubesvart. */
export function setToAsk(sets: S[], workLeft: number, now: number): string | null {
  if (workLeft > 0) return null;
  const latest = sets.reduce<S | undefined>((a, b) => (!a || b.completedAt > a.completedAt ? b : a), undefined);
  if (!latest || latest.type !== 'arbeid' || latest.rir !== null || now - latest.completedAt >= ASK_MS) return null;
  return latest.id;
}

export function repsLeftGoal(phase: Phase): string {
  return phase === 'rolig' ? 'Mål nå: omtrent 4' : 'Mål: 2–3';
}
