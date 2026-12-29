import { expect, test } from 'vitest';
import type { SetRow } from '../types';
import { changeOf, estimatedMax, inRange, metricsFor, muscleSets, periodStart, pointsFor, rangesFor, ticks, valueOf, weekStreak } from './progress';

const DAY = 86_400_000;
const at = (d: string) => new Date(`${d}T18:00:00`).getTime();
let n = 0;
const set = (sessionId: string, kg: number | null, reps: number | null, extra: Partial<SetRow> = {}): SetRow => ({
  id: `s${++n}`, createdAt: 0, updatedAt: 0, sessionId, sessionExerciseId: sessionId, exerciseId: 'e', locationId: 'senter', order: n, type: 'arbeid',
  kg, reps, meters: null, seconds: null, rir: null, completedAt: n, ...extra,
});
const ex = { id: 'e', type: 'vekt' as const, equipment: 'maskin' as const };
const sessions = new Map([['a', { startedAt: 10, status: 'fullført' as const }], ['b', { startedAt: 20, status: 'fullført' as const }], ['c', { startedAt: 30, status: 'aktiv' as const }]]);

test('beregnet maks for 60 kg × 10 er 80 kg, og over 12 reps beregnes den ikke', () => {
  expect(estimatedMax(60, 10)).toBe(80);
  expect(estimatedMax(60, 1)).toBe(60);
  expect(estimatedMax(60, 13)).toBeNull();
});
test('ett punkt per fullført økt, uten oppvarming og uferdige økter', () => {
  const p = pointsFor(ex, [set('b', 65, 8), set('a', 60, 10), set('a', 60, 9), set('a', 30, 8, { type: 'oppvarming' }), set('c', 90, 1), set('a', 1, 1, { exerciseId: 'x' })], sessions);
  expect(p.map((x) => x.sessionId)).toEqual(['a', 'b']);
  expect(p[0]!.sets).toHaveLength(2);
  expect(p[0]!.volume).toBe(60 * 19);
  expect(valueOf('vekt', p[1]!)).toBe(65);
  expect(changeOf('vekt', p)).toEqual({ amount: 5, unit: 'verdi' });
});
test('lik vekt sammenlignes i reps, og én økt har ingen endring', () => {
  const p = pointsFor(ex, [set('a', 40, 7), set('b', 40, 10)], sessions);
  expect(changeOf('vekt', p)).toEqual({ amount: 3, unit: 'reps' });
  expect(changeOf('vekt', p.slice(0, 1))).toBeNull();
});
test('assistert bruker minst hjelp, og andre typer har egen enhet', () => {
  expect(valueOf('hjelp', { sets: [set('a', 30, 8), set('a', 25, 6)] })).toBe(25);
  expect(metricsFor('assistert')).toEqual(['hjelp']);
  expect(metricsFor('kroppsvekt')).toEqual(['reps']);
  expect(metricsFor('tid')).toEqual(['sekunder']);
  expect(valueOf('meter', { sets: [set('a', 20, null, { meters: 25 })] })).toBe(25);
  expect(valueOf('styrke', { sets: [set('a', 20, 15)] })).toBeNull();
});
test('periodevalg vises bare når de viser noe forskjellig', () => {
  const now = at('2027-06-01');
  const pts = [now - 500 * DAY, now - 100 * DAY, now - 5 * DAY].map((t) => ({ at: t }));
  expect(rangesFor(pts, now - 10 * DAY, now)).toEqual(['periode', 'år', 'alt']);
  expect(rangesFor(pts.slice(2), now - 10 * DAY, now)).toEqual([]);
  expect(rangesFor(pts.slice(1), now - 10 * DAY, now)).toEqual(['periode', 'alt']);
  expect(rangesFor([], null, now)).toEqual([]);
  expect(inRange(pts, 'år', null, now)).toHaveLength(2);
});
test('perioden starter på nytt etter 16 tellende økter', () => {
  const s = Array.from({ length: 18 }, (_, i) => ({ startedAt: i, status: 'fullført' as const, bonus: false, short: false }));
  expect(periodStart(s, 16)).toBe(16);
  expect(periodStart(s.slice(0, 16), 16)).toBeNull();
  expect(periodStart([], 16)).toBeNull();
});
test('uker på rad: uka jeg er i, bryter ikke rekken', () => {
  const done = (d: string) => ({ startedAt: at(d), status: 'fullført' as const });
  const s = [done('2027-01-04'), done('2027-01-06'), done('2027-01-11'), done('2027-01-13')];
  expect(weekStreak(s, 2, at('2027-01-19'))).toBe(2);
  expect(weekStreak([...s, done('2027-01-18'), done('2027-01-19')], 2, at('2027-01-19'))).toBe(3);
  expect(weekStreak(s, 2, at('2027-01-26'))).toBe(0);
  expect(weekStreak([], 2, at('2027-01-26'))).toBe(0);
});
test('ukevolum: 1 til hovedmuskelen og 0,5 til hjelpemusklene', () => {
  const now = at('2027-01-06');
  const m = new Map([['e', { primary: 'rygg' as const, secondary: ['biceps' as const] }]]);
  const t = (d: string, type: SetRow['type'] = 'arbeid') => ({ type, exerciseId: 'e', completedAt: at(d) });
  expect(muscleSets([t('2027-01-04'), t('2027-01-05'), t('2027-01-05', 'oppvarming'), t('2027-01-03')], m, now)).toEqual([['rygg', 2], ['biceps', 1]]);
});
test('aksen rommer alle verdier med få, runde tall', () => {
  for (const v of [[60, 70], [60], [2.5, 10], [31.5, 52], [5, 12], [0.5], [20, 30], [60, 300], [80, 93.3]]) {
    const t = ticks(v);
    expect(t.length).toBeGreaterThanOrEqual(2);
    expect(t.length).toBeLessThanOrEqual(5);
    expect(t[0]).toBeLessThanOrEqual(Math.min(...v));
    expect(t.at(-1)).toBeGreaterThanOrEqual(Math.max(...v));
  }
});
