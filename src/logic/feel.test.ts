import { expect, test } from 'vitest';
import type { Feel } from '../types';
import { ASK_MS, easyStartKg, exerciseFeel, feelFromReps, feelOf, feelText, mayIncrease, setToAsk } from './feel';

const set = (id: string, completedAt: number, feel: Feel | null = null, type: 'arbeid' | 'oppvarming' | 'dropp' = 'arbeid') => ({ id, completedAt, feel, rir: null, type });

test('gamle svar beholder meningen sin', () => {
  expect([0, 1, 2, 3, 4].map(feelFromReps)).toEqual(['tungt', 'tungt', 'passe', 'passe', 'lett']);
  expect(feelFromReps(null)).toBeNull();
  expect(feelOf({ rir: 3 })).toBe('passe');
  expect(feelOf({ rir: 3, feel: 'tungt' })).toBe('tungt');
  expect(feelOf({ rir: 3, feel: null })).toBeNull();
});
test('bruker svaret fra siste sett, og det tyngste når flere er besvart', () => {
  expect(exerciseFeel([set('a', 1), set('b', 2), set('c', 3, 'passe')])).toBe('passe');
  expect(exerciseFeel([set('a', 1, 'tungt'), set('b', 2), set('c', 3, 'lett')])).toBe('tungt');
  expect(exerciseFeel([set('a', 1)])).toBeNull();
  expect(exerciseFeel([set('a', 1, 'tungt', 'oppvarming'), set('b', 2, 'lett'), set('c', 3, 'tungt', 'dropp')])).toBe('lett');
});
test('spør bare etter siste arbeidssett, og bare rett etterpå', () => {
  expect(setToAsk([set('a', 1000)], 2, 1100)).toBeNull();
  expect(setToAsk([set('a', 1000), set('b', 2000)], 0, 2100)).toBe('b');
  expect(setToAsk([set('a', 1000), set('b', 2000, null, 'dropp')], 0, 2100)).toBeNull();
  expect(setToAsk([set('a', 1000, 'passe')], 0, 1100)).toBeNull();
  expect(setToAsk([set('a', 1000)], 0, 1000 + ASK_MS)).toBeNull();
  expect(setToAsk([], 0, 1)).toBeNull();
});
test('rolig start: Tungt gir 10 % lavere, Passe og Lett beholder', () => {
  expect(easyStartKg(40, 'tungt', 'vekt', { step: 2.5 })).toBe(35);
  expect(easyStartKg(40, 'passe', 'vekt', { step: 2.5 })).toBe(40);
  expect(easyStartKg(40, 'lett', 'vekt', { step: 2.5 })).toBe(40);
  expect(easyStartKg(40, null, 'vekt', { step: 2.5 })).toBe(40);
  expect(easyStartKg(30, 'tungt', 'assistert', { step: 5 })).toBe(40);
});
test('økning krever øvre repsgrense i alle sett og ikke Tungt', () => {
  expect(mayIncrease([10, 10, 10], 3, 10, 'passe')).toBe(true);
  expect(mayIncrease([10, 10, 10], 3, 10, 'lett')).toBe(true);
  expect(mayIncrease([10, 10, 10], 3, 10, null)).toBe(true);
  expect(mayIncrease([10, 10, 10], 3, 10, 'tungt')).toBe(false);
  expect(mayIncrease([10, 9, 10], 3, 10, 'lett')).toBe(false);
  expect(mayIncrease([10, 10], 3, 10, 'lett')).toBe(false);
});
test('setningen sier hva neste forslag blir', () => {
  expect(feelText('lett', 'rolig', 'vekt', 10)).toBe('Akkurat riktig i rolig start. Neste forslag er samme vekt.');
  expect(feelText('tungt', 'rolig', 'assistert', 8)).toContain('mer hjelp');
  expect(feelText('tungt', 'styrke', 'vekt', 10)).toBe('Nær grensen i dag. Vekten øker ikke neste gang.');
  expect(feelText('passe', 'styrke', 'vekt', 10)).toContain('mer vekt når alle settene når 10');
  expect(feelText('passe', 'styrke', 'kroppsvekt', 12)).not.toContain('vekt');
});
test('setningen lover aldri mer vekt når noe stopper økningen', () => {
  for (const s of ['vondt', 'lett', 'tyngst', 'gammel'] as const) for (const f of ['tungt', 'passe', 'lett'] as const) for (const p of ['rolig', 'styrke'] as const) expect(feelText(f, p, 'vekt', 10, s)).not.toContain('mer vekt');
});
