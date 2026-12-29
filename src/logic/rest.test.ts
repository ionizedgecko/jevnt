import { expect, test } from 'vitest';
import { adjustRest, remaining, shouldSignal } from './rest';

test('tiden regnes fra sluttidspunktet', () => {
  expect(remaining(100_000, 10_000)).toBe(90);
  expect(remaining(100_000, 99_500)).toBe(1);
  expect(remaining(100_000, 500_000)).toBe(0);
});
test('legger til og trekker fra 15 sekunder', () => {
  expect(adjustRest(100_000, 10_000, 15)).toBe(115_000);
  expect(adjustRest(20_000, 10_000, -15)).toBe(10_000);
  expect(adjustRest(5_000, 10_000, 15)).toBe(25_000);
});
test('gir ikke signal lenge etterpå', () => {
  expect(shouldSignal(10_000, 9_999)).toBe(false);
  expect(shouldSignal(10_000, 10_200)).toBe(true);
  expect(shouldSignal(10_000, 60_000)).toBe(false);
});
