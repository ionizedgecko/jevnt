import { expect, test } from 'vitest';
import { ASK_MS, repsLeft, repsLeftGoal, setToAsk } from './repsLeft';

const set = (id: string, completedAt: number, rir: number | null = null, type: 'arbeid' | 'oppvarming' | 'dropp' = 'arbeid') => ({ id, completedAt, rir, type });

test('bruker svaret fra siste sett', () => {
  expect(repsLeft([set('a', 1), set('b', 2), set('c', 3, 2)])).toBe(2);
});
test('er flere sett besvart, gjelder det laveste', () => {
  expect(repsLeft([set('a', 1, 1), set('b', 2), set('c', 3, 3)])).toBe(1);
  expect(repsLeft([set('a', 1, 0), set('b', 2, 4)])).toBe(0);
});
test('uten svar er reps igjen ukjent, og bare arbeidssett teller', () => {
  expect(repsLeft([set('a', 1)])).toBeNull();
  expect(repsLeft([set('a', 1, 0, 'oppvarming'), set('b', 2, 3), set('c', 3, 0, 'dropp')])).toBe(3);
});
test('spør bare etter siste arbeidssett', () => {
  expect(setToAsk([set('a', 1000)], 2, 1100)).toBeNull();
  expect(setToAsk([set('a', 1000), set('b', 2000)], 0, 2100)).toBe('b');
  expect(setToAsk([set('a', 1000), set('b', 2000, null, 'dropp')], 0, 2100)).toBeNull();
  expect(setToAsk([], 0, 1)).toBeNull();
});
test('spør ikke om noe som er besvart eller lenge siden', () => {
  expect(setToAsk([set('a', 1000, 2)], 0, 1100)).toBeNull();
  expect(setToAsk([set('a', 1000)], 0, 1000 + ASK_MS)).toBeNull();
});
test('målet følger perioden', () => {
  expect(repsLeftGoal('rolig')).toBe('Mål nå: omtrent 4');
  expect(repsLeftGoal('styrke')).toBe('Mål: 2–3');
});
