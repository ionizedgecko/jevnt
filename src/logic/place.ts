import type { Equipment } from '../types';

const ALL: Equipment[] = ['maskin', 'kabel', 'en manual', 'to manualer', 'stang', 'assistert', 'kropp', 'bære'];
/** Utstyret som finnes på hvert sted. Et sted som ikke står her, har bare kroppsvekt. */
const AT: Record<string, Equipment[]> = { senter: ALL, hjemme: ['en manual', 'to manualer', 'stang', 'kropp'] };

export const equipmentAt = (locationId: string): Equipment[] => AT[locationId] ?? ['kropp'];
/** Bare gulv, vegg og en stødig stol. */
export const bareAt = (locationId: string): boolean => !AT[locationId];

/** Øvelser uten vekter som likevel trenger noe. */
const NEEDS: Record<string, 'pullupstang' | 'strikk'> = { heng: 'pullupstang', 'skulderblad-heng': 'pullupstang', senkefase: 'pullupstang', pullup: 'pullupstang', 'strikk-roing': 'strikk' };
/** Har stedet pull-up-stang eller strikk når øvelsen trenger det? */
export function hasGear(exerciseId: string, loc: { id: string; band?: boolean }): boolean {
  const need = NEEDS[exerciseId];
  return !need || (need === 'strikk' ? !!loc.band : !bareAt(loc.id));
}

const ORDER = ['senter', 'hjemme', 'uten'];
const rank = (id: string) => { const n = ORDER.indexOf(id); return n < 0 ? ORDER.length : n; };
export const byPlace = (a: { id: string }, b: { id: string }): number => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id);
