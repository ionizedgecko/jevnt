import type { Exercise, Location } from '../types';
import { equipmentAt, hasGear } from './place';

export const MOST_EXTRAS = 2;

/** Øvelsene som passer stedet. En variant uten utstyr vises bare der den vanlige ikke finnes. */
export function extrasAt(pool: string[], exercises: Pick<Exercise, 'id' | 'equipment'>[], loc: Pick<Location, 'id' | 'band'>, instead: Record<string, string>): string[] {
  const fits = (id: string) => { const e = exercises.find((x) => x.id === id); return !!e && equipmentAt(loc.id).includes(e.equipment) && hasGear(id, loc); };
  return pool.filter((id) => fits(id) && !(instead[id] && fits(instead[id])));
}

/**
 * De ekstra øvelsene i en lang økt. `chosen` er valget mitt, og mangler når jeg bruker standarden.
 * Med `exact` blir det alltid to: står et valg allerede i økten, fylles det på fra standarden og så fra resten.
 */
export function pickExtras(o: { chosen: string[] | undefined; standard: string[]; pool: string[]; taken: string[]; exact: boolean }): string[] {
  const free = [...new Set([...(o.chosen ?? o.standard), ...(o.exact ? [...o.standard, ...o.pool] : [])])].filter((id) => o.pool.includes(id) && !o.taken.includes(id));
  return free.slice(0, MOST_EXTRAS);
}
