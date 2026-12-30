import type { Equipment } from '../types';

const ALL: Equipment[] = ['maskin', 'kabel', 'en manual', 'to manualer', 'stang', 'assistert', 'kropp', 'bære'];
/** Utstyret som finnes på hvert sted. Et sted som ikke står her, har bare kroppsvekt. */
const AT: Record<string, Equipment[]> = { senter: ALL, hjemme: ['en manual', 'to manualer', 'stang', 'kropp'] };

export const equipmentAt = (locationId: string): Equipment[] => AT[locationId] ?? ['kropp'];
