import type { Settings } from '../types';
import { partOf } from './joints';
import { EXERCISES } from '../data/exercises';

/** Størrelsene jeg kan velge fra nå av. Mangler valget, gjelder Full. */
export type SizeChoice = 'liten' | 'middels' | 'full';
/** «Lang» er Full med ekstra øvelser, og gjelder bare én økt. */
export type Size = SizeChoice | 'lang';
export const SIZES: { id: SizeChoice; name: string }[] = [{ id: 'liten', name: 'Liten' }, { id: 'middels', name: 'Middels' }, { id: 'full', name: 'Full' }];
export const sizeName = (s: SizeChoice): string => SIZES.find((x) => x.id === s)!.name;
/** Liten og Middels har kortere pauser enn programmet. Forslaget kan alltid endres. */
export const isSmall = (s: Size | undefined): s is 'liten' | 'middels' => s === 'liten' || s === 'middels';
export const SMALL_REST = 90;
const MIDDLE = 5, LEAST = 3;

/** Størrelsen som gjelder i dag: valget for bare i dag går foran. */
export const sizeNow = (s: Pick<Settings, 'size' | 'sizeToday'>, today: string): SizeChoice => (s.sizeToday?.date === today ? s.sizeToday.size : s.size ?? 'full');

const MUSCLE = new Map(EXERCISES.map((e) => [e.id, e.primary]));
type Pickable = { exerciseId: string; afterEasy?: boolean };
/**
 * Øvelsene i størrelsen, i samme rekkefølge som i programmet. Velger etter del av kroppen, så mine egne bytter følger med.
 * Liten: bein, press og trekk. Middels: også hofte, mage og skuldre, til det er fem.
 */
export function pickSize<T extends Pickable>(rows: T[], size: Size): T[] {
  if (!isSmall(size)) return rows;
  const usual = rows.filter((r) => !r.afterEasy), picked = new Set<T>();
  const muscle = (r: T) => MUSCLE.get(r.exerciseId), part = (r: T) => (MUSCLE.has(r.exerciseId) ? partOf(r.exerciseId) : null);
  const add = (r: T | undefined) => { if (r) picked.add(r); return !!r; };
  const first = (test: (r: T) => boolean) => usual.find((r) => !picked.has(r) && test(r));
  add(first((r) => part(r) === 'Knebøy eller beinpress' || part(r) === 'Hofteøvelse'));
  if (!add(first((r) => part(r) === 'Press'))) add(first((r) => muscle(r) === 'skuldre'));
  add(first((r) => part(r) === 'Trekk'));
  // Mangler en del av kroppen i programmet, tar den neste øvelsen plassen.
  while (picked.size < Math.min(LEAST, usual.length)) add(first(() => true));
  if (size === 'middels') {
    // Ekstra fokus er med fra Middels og oppover, også når det gir en øvelse til.
    const has = (p: string) => [...picked].some((r) => part(r) === p);
    const wish: ((r: T) => boolean)[] = [(r) => part(r) === 'Hofteøvelse' && !has('Hofteøvelse'), (r) => muscle(r) === 'mage', (r) => muscle(r) === 'skuldre', (r) => part(r) === null, () => true];
    for (const w of wish) if (picked.size < MIDDLE) add(first(w));
    while (picked.size < Math.min(MIDDLE, usual.length)) add(first(() => true));
    for (const r of rows) if (r.afterEasy) picked.add(r);
  }
  return rows.filter((r) => picked.has(r));
}

/** Øvelsene jeg gjorde minst ett arbeidssett av. Et trinn jeg prøver, hører til øvelsen det ligger foran. */
export const exercisesDone = (exs: { id: string; exerciseId: string; path?: { trying?: boolean } }[], sets: { sessionExerciseId: string; type: string }[]): number =>
  new Set(exs.filter((e) => !e.path?.trying && sets.some((s) => s.sessionExerciseId === e.id && s.type === 'arbeid')).map((e) => e.exerciseId)).size;
/** Så mange øvelser må til før en økt tar rolig start videre. */
export const EASY_LEAST = 3;

/** Én gang øvelsen var med i en økt. `excused`: den skal ikke regnes med, for eksempel fordi noe gjorde vondt. */
export interface Turn { exerciseId: string; done: boolean; excused: boolean }
export const SKIPS = 3;
/** Øvelsene som er hoppet over tre ganger på rad. `turns` har den nyeste først. Det jeg har svart på, kommer ikke igjen. */
export function skippedOften(ids: string[], turns: Turn[], asked: Record<string, number> = {}): string[] {
  return [...new Set(ids)].filter((id) => {
    const last = turns.filter((t) => t.exerciseId === id && !t.excused).slice(0, SKIPS);
    return asked[id] === undefined && last.length === SKIPS && last.every((t) => !t.done);
  });
}
/** Neste størrelse ned. Null når økten alt er liten. */
export const smaller = (s: SizeChoice): SizeChoice | null => (s === 'full' ? 'middels' : s === 'middels' ? 'liten' : null);

/** Navnene på det jeg gjorde, som en setning. */
export const namesText = (names: string[]): string => { const l = names.map((n, i) => (i ? n[0]!.toLowerCase() + n.slice(1) : n)); return l.length > 1 ? `${l.slice(0, -1).join(', ')} og ${l.at(-1)}` : l[0] ?? ''; };
