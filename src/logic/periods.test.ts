import { expect, test } from 'vitest';
import { easySets, easyWeekLeft, focusTargets, periodNumber, periodsOf } from './periods';
import { periodPosition } from './plan';

const DAY = 86_400_000, T0 = new Date('2031-03-03T18:00:00').getTime();
const run = (n: number, extra: Record<number, object> = {}) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, startedAt: T0 + i * 3 * DAY, status: 'fullført' as const, bonus: false, short: false, ...extra[i] }));
const target = { sets: 3, min: 6, max: 10, easySets: 2, easyMin: 10, easyMax: 10, restSec: 120 };

test('økt 16 fullfører perioden, og økt 17 starter neste', () => {
  expect([periodNumber(run(15), 16), periodPosition(run(15), 16)]).toEqual([1, 16]);
  expect([periodNumber(run(16), 16), periodPosition(run(16), 16)]).toEqual([2, 1]);
  const [one, two] = periodsOf(run(17), 16);
  expect([one!.finished, one!.count, one!.to, two!.finished, two!.count]).toEqual([true, 16, T0 + 48 * DAY, false, 1]);
  expect(periodsOf([], 16)).toEqual([]);
});
test('bonus, korte økter og lettere uke er med i gjennomgangen, men flytter ikke perioden', () => {
  const s = run(19, { 3: { bonus: true }, 5: { short: true }, 7: { easyWeek: true }, 8: { uncounted: true } });
  const all = periodsOf(s, 16);
  expect(all.length).toBe(1); expect([all[0]!.count, all[0]!.sessions.length]).toEqual([15, 18]);
});
test('slettes en økt i en ferdig periode, regnes grensen ut på nytt', () => {
  expect(periodsOf(run(17).slice(1), 16).map((p) => p.count)).toEqual([16]);
});
test('fokus endrer bare øvelser med 6–10 reps, og aldri til tyngre når det gjør vondt', () => {
  const range = (id: string, f: Parameters<typeof focusTargets>[2], hurts = false, t = target) => { const x = focusTargets(t, id, f, hurts); return [x.min, x.max, x.sets]; };
  expect(range('beinpress', 'grunnstyrke')).toEqual([6, 10, 3]);
  expect(range('beinpress', 'større muskler')).toEqual([8, 12, 3]);
  expect(range('beinpress', 'tyngre styrke')).toEqual([5, 8, 3]);
  expect(range('beinpress', 'tyngre styrke', true)).toEqual([6, 10, 3]);
  expect(range('skulderpress-maskin', 'tyngre styrke')).toEqual([6, 10, 3]);
  expect(range('floor-press', 'tyngre styrke', false, { ...target, min: 10, max: 15 })).toEqual([10, 15, 3]);
});
test('lettere uke varer et antall økter, uansett dato', () => {
  const week = { at: T0, count: 2 };
  expect(easyWeekLeft(null, [])).toBe(0);
  expect(easyWeekLeft(week, run(2))).toBe(2);
  expect(easyWeekLeft(week, run(3, { 0: { easyWeek: true }, 1: { easyWeek: true, status: 'aktiv' } }))).toBe(1);
  expect(easyWeekLeft(week, run(3, { 0: { easyWeek: true }, 2: { easyWeek: true } }))).toBe(0);
  expect([1, 2, 3, 4].map(easySets)).toEqual([1, 1, 2, 2]);
});
