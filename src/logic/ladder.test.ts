import { expect, test } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { LADDERS, PULL_AFTER } from '../data/ladders';
import { PROGRAMS } from '../data/programs';
import { equipmentAt } from './place';
import { ladderPlan } from './ladder';

const known = new Map(EXERCISES.map((e) => [e.id, e]));
const rows = (place: string) => PROGRAMS.find((p) => p.id === place)!.workouts.flatMap((w) => w.items.map((t, order) => ({ ...t, id: `${w.id}-${order}`, workoutId: w.id, order })));
const steps = (l: 'push' | 'pull', place: string) => LADDERS[l].steps.filter((s) => equipmentAt(place).includes(known.get(s.id)!.equipment) && !(s.bar && place === 'senter'));

test('pull-up-trinn legges til etter roingen i økt B hjemme', () => {
  const plan = ladderPlan(rows('hjemme'), steps('pull', 'hjemme'), 'heng', { after: PULL_AFTER });
  expect(plan).toMatchObject({ swaps: [], add: { workoutId: 'hjemme-b', to: 'heng', order: 4, targets: { sets: 2, min: 10, max: 20 } } });
});
test('et trinn i programmet byttes, og samme øvelse kommer aldri to ganger i en økt', () => {
  const home = ladderPlan(rows('hjemme'), steps('push', 'hjemme'), 'pushup-lav-benk', { after: {}, instead: 'brystpress' });
  expect(home.swaps.map((s) => [s.row.workoutId, s.row.exerciseId, s.to])).toEqual([['hjemme-a', 'pushup-knestaende', 'pushup-lav-benk'], ['hjemme-b', 'pushup-knestaende', 'pushup-lav-benk']]);
  const gym = ladderPlan(rows('senter'), steps('pull', 'senter'), 'assistert-pullup', { after: PULL_AFTER });
  expect(gym.swaps.map((s) => [s.row.exerciseId, s.to, s.targets.sets])).toEqual([['nedtrekk', 'assistert-pullup', 3]]);
  const push = ladderPlan(rows('senter'), steps('push', 'senter'), 'pushup-knestaende', { after: {}, instead: 'brystpress' });
  expect(push.swaps.map((s) => [s.row.workoutId, s.row.exerciseId])).toEqual([['senter-a', 'brystpress']]);
});
test('uten utstyr: økt B følger ett trinn under i rolig tempo, med sine egne mål', () => {
  const all = steps('push', 'uten');
  const up = ladderPlan(rows('uten'), all, 'pushup', { after: {} });
  expect(up.swaps.map((s) => [s.row.workoutId, s.to, s.targets.sets, s.targets.min, s.targets.max, !!s.targets.slow])).toEqual([['uten-a', 'pushup', 3, 5, 12, false], ['uten-b', 'pushup-lav-benk', 3, 8, 12, true]]);
  expect(ladderPlan(rows('uten'), all, 'pushup-knestaende', { after: {} }).swaps).toEqual([]);
  // Laveste trinn har ingenting under seg.
  expect(ladderPlan(rows('uten'), all, 'pushup-vegg', { after: {} }).swaps.map((s) => s.to)).toEqual(['pushup-vegg', 'pushup-vegg']);
});
