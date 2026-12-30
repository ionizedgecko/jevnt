import { expect, test } from 'vitest';
import { countsInPeriod } from '../logic/plan';
import { EXERCISES } from './exercises';
import { LONG } from './programs';

test('lang økt har to ekstra øvelser per økt på senteret, og alle finnes', () => {
  expect(Object.keys(LONG).sort()).toEqual(['senter-a', 'senter-b']);
  for (const list of Object.values(LONG)) { expect(list).toHaveLength(2); for (const x of list) expect(EXERCISES.some((e) => e.id === x.exerciseId)).toBe(true); }
});
test('lang økt teller som en vanlig økt', () => {
  const s = { startedAt: 0, status: 'fullført' as const, bonus: false, short: false, long: true };
  expect(countsInPeriod(s)).toBe(true);
});
