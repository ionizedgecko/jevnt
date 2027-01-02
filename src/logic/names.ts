import type { Exercise } from '../types';
import { num } from './format';
import type { Best } from './records';
import { bandName } from './weights';

/** Enheten for vekt, med hva tallet gjelder. */
export function kgUnit(e: Pick<Exercise, 'type' | 'equipment'>): string {
  return e.type === 'assistert' ? 'kg hjelp' : e.equipment === 'to manualer' ? 'kg per manual' : e.equipment === 'bære' ? 'kg per hånd' : 'kg';
}

/** 0 kg med løse vekter er «uten vekt». På en maskin er 0 kg det som står på maskinen. */
export const isBareSet = (e: Pick<Exercise, 'equipment'>, kg: number | null): boolean => kg === 0 && ['stang', 'en manual', 'to manualer', 'kettlebell'].includes(e.equipment);

/** «60 kg», «uten vekt» eller «lett strikk». */
export const loadText = (e: Pick<Exercise, 'type' | 'equipment'>, kg: number): string => (isBareSet(e, kg) ? 'uten vekt' : e.equipment === 'strikk' ? `${bandName(kg)} strikk` : `${num(kg)} ${kgUnit(e)}`);

/** Tallet i en rekord. For tyngste strikk er det navnet på strikken. */
export const recordValue = (e: Pick<Exercise, 'equipment'>, r: Pick<Best, 'kind'>, value: number): string => (r.kind === 'vekt' && isBareSet(e, value) ? 'uten vekt' : e.equipment === 'strikk' && r.kind === 'vekt' ? bandName(value) : num(value));

/** Navn og enhet for en rekord, for eksempel «Flest reps med 60 kg» og «reps». */
export function recordName(e: Pick<Exercise, 'type' | 'equipment'>, r: Pick<Best, 'kind' | 'kg'>): { label: string; unit: string } {
  const at = r.kg === null ? '' : isBareSet(e, r.kg) ? ' uten vekt' : ` med ${loadText(e, r.kg)}`, band = e.equipment === 'strikk';
  return {
    label: { vekt: band ? 'Tyngste strikk' : 'Tyngste vekt', styrke: 'Beregnet styrke', hjelp: 'Minst hjelp', reps: `Flest reps${at}`, sekunder: `Lengste tid${at}`, meter: `Lengste avstand${at}` }[r.kind],
    unit: { vekt: band ? '' : kgUnit(e), styrke: kgUnit(e), hjelp: 'kg', reps: 'reps', sekunder: 'sek', meter: 'm' }[r.kind],
  };
}
