import type { Exercise, ExerciseType, SetRow } from '../types';
import { num } from '../logic/format';
import type { Best } from '../logic/records';

export function goalText(g: { sets: number; min: number; max: number }, type: ExerciseType, perSide?: boolean): string {
  const range = g.min === g.max ? `${g.min}` : `${g.min}–${g.max}`;
  const unit = type === 'distanse' ? ' m' : type === 'tid' ? ' sek' : '';
  return `${g.sets} × ${range}${unit}${perSide ? ' per side' : ''}`;
}

export function setText(s: Pick<SetRow, 'kg' | 'reps' | 'meters' | 'seconds'>): string {
  const amount = s.meters !== null ? `${num(s.meters)} m` : s.seconds !== null ? `${num(s.seconds)} sek` : `${s.reps ?? 0}`;
  return s.kg !== null ? `${num(s.kg)}\u00a0kg\u00a0×\u00a0${amount}` : s.reps !== null ? `${amount} reps` : amount;
}

export function dayText(time: number): string {
  return new Date(time).toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** «kl. 17.42» i dag, ellers med dag. */
export function startedText(time: number, now = Date.now()): string {
  const at = `kl. ${new Date(time).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }).replace(':', '.')}`;
  return new Date(time).toDateString() === new Date(now).toDateString() ? at : `${dayText(time)} ${at}`;
}

/** «Forside lår og sete». */
export function muscleText(e: Pick<Exercise, 'primary' | 'secondary'>): string {
  const t = e.secondary[0] ? `${e.primary} og ${e.secondary[0]}` : e.primary;
  return t[0]!.toUpperCase() + t.slice(1);
}

/** Enheten for vekt, med hva tallet gjelder. */
export function kgUnit(e: Pick<Exercise, 'type' | 'equipment'>): string {
  return e.type === 'assistert' ? 'kg hjelp' : e.equipment === 'to manualer' ? 'kg per manual' : e.equipment === 'bære' ? 'kg per hånd' : 'kg';
}

/** Navn og tall for en rekord, for eksempel «Flest reps med 60 kg» og «9 reps». */
export function recordText(e: Pick<Exercise, 'type' | 'equipment'>, r: Pick<Best, 'kind' | 'kg'>, value: number): { label: string; value: string } {
  const at = r.kg === null ? '' : ` med ${num(r.kg)} ${kgUnit(e)}`;
  return {
    label: { vekt: 'Tyngste vekt', styrke: 'Beregnet styrke', hjelp: 'Minst hjelp', reps: `Flest reps${at}`, sekunder: `Lengste tid${at}`, meter: `Lengste avstand${at}` }[r.kind],
    value: `${num(value)} ${{ vekt: kgUnit(e), styrke: 'kg', hjelp: 'kg', reps: 'reps', sekunder: 'sek', meter: 'm' }[r.kind]}`,
  };
}
