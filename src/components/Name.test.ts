import { expect, it } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { MOVES } from '../data/moves';
import { wordParts } from './Name';

it('deler lange ord mellom leddene', () => {
  expect(wordParts('Brystpressmaskin')).toEqual(['Bryst', 'press', 'maskin']);
  expect(wordParts('skulderbladtrekk')).toEqual(['skulder', 'blad', 'trekk']);
  expect(wordParts('Nedtrekk')).toEqual(['Nedtrekk']);
});
it('alle lange ord i øvelsesnavnene kan deles, og ingen del er kortere enn tre bokstaver', () => {
  const words = [...EXERCISES, ...MOVES].flatMap((e) => e.name.split(/[^a-zæøå]+/i));
  for (const w of words) for (const p of wordParts(w)) { expect(p.length, w).toBeLessThanOrEqual(10); if (w.length > 2) expect(p.length, w).toBeGreaterThan(2); }
});
