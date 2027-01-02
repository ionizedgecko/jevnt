import type { Targets } from '../types';

export interface Extra extends Targets { exerciseId: string }
const x = (exerciseId: string, sets: number, min: number, max: number, restSec: number): Extra => ({ exerciseId, sets, min, max, restSec, easySets: Math.min(2, sets), easyMin: min, easyMax: max });

/** Øvelsene jeg kan velge mellom i «Lang økt». Hvilke som vises, følger av utstyret på stedet. */
export const EXTRAS: Extra[] = [
  x('larcurl', 2, 10, 15, 60), x('beinspark', 2, 10, 15, 60), x('hofte-ut-maskin', 2, 10, 15, 60), x('beinloft-side', 2, 10, 15, 45),
  x('steg-opp', 2, 8, 10, 60), x('tahev', 2, 10, 20, 45), x('ett-bein', 2, 20, 30, 45),
  x('sidehev', 2, 10, 15, 60), x('omvendt-flyes', 2, 10, 15, 60), x('roing-bryststotte', 2, 8, 12, 75),
  x('utrotasjon-kabel', 2, 10, 15, 45), x('utrotasjon-side', 2, 10, 15, 45), x('handklem', 3, 10, 10, 45),
];
export const extraOf = (id: string): Extra | undefined => EXTRAS.find((e) => e.exerciseId === id);

/** De to som er valgt på forhånd. Passer en av dem ikke utstyret, tar den neste i listen plassen. */
export const LONG: Record<string, string[]> = { 'senter-a': ['larcurl', 'sidehev'], 'senter-b': ['tahev', 'roing-bryststotte'],
  'hjemme-a': ['tahev', 'sidehev'], 'hjemme-b': ['steg-opp', 'sidehev'], 'uten-a': ['steg-opp', 'beinloft-side'], 'uten-b': ['tahev', 'beinloft-side'] };

/** Varianter uten utstyr, som bare tilbys der maskinen eller kabelen mangler. */
export const INSTEAD: Record<string, string> = { 'beinloft-side': 'hofte-ut-maskin', 'utrotasjon-side': 'utrotasjon-kabel' };

/** Hvordan øvelsen skal kjennes, når det ikke er «passe». */
export const FEELS: Record<string, string> = { handklem: 'lett', 'ett-bein': 'stødig' };

/** Korte, rolige øvelser på tid. Når målet er nådd, blir det stående. De skal ikke bli lengre eller tyngre av seg selv. */
export const STEADY: ReadonlySet<string> = new Set(['ett-bein', 'handklem']);
