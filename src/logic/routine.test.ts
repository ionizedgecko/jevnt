import { expect, test } from 'vitest';
import { DEFAULT_MOVES, DEFAULT_ROUNDS, type Move, MOVES } from '../data/moves';
import { PROGRAMS } from '../data/programs';
import { advance, editMoves, entering, extend, fitStretch, goBack, pause, planFor, resume, secondsOf, stepsOf, tick, waiting } from './routine';

const move = (id: string) => MOVES.find((m) => m.id === id)!;
const list = (workout: string, part: 'oppvarming' | 'toying' | 'kondisjon') => (DEFAULT_MOVES[workout]![part] ?? []).map(move);
const steps = stepsOf(planFor([move('legg-vegg'), move('bryst-dorkarm'), move('cat-cow'), move('rolig-pust')], 2));

test('alle øvelser i listene finnes, og alle programmer har lister', () => {
  expect(new Set(MOVES.map((m) => m.id)).size).toBe(MOVES.length);
  for (const w of PROGRAMS.flatMap((p) => p.workouts)) for (const r of w.routines) {
    expect(list(w.id, r.part).length).toBeGreaterThan(0);
    expect(list(w.id, r.part)).not.toContain(undefined);
  }
  for (const m of MOVES) expect((m.sec === undefined) !== (m.reps === undefined)).toBe(true);
});

test('to runder per side gir venstre, høyre, venstre, høyre', () => {
  expect(steps.map((s) => s.key)).toEqual([
    'legg-vegg:1:venstre', 'legg-vegg:1:høyre', 'legg-vegg:2:venstre', 'legg-vegg:2:høyre',
    'bryst-dorkarm:1:begge', 'bryst-dorkarm:2:begge', 'cat-cow:1:begge', 'rolig-pust:1:begge',
  ]);
});

test('tiden kan settes, men gjelder ikke pust og reps', () => {
  expect(stepsOf(planFor([move('legg-vegg'), move('cat-cow'), move('rolig-pust')], 1, 45)).map((s) => s.sec)).toEqual([45, 45, null, 60]);
});

test('klokken: 5 sekunder til å gjøre seg klar, steget, signal og sidebytte', () => {
  const a = entering(steps[0]!, 0);
  expect(tick(steps, a, 4999)).toBeNull();
  const b = tick(steps, a, 5100)!;
  expect(b).toEqual({ run: { key: steps[0]!.key, stage: 'aktiv', endsAt: 35_000, left: null } });
  const c = tick(steps, b.run!, 35_100)!;
  expect(c.done).toBe(steps[0]);
  expect(c.signal).toBe('bytte');
  expect(c.run).toEqual({ key: steps[1]!.key, stage: 'klar', endsAt: 40_000, left: null });
  expect(tick(steps, { ...waiting(steps[3]!), endsAt: 100, left: null }, 100)!.signal).toBe('ferdig');
});

test('siste steg avslutter delen', () => {
  const last = steps.at(-1)!;
  expect(tick(steps, { key: last.key, stage: 'aktiv', endsAt: 100, left: null }, 100)).toEqual({ done: last, signal: 'ferdig', run: null });
  expect(advance(steps, waiting(last), 0)).toBeNull();
});

test('var appen lukket, er bare steget som gikk ferdig, og det neste venter', () => {
  const r = tick(steps, { key: steps[0]!.key, stage: 'aktiv', endsAt: 1000, left: null }, 600_000)!;
  expect(r.done).toBe(steps[0]);
  expect(r.signal).toBeUndefined();
  expect(r.run).toEqual(waiting(steps[1]!));
  expect(tick(steps, r.run!, 900_000)).toBeNull();
  expect(tick(steps, entering(steps[1]!, 0), 600_000)!.run).toEqual(waiting(steps[1]!));
});

test('pause, fortsett og 15 sekunder til', () => {
  const run = { key: steps[0]!.key, stage: 'aktiv' as const, endsAt: 30_000, left: null };
  const p = pause(run, 10_000);
  expect(p).toEqual({ ...run, endsAt: null, left: 20_000 });
  expect(extend(p, 15).left).toBe(35_000);
  expect(resume(p, 50_000).endsAt).toBe(70_000);
  expect(extend(run, 15).endsAt).toBe(45_000);
});

test('steg med reps har ingen klokke og starter med en gang', () => {
  const cat = steps[6]!;
  const run = entering(cat, 1000);
  expect(run).toEqual({ key: cat.key, stage: 'aktiv', endsAt: null, left: null });
  expect(pause(run, 0)).toBe(run);
  expect(resume(run, 0)).toBe(run);
  expect(extend(run, 15)).toBe(run);
  expect(tick(steps, run, 1e9)).toBeNull();
  expect(advance(steps, run, 2000)).toEqual({ key: steps[7]!.key, stage: 'klar', endsAt: 7000, left: null });
});

test('tilbake går ett steg, men ikke forbi det første', () => {
  expect(goBack(steps, waiting(steps[2]!), 0).key).toBe(steps[1]!.key);
  expect(goBack(steps, waiting(steps[0]!), 0).key).toBe(steps[0]!.key);
});

const minutes = (m: Move[], rounds: number) => secondsOf(stepsOf(planFor(m, rounds))) / 60;
test('tidene stemmer med programmet', () => {
  for (const w of ['senter-a', 'senter-b']) {
    expect(minutes(list(w, 'oppvarming'), 1)).toBeGreaterThan(7);
    expect(minutes(list(w, 'oppvarming'), 1)).toBeLessThan(10);
    expect(Math.abs(minutes(list(w, 'toying'), DEFAULT_ROUNDS.senter!) - 10)).toBeLessThan(2);
  }
  expect(minutes(list('hjemme-a', 'toying'), 1)).toBeGreaterThan(5);
  expect(minutes(list('hjemme-a', 'toying'), 1)).toBeLessThan(8);
  expect(minutes(list('hjemme-a', 'kondisjon'), 1)).toBe(15);
});

test('«Bare tøying» på 10 og 20 minutter, uten gjentakelser og med pusten til slutt', () => {
  const a = list('senter-a', 'toying'), b = list('senter-b', 'toying'), home = list('hjemme-a', 'toying');
  for (const [moves, target] of [[a, 10], [b, 10], [[...a, ...b], 20], [home, 10], [home, 20]] as const) {
    const plan = fitStretch([...moves], target);
    expect(Math.abs(secondsOf(stepsOf(plan)) / 60 - target)).toBeLessThanOrEqual(3);
    expect(new Set(plan.map((p) => p.move.id)).size).toBe(plan.length);
  }
  expect(fitStretch([...a, ...b], 20)).toHaveLength(9);
  expect(fitStretch([...a, ...b], 20).at(-1)!.move.id).toBe('rolig-pust');
});

test('bytte og fjerne en øvelse', () => {
  expect(editMoves(['a', 'b', 'c'], 'b', 'd')).toEqual(['a', 'd', 'c']);
  expect(editMoves(['a', 'b', 'c'], 'b', 'c')).toEqual(['a', 'c']);
  expect(editMoves(['a', 'b'], 'b', null)).toEqual(['a']);
  expect(editMoves(['a'], 'x', null)).toEqual(['a']);
});
