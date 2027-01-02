import type { Exercise, Joint, Location } from '../types';
import { muchOn } from './joints';
import { equipmentAt, hasGear } from './place';

export const MOST_EXTRAS = 2;

/** Øvelsene som passer stedet. En variant uten utstyr vises bare der den vanlige ikke finnes. */
export function extrasAt(pool: string[], exercises: Pick<Exercise, 'id' | 'equipment'>[], loc: Pick<Location, 'id'> & Partial<Pick<Location, 'band' | 'has' | 'dumbbells'>>, instead: Record<string, string>): string[] {
  const fits = (id: string) => { const e = exercises.find((x) => x.id === id); return !!e && equipmentAt(loc).includes(e.equipment) && hasGear(id, loc); };
  return pool.filter((id) => fits(id) && !(instead[id] && fits(instead[id])));
}

/**
 * De ekstra øvelsene i en lang økt. `chosen` er valget mitt, og mangler når jeg bruker standarden.
 * Det blir alltid to: står et valg allerede i økten, fylles det på fra standarden og så fra resten.
 */
export function pickExtras(o: { chosen: string[] | undefined; standard: string[]; pool: string[]; taken: string[]; load?: (id: string) => number }): string[] {
  // Med ledd å ta hensyn til kommer de som belaster minst først. Et valg jeg har gjort selv, går foran.
  const least = (ids: string[]) => (o.load ? [...ids].sort((a, b) => o.load!(a) - o.load!(b)) : ids);
  const all = [...(o.chosen ?? []), ...least([...o.standard, ...o.pool])];
  return [...new Set(all)].filter((id) => o.pool.includes(id) && !o.taken.includes(id)).slice(0, MOST_EXTRAS);
}

/** Standardvalget. En øvelse som belaster et av leddene mye, viker for en for samme muskel når den finnes. «Litt» endrer ingenting. */
export function standardExtras(standard: string[], pool: string[], exercises: Pick<Exercise, 'id' | 'primary'>[], joints: Joint[]): string[] {
  const muscle = (id: string) => exercises.find((e) => e.id === id)?.primary;
  return standard.flatMap((id) => (muchOn(id, joints).length ? [...pool.filter((p) => muscle(p) === muscle(id) && !muchOn(p, joints).length), id] : [id]));
}

/** Hvorfor «Lang økt» ikke kan velges. Null når den kan. Lang betyr alltid at ekstra øvelser er med. */
export function longStop(o: { poor: boolean; easyWeek: boolean; extras: number }): string | null {
  if (o.poor) return 'Dagsformen er satt til dårlig i dag. Da passer en vanlig, lett økt eller hvile bedre enn en lang økt.';
  if (o.easyWeek) return 'Du har en lettere uke, med halvparten av settene. Lang økt kan velges igjen når den er ferdig.';
  return o.extras ? null : 'Det er ingen ekstra øvelser å legge til her. Enten er de alt med i økten, eller så mangler utstyret.';
}

/** «(lang)» står bare i navnet når minst ett sett av en ekstra øvelse er gjort. */
const LONG_MARK = ' (lang)';
export function trueName(name: string, exs: { id: string; extra?: boolean }[], sets: { sessionExerciseId: string; type: string }[]): string {
  const did = exs.some((e) => e.extra && sets.some((s) => s.sessionExerciseId === e.id && s.type === 'arbeid'));
  return did || !name.endsWith(LONG_MARK) ? name : name.slice(0, -LONG_MARK.length);
}
