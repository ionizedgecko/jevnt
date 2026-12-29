import { expect, test } from 'vitest';
import { lightMode, lightSets, reason, suggestSet, type SuggestInput } from './suggest';

const set = (kg: number | null, reps: number | null, meters: number | null = null) => ({ kg, reps, meters, seconds: null, type: 'arbeid' as const });
const base: SuggestInput = { type: 'vekt', goal: { min: 10, max: 10 }, index: 0, current: [], last: [], scale: { step: 2.5 } };

test('uten historikk er vekten tom og reps er målet', () => {
  expect(suggestSet(base)).toEqual({ kg: null, reps: 10, meters: null, seconds: null });
  expect(reason(base, true)).toContain('omtrent 4 reps igjen');
});
test('samme som sist, sett for sett', () => {
  const last = [set(60, 10), set(60, 9), set(57.5, 8)];
  expect(suggestSet({ ...base, last, index: 2 })).toMatchObject({ kg: 57.5, reps: 8 });
  expect(suggestSet({ ...base, last: last.slice(0, 2), index: 2 })).toMatchObject({ kg: 60, reps: 9 });
});
test('vekten jeg nettopp brukte, følger med til neste sett', () => {
  expect(suggestSet({ ...base, last: [set(60, 10)], current: [set(65, 8)], index: 1 })).toMatchObject({ kg: 65, reps: 10 });
});
test('tidligere vekt gir 20 % lavere forslag, rundet ned', () => {
  const reference = { kg: 60, text: '3 × 12', unconfirmed: true };
  expect(suggestSet({ ...base, reference }).kg).toBe(47.5);
  expect(reason({ ...base, reference }, true)).toContain('ubekreftet');
  expect(suggestSet({ ...base, reference, last: [set(50, 8)] }).kg).toBe(50);
});
test('kroppsvekt har aldri kg, og bæring har meter', () => {
  expect(suggestSet({ ...base, type: 'kroppsvekt' }).kg).toBeNull();
  expect(suggestSet({ ...base, type: 'distanse', goal: { min: 20, max: 30 }, last: [set(20, null, 25)] })).toEqual({ kg: 20, reps: null, meters: 25, seconds: null });
});
test('beinpress 100 kg, steg 5: lette sett 50 × 8 og 75 × 4', () => {
  expect(lightSets(100, 'vekt', { step: 5 }, 'full')).toEqual([{ kg: 50, reps: 8 }, { kg: 75, reps: 4 }]);
});
test('assistert pull-up varmes opp med to steg mer hjelp', () => {
  expect(lightSets(30, 'assistert', { step: 5 }, 'ett')).toEqual([{ kg: 40, reps: 6 }]);
});
test('ingen lette sett uten vekt, eller når de blir like tunge', () => {
  expect(lightSets(null, 'vekt', { step: 5 }, 'full')).toEqual([]);
  expect(lightSets(2.5, 'vekt', { loads: [{ kg: 2.5, perSide: [] }] }, 'ett')).toEqual([]);
  expect(lightMode(0, 'bære', false)).toBe('ingen');
  expect(lightMode(2, 'maskin', false)).toBe('ett');
  expect(lightMode(2, 'stang', true)).toBe('ingen');
});
