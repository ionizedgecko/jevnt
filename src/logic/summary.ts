import type { Exercise, SetRow } from '../types';

type S = Pick<SetRow, 'type' | 'kg' | 'reps'>;
type E = Pick<Exercise, 'type' | 'equipment' | 'perSide'>;

/** Løftet vekt i kg. To manualer og øvelser per side teller dobbelt. Kroppsvekt, bæring og assistert regnes ikke med. */
export function liftedKg(set: S, ex: E): number {
  if (set.type === 'oppvarming' || ex.type !== 'vekt' || !set.kg || !set.reps) return 0;
  return set.kg * set.reps * (ex.equipment === 'to manualer' ? 2 : 1) * (ex.perSide ? 2 : 1);
}

export function minutesBetween(start: number, end: number): number {
  return Math.max(0, Math.round((end - start) / 60_000));
}
