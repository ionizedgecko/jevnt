import type { Exercise } from '../types';
import { num } from './format';
import type { Best } from './records';

/** Enheten for vekt, med hva tallet gjelder. */
export function kgUnit(e: Pick<Exercise, 'type' | 'equipment'>): string {
  return e.type === 'assistert' ? 'kg hjelp' : e.equipment === 'to manualer' ? 'kg per manual' : e.equipment === 'bære' ? 'kg per hånd' : 'kg';
}

/** Navn og enhet for en rekord, for eksempel «Flest reps med 60 kg» og «reps». */
export function recordName(e: Pick<Exercise, 'type' | 'equipment'>, r: Pick<Best, 'kind' | 'kg'>): { label: string; unit: string } {
  const at = r.kg === null ? '' : ` med ${num(r.kg)} ${kgUnit(e)}`;
  return {
    label: { vekt: 'Tyngste vekt', styrke: 'Beregnet styrke', hjelp: 'Minst hjelp', reps: `Flest reps${at}`, sekunder: `Lengste tid${at}`, meter: `Lengste avstand${at}` }[r.kind],
    unit: { vekt: kgUnit(e), styrke: kgUnit(e), hjelp: 'kg', reps: 'reps', sekunder: 'sek', meter: 'm' }[r.kind],
  };
}
