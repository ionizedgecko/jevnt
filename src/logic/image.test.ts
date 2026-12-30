import { expect, test } from 'vitest';
import { fitWithin, sizeText } from './image';

test('bilder skaleres til høyst 1000 piksler og beholder formen', () => {
  expect(fitWithin(4000, 3000)).toEqual({ width: 1000, height: 750 });
  expect(fitWithin(3000, 4000)).toEqual({ width: 750, height: 1000 });
  expect(fitWithin(600, 400)).toEqual({ width: 600, height: 400 });
  expect(fitWithin(9000, 2)).toEqual({ width: 1000, height: 1 });
});
test('størrelse vises på norsk', () => {
  expect(sizeText(10)).toBe('under 1 kB');
  expect(sizeText(84_400)).toBe('84 kB');
  expect(sizeText(3_240_000)).toBe('3,2 MB');
});
