import { expect, test } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { JOINT_LOAD, LOADS } from '../data/joints';
import { gentler, restful } from './joints';
import type { Form, Joint } from '../types';
import { equipmentAt } from './place';
import { alternativesFor, readinessOf, setsToday, soreJoints } from './form';

const form = (o: Partial<Form> = {}): Form => ({ energy: 'god', body: 'god', joints: [], ...o });
const byId = (id: string) => EXERCISES.find((e) => e.id === id)!;
const base = { available: equipmentAt('senter'), inSession: [], hurting: [] };

test('den dårligste av energi og ledd gjelder, og dagsform kan hoppes over', () => {
  expect(readinessOf(null)).toBeNull();
  expect(readinessOf(form())).toBe('god');
  expect(readinessOf(form({ energy: 'middels' }))).toBe('middels');
  expect(readinessOf(form({ energy: 'middels', body: 'dårlig' }))).toBe('dårlig');
  expect([setsToday(3, 'dårlig'), setsToday(1, 'dårlig'), setsToday(3, 'middels'), setsToday(3, null)]).toEqual([2, 1, 3, 3]);
});
test('vondt ledd gjelder bare øvelser som belaster det', () => {
  const f = form({ body: 'middels', joints: ['kne'] });
  expect(soreJoints(f, JOINT_LOAD.beinpress!)).toEqual({ joints: ['kne'], much: ['kne'], rest: false });
  // «Litt» gir bare et råd, men er leddet hovent, frarådes øvelsen uansett.
  expect(soreJoints(f, JOINT_LOAD['kneboy-stol']!)).toEqual({ joints: ['kne'], much: [], rest: false });
  expect(soreJoints({ ...f, swollen: true }, JOINT_LOAD['kneboy-stol']!)).toEqual({ joints: ['kne'], much: [], rest: true });
  expect(soreJoints({ ...f, swollen: true }, JOINT_LOAD['pushup-vegg']!)).toBeNull();
  expect(soreJoints({ ...f, swollen: true }, JOINT_LOAD.beinpress!)).toEqual({ joints: ['kne'], much: ['kne'], rest: true });
  expect(soreJoints(f, JOINT_LOAD.brystpress!)).toBeNull();
  expect(soreJoints(form({ joints: ['kne'] }), JOINT_LOAD.beinpress!)).toBeNull();
});
test('alternativet finnes på stedet, er ikke i økten og belaster ikke det vonde leddet', () => {
  const ids = (id: string, { joints = [], ...o }: { joints?: Joint[]; inSession?: string[]; hurting?: string[]; available?: ReturnType<typeof equipmentAt> } = {}) => alternativesFor(gentler(byId(id), joints), EXERCISES, { ...base, ...o }).map((e) => e.id);
  expect(ids('beinpress')).toEqual(['goblet-squat', 'glute-bridge']);
  expect(ids('beinpress', { joints: ['kne'] })).toEqual(['glute-bridge', 'kneboy-stol']);
  expect(ids('beinpress', { inSession: ['goblet-squat'], hurting: ['glute-bridge'] })).toEqual([]);
  expect(ids('enarms-roing', { available: equipmentAt('hjemme') })).toEqual([]);
  expect(ids('pushup-knestaende', { available: equipmentAt('hjemme') })).toEqual(['floor-press', 'puteklem']);
  expect(ids('floor-press', { available: equipmentAt('et nytt sted') })).toEqual(['pushup-knestaende']);
});
test('hovent ledd: bare øvelser som ikke belaster det, ellers ingen', () => {
  const free = (id: string, j: Joint) => restful(gentler(byId(id), [j]), [j]);
  expect(free('beinpress', 'kne')).toEqual(['glute-bridge']);
  expect(free('kneboy-stol', 'kne')).toContain('glute-bridge-gulv');
  expect(free('kabelroing', 'skulder')).not.toContain('enarms-roing');
  expect(free('kabelroing', 'fingre')).toEqual(['skulderbladtrekk'].filter((id) => gentler(byId('kabelroing'), ['fingre']).includes(id)));
  for (const e of EXERCISES) for (const j of ['kne', 'skulder', 'fingre', 'fot'] as Joint[]) for (const id of free(e.id, j)) expect(JOINT_LOAD[id]![j], `${e.id} ${j} ${id}`).toBeUndefined();
});
test('hver øvelse har ledd', () => expect(Object.keys(LOADS).sort()).toEqual(EXERCISES.map((e) => e.id).sort()));
