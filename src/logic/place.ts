import type { Equipment, HomeGear, Location } from '../types';

const ALL: Equipment[] = ['maskin', 'kabel', 'en manual', 'to manualer', 'stang', 'assistert', 'kropp', 'bære'];
/** Utstyret som finnes på hvert sted. Et sted som ikke står her, har bare kroppsvekt. */
const AT: Record<string, Equipment[]> = { senter: ALL, hjemme: ['en manual', 'to manualer', 'stang', 'kropp', 'kettlebell', 'kabel', 'strikk'] };

type Place = Pick<Location, 'id'> & Partial<Pick<Location, 'noBar' | 'has' | 'dumbbells' | 'band' | 'hand'>>;
const twoHands = (p: Place): boolean => (p.hand ? (p.hand.kind === 'fast' ? !p.hand.list.length || p.hand.list.some((x) => x.two) : p.hand.two) : p.dumbbells?.count !== 1);
/** Utstyret på stedet. Hjemme følger det svarene mine, når jeg har svart. */
export function equipmentAt(place: string | Place): Equipment[] {
  const p = typeof place === 'string' ? { id: place } as Place : place, all = AT[p.id] ?? ['kropp', ...(p.band ? ['strikk' as const] : [])];
  if (p.id === 'senter') return all;
  if (!AT[p.id]) return all;
  return all.filter((e) => (e === 'stang' ? p.has?.stang !== false : e === 'en manual' ? p.has?.manualer !== false : e === 'to manualer' ? p.has?.manualer !== false && twoHands(p) : e === 'kettlebell' || e === 'kabel' || e === 'strikk' ? p.has?.[e] === true : true));
}
/** Bare gulv, vegg og en stødig stol. */
export const bareAt = (locationId: string): boolean => !AT[locationId];

/** Øvelser som er like overalt, så historikken er felles for alle steder. */
export const sameEverywhere = (e: { equipment: Equipment }): boolean => e.equipment === 'kropp' || e.equipment === 'strikk';

/** Øvelser uten vekter som likevel trenger noe. */
const NEEDS: Record<string, HomeGear> = { manualpress: 'benk', 'hip-thrust': 'benk', heng: 'pullupstang', 'skulderblad-heng': 'pullupstang', senkefase: 'pullupstang', pullup: 'pullupstang', 'skra-manualpress': 'justerbar' };
export const needsBar = (exerciseId: string): boolean => NEEDS[exerciseId] === 'pullupstang';
/** Har stedet benken eller pull-up-stangen øvelsen trenger? Det jeg ikke har svart på, regnes som at det finnes, bortsett fra justerbar benk. Et senter har stang til jeg sier noe annet. */
export function hasGear(exerciseId: string, loc: Place): boolean {
  const need = NEEDS[exerciseId];
  return !need || (!bareAt(loc.id) && (loc.id === 'senter' ? need !== 'pullupstang' || !loc.noBar : (need === 'justerbar' ? loc.has?.justerbar === true : loc.has?.[need] !== false || (need === 'benk' && loc.has?.justerbar === true))));
}

const ORDER = ['senter', 'hjemme', 'uten'];
const rank = (id: string) => { const n = ORDER.indexOf(id); return n < 0 ? ORDER.length : n; };
export const byPlace = (a: { id: string }, b: { id: string }): number => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id);
