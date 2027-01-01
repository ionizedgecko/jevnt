import type { Exercise, ExerciseType, Muscle, Session, SetRow } from '../types';
import { countsInPeriod, isStrength } from './plan';
import { liftedKg } from './summary';
import { weekStart } from './week';

const DAY = 86_400_000;

export type Metric = 'vekt' | 'styrke' | 'hjelp' | 'reps' | 'sekunder' | 'meter';

/** Hva som kan vises for øvelsen. Det første valget er standard. */
export function metricsFor(type: ExerciseType): Metric[] {
  return ({ vekt: ['vekt', 'styrke'], assistert: ['hjelp'], kroppsvekt: ['reps'], tid: ['sekunder'], distanse: ['vekt', 'meter'] } satisfies Record<ExerciseType, Metric[]>)[type];
}

/** Beregnet maks. Over 12 reps er anslaget for usikkert. */
export function estimatedMax(kg: number, reps: number): number | null {
  if (reps < 1 || reps > 12 || kg <= 0) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

export interface Point { sessionId: string; at: number; locationId: string; sets: SetRow[]; volume: number }

/** Ett punkt per fullført økt der øvelsen har minst ett arbeidssett, eldste først. */
export function pointsFor(exercise: Pick<Exercise, 'id' | 'type' | 'equipment' | 'perSide'>, sets: SetRow[], sessions: Map<string, Pick<Session, 'startedAt' | 'status'>>): Point[] {
  const bySession = new Map<string, Point>();
  for (const s of sets) {
    const session = sessions.get(s.sessionId);
    if (s.exerciseId !== exercise.id || session?.status !== 'fullført' || s.type === 'oppvarming') continue;
    const p = bySession.get(s.sessionId) ?? { sessionId: s.sessionId, at: session.startedAt, locationId: s.locationId, sets: [], volume: 0 };
    p.volume += liftedKg(s, exercise);
    if (s.type === 'arbeid') p.sets.push(s);
    bySession.set(s.sessionId, p);
  }
  for (const p of bySession.values()) p.sets.sort((a, b) => a.completedAt - b.completedAt);
  return [...bySession.values()].filter((p) => p.sets.length).sort((a, b) => a.at - b.at);
}

export function valueOf(metric: Metric, p: Pick<Point, 'sets'>): number | null {
  const pick = (f: (s: SetRow) => number | null) => p.sets.map(f).filter((n): n is number => n !== null);
  const values = pick((s) => (metric === 'vekt' || metric === 'hjelp' ? s.kg
    : metric === 'styrke' ? (s.kg === null || s.reps === null ? null : estimatedMax(s.kg, s.reps))
      : metric === 'reps' ? s.reps : metric === 'meter' ? s.meters : s.seconds));
  if (!values.length) return null;
  return metric === 'hjelp' ? Math.min(...values) : Math.max(...values);
}

/** Endring fra første til siste økt. Er vekten lik, sammenlignes flest reps på den vekten. */
export function changeOf(metric: Metric, points: Point[]): { amount: number; unit: 'verdi' | 'reps' | 'strikk' } | null {
  const first = points[0], last = points.at(-1);
  if (!first || !last || first === last) return null;
  // Med en annen strikk kan ikke repsene sammenlignes.
  const band = (p: Point) => Math.max(0, ...p.sets.map((s) => s.kg ?? 0));
  if (metric === 'reps' && band(first) && band(last) && band(first) !== band(last)) return { amount: band(last) - band(first), unit: 'strikk' };
  const a = valueOf(metric, first), b = valueOf(metric, last);
  if (a === null || b === null) return null;
  if (a !== b || (metric !== 'vekt' && metric !== 'hjelp')) return { amount: b - a, unit: 'verdi' };
  const reps = (p: Point) => Math.max(0, ...p.sets.filter((s) => s.kg === a).map((s) => s.reps ?? 0));
  return { amount: reps(last) - reps(first), unit: 'reps' };
}

export type Range = 'periode' | 'år' | 'alt';

/** Når perioden jeg er i, startet. Null før den første økten i en ny periode. */
export function periodStart(sessions: Pick<Session, 'startedAt' | 'status' | 'bonus' | 'short' | 'kind' | 'uncounted' | 'easyWeek'>[], length: number): number | null {
  const counting = sessions.filter(countsInPeriod).map((s) => s.startedAt).sort((a, b) => a - b);
  return counting[Math.floor(counting.length / length) * length] ?? null;
}

export function inRange<T extends { at: number }>(points: T[], range: Range, start: number | null, now: number): T[] {
  if (range === 'alt') return points;
  const from = range === 'år' ? now - 365 * DAY : start;
  return from === null ? [] : points.filter((p) => p.at >= from);
}

/** Bare valg som viser noe forskjellig. Tom liste når det ikke er noe å velge mellom. */
export function rangesFor(points: { at: number }[], start: number | null, now: number): Range[] {
  const count = (r: Range) => inRange(points, r, start, now).length;
  const out: Range[] = ['alt'];
  if (count('år') > 0 && count('år') < points.length) out.unshift('år');
  if (count('periode') > 0 && count('periode') < count(out[0]!)) out.unshift('periode');
  return out.length > 1 ? out : [];
}

/** Uker på rad der ukemålet er nådd. Uka jeg er i, bryter aldri rekken. */
export function weekStreak(sessions: Pick<Session, 'startedAt' | 'status' | 'kind' | 'uncounted'>[], goal: number, now: number): number {
  const perWeek = new Map<number, number>();
  for (const s of sessions) if (s.status === 'fullført' && isStrength(s) && !s.uncounted) { const w = weekStart(s.startedAt); perWeek.set(w, (perWeek.get(w) ?? 0) + 1); }
  let week = weekStart(now);
  let streak = (perWeek.get(week) ?? 0) >= goal ? 1 : 0;
  for (;;) {
    week = weekStart(week - 3 * DAY);
    if ((perWeek.get(week) ?? 0) < goal) return streak;
    streak++;
  }
}

/** Arbeidssett per muskelgruppe denne uka: 1 til hovedmuskelen og 0,5 til hjelpemusklene. */
export function muscleSets(sets: Pick<SetRow, 'type' | 'exerciseId' | 'completedAt'>[], exercises: Map<string, Pick<Exercise, 'primary' | 'secondary'>>, now: number): [Muscle, number][] {
  const from = weekStart(now);
  const out = new Map<Muscle, number>();
  for (const s of sets) {
    const e = exercises.get(s.exerciseId);
    if (s.type !== 'arbeid' || s.completedAt < from || s.completedAt > now || !e) continue;
    out.set(e.primary, (out.get(e.primary) ?? 0) + 1);
    for (const m of e.secondary) out.set(m, (out.get(m) ?? 0) + 0.5);
  }
  return [...out].sort((a, b) => b[1] - a[1]);
}

/** To til fire runde akseverdier som rommer alle tallene. */
export function ticks(values: number[]): number[] {
  const min = Math.min(...values), max = Math.max(...values);
  const span = max - min;
  const base = 10 ** Math.floor(Math.log10(Math.max(span, max * 0.05, 1) / 3));
  const step = [1, 2, 2.5, 5, 10, 20].map((m) => m * base).find((s) => Math.ceil(max / s + 1e-9) - Math.floor(min / s - 1e-9) <= 3) ?? 20 * base;
  const whole = Math.max(step, values.every(Number.isInteger) ? 1 : step);
  const lo = Math.max(0, Math.floor(min / whole - 1e-9) * whole);
  const out: number[] = [];
  for (let t = lo; ; t += whole) { out.push(Math.round(t * 100) / 100); if (t >= max + 1e-9 || out.length > 5) return out; }
}
