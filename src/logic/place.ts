import type { Equipment, HomeGear, Location } from '../types';

const ALL: Equipment[] = ['maskin', 'kabel', 'en manual', 'to manualer', 'stang', 'assistert', 'kropp', 'bære', 'kettlebell'];
/** Utstyret som finnes på hvert sted. Et sted som ikke står her, har bare kroppsvekt. */
const AT: Record<string, Equipment[]> = { senter: ALL, hjemme: ['en manual', 'to manualer', 'stang', 'kropp', 'kettlebell', 'kabel'] };

type Place = Pick<Location, 'id'> & Partial<Pick<Location, 'has' | 'dumbbells' | 'band' | 'hand'>>;
const twoHands = (p: Place): boolean => (p.hand ? (p.hand.kind === 'fast' ? !p.hand.list.length || p.hand.list.some((x) => x.two) : p.hand.two) : p.dumbbells?.count !== 1);
/** Utstyret på stedet. Hjemme følger det svarene mine, når jeg har svart. */
export function equipmentAt(place: string | Place): Equipment[] {
  const p = typeof place === 'string' ? { id: place } as Place : place, all = AT[p.id] ?? ['kropp'];
  if (p.id === 'senter') return all;
  return all.filter((e) => (e === 'stang' ? p.has?.stang !== false : e === 'en manual' ? p.has?.manualer !== false : e === 'to manualer' ? p.has?.manualer !== false && twoHands(p) : e === 'kettlebell' || e === 'kabel' ? p.has?.[e] === true : true));
}
/** Bare gulv, vegg og en stødig stol. */
export const bareAt = (locationId: string): boolean => !AT[locationId];

/** Øvelser uten vekter som likevel trenger noe. */
const NEEDS: Record<string, HomeGear> = { manualpress: 'benk', 'hip-thrust': 'benk', heng: 'pullupstang', 'skulderblad-heng': 'pullupstang', senkefase: 'pullupstang', pullup: 'pullupstang', 'strikk-roing': 'strikk' };
/** Har stedet benken, pull-up-stangen eller strikken øvelsen trenger? Det jeg ikke har svart på, regnes som at det finnes. */
export function hasGear(exerciseId: string, loc: Place): boolean {
  const need = NEEDS[exerciseId];
  return !need || (need === 'strikk' ? !!loc.band : !bareAt(loc.id) && (loc.id === 'senter' || loc.has?.[need] !== false || (need === 'benk' && loc.has?.justerbar === true)));
}

const ORDER = ['senter', 'hjemme', 'uten'];
const rank = (id: string) => { const n = ORDER.indexOf(id); return n < 0 ? ORDER.length : n; };
export const byPlace = (a: { id: string }, b: { id: string }): number => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id);
