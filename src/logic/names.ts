import type { Exercise } from '../types';
import { num } from './format';
import type { Best } from './records';
import { bandName } from './weights';

/** Enheten for vekt, med hva tallet gjelder. */
export function kgUnit(e: Pick<Exercise, 'type' | 'equipment'>): string {
  return e.type === 'assistert' ? 'kg hjelp' : e.equipment === 'to manualer' ? 'kg per manual' : e.equipment === 'bære' ? 'kg per hånd' : 'kg';
}

/** «60 kg», eller «lett strikk». */
export const loadText = (e: Pick<Exercise, 'type' | 'equipment'>, kg: number): string => (e.equipment === 'strikk' ? `${bandName(kg)} strikk` : `${num(kg)} ${kgUnit(e)}`);

/** Tallet i en rekord. For tyngste strikk er det navnet på strikken. */
export const recordValue = (e: Pick<Exercise, 'equipment'>, r: Pick<Best, 'kind'>, value: number): string => (e.equipment === 'strikk' && r.kind === 'vekt' ? bandName(value) : num(value));

/** Navn og enhet for en rekord, for eksempel «Flest reps med 60 kg» og «reps». */
export function recordName(e: Pick<Exercise, 'type' | 'equipment'>, r: Pick<Best, 'kind' | 'kg'>): { label: string; unit: string } {
  const at = r.kg === null ? '' : ` med ${loadText(e, r.kg)}`, band = e.equipment === 'strikk';
  return {
    label: { vekt: band ? 'Tyngste strikk' : 'Tyngste vekt', styrke: 'Beregnet styrke', hjelp: 'Minst hjelp', reps: `Flest reps${at}`, sekunder: `Lengste tid${at}`, meter: `Lengste avstand${at}` }[r.kind],
    unit: { vekt: band ? '' : kgUnit(e), styrke: kgUnit(e), hjelp: 'kg', reps: 'reps', sekunder: 'sek', meter: 'm' }[r.kind],
  };
}
