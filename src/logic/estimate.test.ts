import { expect, test } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { PROGRAMS } from '../data/programs';
import { estimateMinutes } from './estimate';
import { lightMode } from './suggest';

const all = PROGRAMS.flatMap((p) => p.workouts.map((w) => ({ p, w })));
const estimate = ({ p, w }: (typeof all)[number], phase: 'rolig' | 'styrke') => estimateMinutes(w.items.map((i, n) => {
  const ex = EXERCISES.find((e) => e.id === i.exerciseId)!;
  return { targets: i, perSide: ex.perSide, lightSets: { full: 2, ett: 1, ingen: 0 }[lightMode(n, ex.equipment, p.id === 'hjemme')] };
}), w.routines, phase);

test('styrkedelen på senteret er 50–65 minutter, hele økten 70–85', () => {
  for (const x of all.filter((a) => a.p.id === 'senter')) {
    const { strength, total } = estimate(x, 'styrke');
    expect(strength).toBeGreaterThanOrEqual(50);
    expect(strength).toBeLessThanOrEqual(65);
    expect(total).toBeLessThanOrEqual(85);
    expect(estimate(x, 'rolig').total).toBeLessThan(total);
  }
});

test('hjemmeøkter har 60–90 sekunder hvile', () => {
  for (const x of all.filter((a) => a.p.id === 'hjemme')) for (const i of x.w.items) {
    expect(i.restSec).toBeGreaterThanOrEqual(60);
    expect(i.restSec).toBeLessThanOrEqual(90);
  }
});

test('alle øvelser og alternativer finnes', () => {
  const ids = new Set(EXERCISES.map((e) => e.id));
  expect(ids.size).toBe(EXERCISES.length);
  for (const { w } of all) for (const i of w.items) expect(ids).toContain(i.exerciseId);
  for (const e of EXERCISES) for (const a of e.alternatives) expect(ids).toContain(a);
});
