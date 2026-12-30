import type { Session, Targets } from '../types';
import { countsInPeriod, isStrength } from './plan';

export type Focus = 'grunnstyrke' | 'større muskler' | 'tyngre styrke';
export const FOCUS: { id: Focus; name: string; more: string }[] = [
  { id: 'grunnstyrke', name: 'Grunnstyrke', more: '6–10 reps' },
  { id: 'større muskler', name: 'Større muskler', more: '8–12 reps' },
  { id: 'tyngre styrke', name: 'Tyngre styrke', more: '5–8 reps på store øvelser' },
];
export const focusOf = (text: string | undefined): Focus => FOCUS.find((f) => f.id === text)?.id ?? 'grunnstyrke';

type S = Pick<Session, 'id' | 'startedAt' | 'status' | 'bonus' | 'short' | 'kind' | 'uncounted' | 'easyWeek'>;
export interface Period<T> {
  number: number;
  /** Første tellende økt, og første tellende økt i neste periode. */
  from: number; to: number | null;
  /** Siste tellende økt. */
  lastAt: number;
  /** Tellende økter. */
  count: number; finished: boolean;
  /** Alle styrkeøkter i perioden, også bonus, korte og lette. Eldste først. */
  sessions: T[];
}

/** Periodene regnes ut fra øktene hver gang. Retter eller sletter jeg en økt, stemmer de fortsatt. */
export function periodsOf<T extends S>(sessions: T[], length: number): Period<T>[] {
  const done = sessions.filter((s) => isStrength(s) && s.status === 'fullført' && !s.uncounted).sort((a, b) => a.startedAt - b.startedAt);
  const counting = done.filter(countsInPeriod);
  return Array.from({ length: Math.ceil(counting.length / length) }, (_, n) => {
    const mine = counting.slice(n * length, (n + 1) * length), to = counting[(n + 1) * length]?.startedAt ?? null, from = mine[0]!.startedAt;
    return {
      number: n + 1, from, to, lastAt: mine.at(-1)!.startedAt, count: mine.length, finished: mine.length === length,
      sessions: done.filter((s) => (n === 0 || s.startedAt >= from) && (to === null || s.startedAt < to)),
    };
  });
}

/** Perioden neste økt hører til, fra 1. */
export const periodNumber = (sessions: S[], length: number): number => Math.floor(sessions.filter(countsInPeriod).length / length) + 1;

/** Store øvelser som passer for færre reps og mer vekt. */
const BIG = new Set(['beinpress', 'rdl-manualer', 'brystpress', 'skra-brystpress', 'kabelroing', 'nedtrekk', 'goblet-squat', 'hip-thrust', 'manualpress', 'assistert-pullup', 'glute-drive', 'roing-bryststotte']);

/** Repsmålet med valgt fokus. Gjelder øvelser med 6–10 reps. Øvelser som er markert med «Gjør vondt», får aldri tyngre styrke. */
export function focusTargets<T extends Targets>(t: T, exerciseId: string, focus: Focus, hurts: boolean): T {
  if (t.min !== 6 || t.max !== 10 || exerciseId === 'hoftehinge-ett-bein') return t;
  if (focus === 'større muskler') return { ...t, min: 8, max: 12 };
  return focus === 'tyngre styrke' && BIG.has(exerciseId) && !hurts ? { ...t, min: 5, max: 8 } : t;
}

/** Styrkeøkter igjen av den lettere uka. Korte økter regnes ikke med. */
export function easyWeekLeft(week: { at: number; count: number } | null | undefined, sessions: Pick<Session, 'startedAt' | 'status' | 'easyWeek'>[]): number {
  return week ? Math.max(0, week.count - sessions.filter((s) => s.easyWeek && s.status === 'fullført' && s.startedAt >= week.at).length) : 0;
}
/** Halvparten av settene, rundet opp. */
export const easySets = (sets: number): number => Math.ceil(sets / 2);
