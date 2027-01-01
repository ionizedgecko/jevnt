import { expect, test } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { LOADS } from '../data/joints';
import { DEFAULT_MOVES, MOVES } from '../data/moves';
import { LADDERS } from '../data/ladders';
import { BAND, PROGRAMS, SHORT } from '../data/programs';
import { VARIANTS } from '../data/variants';
import type { Joint } from '../types';
import { alternativesFor } from './form';
import { gentler } from './joints';
import { bareAt, byPlace, equipmentAt, hasGear } from './place';

const bare = { id: 'uten' }, band = { id: 'uten', band: true };
const items = PROGRAMS.find((p) => p.id === 'uten')!.workouts.flatMap((w) => w.items);

test('programmet uten utstyr bruker bare gulv, vegg og stol', () => {
  expect(bareAt('uten')).toBe(true);
  for (const i of items) {
    const e = EXERCISES.find((x) => x.id === i.exerciseId)!;
    expect(equipmentAt('uten'), e.id).toContain(e.equipment);
    expect(hasGear(e.id, bare), e.id).toBe(true);
  }
  for (const id of ['uten-a', 'uten-b']) for (const m of [...Object.values(DEFAULT_MOVES[id]!).flat(), SHORT[id]!.warm, ...SHORT[id]!.stretch]) expect(MOVES.find((x) => x.id === m)?.gear, m).toBeUndefined();
});
test('hvilen er minst 45 sekunder, og 60–90 for push-ups, knebøy og utfall', () => {
  for (const i of [...items, BAND]) {
    const big = /^pushup|^kneboy|^utfall/.test(i.exerciseId);
    expect(i.restSec, i.exerciseId).toBeGreaterThanOrEqual(big ? 60 : 45);
    expect(i.restSec, i.exerciseId).toBeLessThanOrEqual(90);
  }
  for (const s of LADDERS.push.steps) expect(s.targets.restSec, s.id).toBeGreaterThanOrEqual(60);
});
test('pull-up-stang og strikk kreves bare der de finnes', () => {
  expect([hasGear('heng', bare), hasGear('heng', { id: 'hjemme' })]).toEqual([false, true]);
  expect([bare, band, { id: 'senter' }, { id: 'hjemme' }, { id: 'hjemme', has: { strikk: true } }].map((p) => equipmentAt(p).includes('strikk'))).toEqual([false, true, false, false, true]);
  expect([{ id: 'hjemme' }, { id: 'hjemme', has: { benk: true } }, { id: 'hjemme', has: { justerbar: true } }].map((p) => hasGear('skra-manualpress', p))).toEqual([false, false, true]);
});
test('stedene står i fast rekkefølge, også nye', () => {
  expect([{ id: 'uten' }, { id: 'hytta' }, { id: 'hjemme' }, { id: 'senter' }].sort(byPlace).map((x) => x.id)).toEqual(['senter', 'hjemme', 'uten', 'hytta']);
});
test('det finnes et alternativ for vonde knær, føtter, håndledd og skuldre', () => {
  const inSession = (id: string) => PROGRAMS.find((p) => p.id === 'uten')!.workouts.find((w) => w.items.some((i) => i.exerciseId === id))!.items.map((i) => i.exerciseId);
  for (const joint of ['kne', 'fot', 'håndledd', 'skulder'] as Joint[]) for (const { exerciseId } of items) {
    if (!LOADS[exerciseId]!.includes(joint)) continue;
    const e = EXERCISES.find((x) => x.id === exerciseId)!;
    expect(alternativesFor(gentler(e, [joint]), EXERCISES.filter((x) => hasGear(x.id, bare)), { available: equipmentAt('uten'), inSession: inSession(exerciseId), hurting: [] }).length, `${exerciseId}, ${joint}`).toBeGreaterThan(0);
  }
});
test('tyngre varianter i programmet uten utstyr er forklart, og kan velges når de er egne øvelser', () => {
  for (const { exerciseId } of items) {
    const v = VARIANTS[exerciseId];
    expect(v?.text, exerciseId).toBeTruthy();
    if (v?.id) expect(EXERCISES.find((e) => e.id === exerciseId)!.alternatives).toContain(v.id);
  }
});
