import { expect, test } from 'vitest';
import { clock, kg, parseNum } from './format';

test('vekt vises med komma', () => {
  expect(kg(62.5)).toBe('62,5 kg');
  expect(kg(21.3)).toBe('21,3 kg');
  expect(kg(40)).toBe('40 kg');
});
test('leser komma og punktum, avviser tull', () => {
  expect(parseNum('62,5')).toBe(62.5);
  expect(parseNum('8.25')).toBe(8.25);
  expect(parseNum('')).toBeNull();
  expect(parseNum('1,2,3')).toBeNull();
});
test('klokke', () => {
  expect(clock(150)).toBe('2:30');
  expect(clock(-3)).toBe('0:00');
});
