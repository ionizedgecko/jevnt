import { expect, test } from 'vitest';
import { lightMode, lightSets, suggestSet, type SuggestInput } from './suggest';

const base: SuggestInput = { type: 'vekt', scale: { step: 2.5 }, proposal: { kg: 60, amounts: [9, 9, 8] }, index: 0, current: [] };

test('forslaget gjelder sett for sett', () => {
  expect(suggestSet(base)).toEqual({ kg: 60, reps: 9, meters: null, seconds: null });
  expect(suggestSet({ ...base, index: 2 })).toMatchObject({ kg: 60, reps: 8 });
  expect(suggestSet({ ...base, index: 4 })).toMatchObject({ reps: 8 });
  expect(suggestSet({ ...base, proposal: { kg: null, amounts: [6] } }).kg).toBeNull();
});
test('vekten jeg nettopp brukte, følger med til neste sett', () => {
  expect(suggestSet({ ...base, current: [{ kg: 65, completedAt: 1 }], index: 1 })).toMatchObject({ kg: 65, reps: 9 });
});
test('gjør det vondt i økten, blir resten av settene lettere, men bare én gang', () => {
  expect(suggestSet({ ...base, painAt: 5 }).kg).toBe(52.5);
  expect(suggestSet({ ...base, current: [{ kg: 60, completedAt: 1 }], painAt: 5, index: 1 }).kg).toBe(52.5);
  expect(suggestSet({ ...base, current: [{ kg: 60, completedAt: 1 }, { kg: 52.5, completedAt: 9 }], painAt: 5, index: 2 }).kg).toBe(52.5);
  expect(suggestSet({ ...base, type: 'assistert', scale: { step: 5 }, proposal: { kg: 30, amounts: [8] }, painAt: 5 }).kg).toBe(40);
  expect(suggestSet({ ...base, scale: { loads: [{ kg: 60, perSide: [] }] }, painAt: 5 }).kg).toBeNull();
});
test('kroppsvekt har aldri kg, og bæring har meter', () => {
  expect(suggestSet({ ...base, type: 'kroppsvekt', proposal: { kg: null, amounts: [8] } })).toMatchObject({ kg: null, reps: 8 });
  expect(suggestSet({ ...base, type: 'distanse', proposal: { kg: 20, amounts: [25] } })).toEqual({ kg: 20, reps: null, meters: 25, seconds: null });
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
