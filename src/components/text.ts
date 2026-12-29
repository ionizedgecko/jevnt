import type { ExerciseType, SetRow } from '../types';
import { num } from '../logic/format';

export function goalText(g: { sets: number; min: number; max: number }, type: ExerciseType, perSide?: boolean): string {
  const range = g.min === g.max ? `${g.min}` : `${g.min}–${g.max}`;
  const unit = type === 'distanse' ? ' m' : type === 'tid' ? ' sek' : '';
  return `${g.sets} × ${range}${unit}${perSide ? ' per side' : ''}`;
}

export function setText(s: Pick<SetRow, 'kg' | 'reps' | 'meters' | 'seconds'>): string {
  const amount = s.meters !== null ? `${num(s.meters)} m` : s.seconds !== null ? `${num(s.seconds)} sek` : `${s.reps ?? 0}`;
  return s.kg !== null ? `${num(s.kg)} kg × ${amount}` : s.reps !== null ? `${amount} reps` : amount;
}

export function dayText(time: number): string {
  return new Date(time).toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' });
}
