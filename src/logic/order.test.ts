import { expect, test } from 'vitest';
import { doNow, exerciseDone, moveBy, takeLater } from './order';

const list = (s: string) => s.split(' ').map((x) => ({ id: x[0]!, done: x.endsWith('*') }));

test('flytter opp og ned, men ikke ut av listen', () => {
  expect(moveBy(list('a b c'), 'b', -1).join('')).toBe('bac');
  expect(moveBy(list('a b c'), 'b', 1).join('')).toBe('acb');
  expect(moveBy(list('a b c'), 'a', -1).join('')).toBe('abc');
  expect(moveBy(list('a b c'), 'c', 1).join('')).toBe('abc');
});

test('«Gjør nå» legger øvelsen før den jeg holder på med, eller etter når den er ferdig', () => {
  expect(doNow(list('a* b c d'), 'b', 'd').join('')).toBe('adbc');
  expect(doNow(list('a* b c d'), 'a', 'd').join('')).toBe('adbc');
  expect(doNow(list('a b* c d'), 'c', 'a').join('')).toBe('bacd');
  expect(doNow(list('a b c'), 'b', 'b').join('')).toBe('abc');
});

test('«Opptatt, ta senere» flytter forbi neste øvelse som ikke er ferdig', () => {
  expect(takeLater(list('a b c'), 'a')).toEqual({ ids: ['b', 'a', 'c'], next: 'b' });
  expect(takeLater(list('a b* c d'), 'a')).toEqual({ ids: ['b', 'c', 'a', 'd'], next: 'c' });
  expect(takeLater(list('a b c'), 'c')).toBeNull();
  expect(takeLater(list('a b c*'), 'b')).toBeNull();
});

test('en øvelse er ferdig når settene er gjort eller hoppet over', () => {
  expect(exerciseDone({ plannedSets: 3 }, 2)).toBe(false);
  expect(exerciseDone({ plannedSets: 3 }, 3)).toBe(true);
  expect(exerciseDone({ plannedSets: 0 }, 0)).toBe(false);
  expect(exerciseDone({ plannedSets: 0, skipped: 3 }, 0)).toBe(true);
});
