import type { Exercise, SetRow } from '../types';
import { estimatedMax, type Point } from './progress';

export type RecordKind = 'vekt' | 'styrke' | 'hjelp' | 'reps' | 'sekunder' | 'meter';
/** En beste verdi. `kg` er vekten den ble gjort på, når det betyr noe. */
export interface Best { kind: RecordKind; value: number; kg: number | null; at: number; sessionId: string }
export interface NewRecord extends Best { previous: number }

type E = Pick<Exercise, 'type'>;
type P = Pick<Point, 'sessionId' | 'at' | 'sets'>;
const AMOUNT = { vekt: 'reps', assistert: 'reps', kroppsvekt: 'reps', tid: 'seconds', distanse: 'meters' } as const satisfies Record<Exercise['type'], keyof SetRow>;
const KIND = { reps: 'reps', seconds: 'sekunder', meters: 'meter' } as const;

const done = (p: P, type: Exercise['type']) => p.sets.filter((s) => s.type === 'arbeid' && (s[AMOUNT[type]] ?? 0) > 0);
/** Tyngst er best, bortsett fra for assistert, der minst hjelp er best. */
const better = (type: Exercise['type'], a: number, b: number) => (type === 'assistert' ? a < b : a > b);

/** Høyeste tall per vekt. Øvelser uten vekt samles under null. */
function perKg(points: P[], type: Exercise['type']): Map<number | null, number> {
  const out = new Map<number | null, number>();
  for (const p of points) for (const s of done(p, type)) out.set(s.kg, Math.max(out.get(s.kg) ?? 0, s[AMOUNT[type]]!));
  return out;
}
function bestKg(points: P[], type: Exercise['type']): number | null {
  const all = points.flatMap((p) => done(p, type).flatMap((s) => (s.kg === null ? [] : [s.kg])));
  return all.length ? all.reduce((a, b) => (better(type, b, a) ? b : a)) : null;
}
/** Hele kg, så en rekord alltid vises som et høyere tall enn den forrige. */
function bestMax(points: P[]): number | null {
  const all = points.flatMap((p) => done(p, 'vekt').flatMap((s) => { const m = estimatedMax(s.kg ?? 0, s.reps ?? 0); return m === null ? [] : [Math.round(m)]; }));
  return all.length ? Math.max(...all) : null;
}

/**
 * Hva økten ga, sammenlignet med alle tidligere økter. Regnes alltid ut fra settene og lagres aldri,
 * så tallene blir riktige også når en økt forkastes eller et sett rettes.
 */
export function recordsIn(ex: E, points: P[], sessionId: string): { first: boolean; records: NewRecord[] } {
  const here = points.find((p) => p.sessionId === sessionId);
  if (!here || !done(here, ex.type).length) return { first: false, records: [] };
  const before = points.filter((p) => p.at < here.at && done(p, ex.type).length);
  if (!before.length) return { first: true, records: [] };
  const { type } = ex;
  const out: NewRecord[] = [];
  const add = (kind: RecordKind, value: number, previous: number, kg: number | null = null) => out.push({ kind, value, previous, kg, at: here.at, sessionId });

  const kg = bestKg([here], type), oldKg = bestKg(before, type);
  if (kg !== null && oldKg !== null && better(type, kg, oldKg)) add(type === 'assistert' ? 'hjelp' : 'vekt', kg, oldKg);
  if (type === 'vekt') {
    const max = bestMax([here]), oldMax = bestMax(before);
    if (max !== null && oldMax !== null && max > oldMax) add('styrke', max, oldMax);
  }
  // Flest reps, lengst tid eller lengst avstand på en vekt jeg har brukt før. Bare den beste vekten nevnes.
  const old = perKg(before, type);
  const more = [...perKg([here], type)].filter(([k, n]) => n > (old.get(k) ?? Infinity)).sort(([a], [b]) => (better(type, a ?? 0, b ?? 0) ? -1 : 1))[0];
  if (more) add(KIND[AMOUNT[type]], more[1], old.get(more[0])!, more[0]);
  return { first: false, records: out };
}

/** De beste tallene til nå, med økten der de ble nådd første gang. */
export function bestsOf(ex: E, points: P[]): Best[] {
  const { type } = ex;
  const out: Best[] = [];
  const add = (kind: RecordKind, value: number | null, hit: (p: P) => boolean, kg: number | null = null) => {
    const p = value === null ? undefined : [...points].sort((a, b) => a.at - b.at).find(hit);
    if (p) out.push({ kind, value: value!, kg, at: p.at, sessionId: p.sessionId });
  };
  const top = bestKg(points, type);
  // Har jeg bare gjort øvelsen uten vekt, er det ingen tyngste vekt å vise.
  if (top !== null && (top > 0 || type === 'assistert')) add(type === 'assistert' ? 'hjelp' : 'vekt', top, (p) => bestKg([p], type) === top);
  if (type === 'vekt') { const max = bestMax(points); add('styrke', max, (p) => bestMax([p]) === max); }
  // Flest reps på den beste vekten.
  const n = perKg(points, type).get(top);
  if (n !== undefined) add(KIND[AMOUNT[type]], n, (p) => perKg([p], type).get(top) === n, top);
  return out;
}
