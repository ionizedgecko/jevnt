import { expect, test } from 'vitest';
import { liftedKg } from './summary';

const s = { type: 'arbeid' as const, kg: 10, reps: 10 };
test('løftet vekt', () => {
  expect(liftedKg(s, { type: 'vekt', equipment: 'maskin' })).toBe(100);
  expect(liftedKg(s, { type: 'vekt', equipment: 'to manualer' })).toBe(200);
  expect(liftedKg(s, { type: 'vekt', equipment: 'en manual', perSide: true })).toBe(200);
  expect(liftedKg(s, { type: 'assistert', equipment: 'assistert' })).toBe(0);
  expect(liftedKg({ ...s, type: 'oppvarming' }, { type: 'vekt', equipment: 'maskin' })).toBe(0);
});
