import { expect, test } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { LOADS } from '../data/joints';
import type { Form } from '../types';
import { equipmentAt } from './place';
import { alternativesFor, readinessOf, setsToday, soreJoints } from './form';

const form = (o: Partial<Form> = {}): Form => ({ energy: 'god', body: 'god', joints: [], ...o });
const byId = (id: string) => EXERCISES.find((e) => e.id === id)!;
const base = { available: equipmentAt('senter'), inSession: [], hurting: [], joints: [], loads: LOADS };

test('den dårligste av energi og ledd gjelder, og dagsform kan hoppes over', () => {
  expect(readinessOf(null)).toBeNull();
  expect(readinessOf(form())).toBe('god');
  expect(readinessOf(form({ energy: 'middels' }))).toBe('middels');
  expect(readinessOf(form({ energy: 'middels', body: 'dårlig' }))).toBe('dårlig');
  expect([setsToday(3, 'dårlig'), setsToday(1, 'dårlig'), setsToday(3, 'middels'), setsToday(3, null)]).toEqual([2, 1, 3, 3]);
});
test('vondt ledd gjelder bare øvelser som belaster det', () => {
  const f = form({ body: 'middels', joints: ['kne'] });
  expect(soreJoints(f, LOADS.beinpress!)).toEqual({ joints: ['kne'], rest: false });
  expect(soreJoints({ ...f, swollen: true }, LOADS.beinpress!)).toEqual({ joints: ['kne'], rest: true });
  expect(soreJoints(f, LOADS.brystpress!)).toBeNull();
  expect(soreJoints(form({ joints: ['kne'] }), LOADS.beinpress!)).toBeNull();
});
test('alternativet finnes på stedet, er ikke i økten og belaster ikke det vonde leddet', () => {
  const ids = (id: string, o = {}) => alternativesFor(byId(id), EXERCISES, { ...base, ...o }).map((e) => e.id);
  expect(ids('beinpress')).toEqual(['goblet-squat', 'glute-bridge']);
  expect(ids('beinpress', { joints: ['kne'] })).toEqual(['glute-bridge']);
  expect(ids('beinpress', { inSession: ['goblet-squat'], hurting: ['glute-bridge'] })).toEqual([]);
  expect(ids('enarms-roing', { available: equipmentAt('hjemme') })).toEqual([]);
  expect(ids('pushup-knestaende', { available: equipmentAt('hjemme') })).toEqual(['floor-press', 'puteklem']);
  expect(ids('floor-press', { available: equipmentAt('et nytt sted') })).toEqual(['pushup-knestaende']);
});
test('hver øvelse har ledd', () => expect(Object.keys(LOADS).sort()).toEqual(EXERCISES.map((e) => e.id).sort()));
