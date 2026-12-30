import type { SessionExercise } from '../types';

export interface Item { id: string; done: boolean }

/** Er alle settene gjort, eller resten hoppet over? */
export const exerciseDone = (e: Pick<SessionExercise, 'skipped' | 'plannedSets'>, sets: number): boolean => sets >= Math.max(e.skipped == null ? 1 : 0, e.plannedSets);

/** Flytter én plass opp eller ned. */
export function moveBy(items: Item[], id: string, by: 1 | -1): string[] {
  const ids = items.map((x) => x.id), from = ids.indexOf(id), to = from + by;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  ids.splice(from, 1);
  ids.splice(to, 0, id);
  return ids;
}

/** «Gjør nå»: rett før øvelsen jeg holder på med, så den kommer igjen etterpå. Er den ferdig, rett etter. */
export function doNow(items: Item[], current: string | undefined, id: string): string[] {
  const ids = items.map((x) => x.id);
  if (id === current || !ids.includes(id)) return ids;
  const rest = ids.filter((x) => x !== id), at = current === undefined ? -1 : rest.indexOf(current);
  rest.splice(at < 0 ? 0 : at + (items.find((x) => x.id === current)!.done ? 1 : 0), 0, id);
  return rest;
}

/** «Opptatt, ta senere»: rett etter den neste øvelsen som ikke er ferdig. Null når det ikke er noen å ta først. */
export function takeLater(items: Item[], id: string): { ids: string[]; next: string } | null {
  const from = items.findIndex((x) => x.id === id);
  const next = from < 0 ? undefined : items.slice(from + 1).find((x) => !x.done);
  if (!next) return null;
  const ids = items.map((x) => x.id).filter((x) => x !== id);
  ids.splice(ids.indexOf(next.id) + 1, 0, id);
  return { ids, next: next.id };
}
