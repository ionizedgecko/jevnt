import { expect, test } from 'vitest';
import { DEFAULT_MOVES, DEFAULT_ROUNDS, type Move, MOVES } from '../data/moves';
import { PROGRAMS } from '../data/programs';
import { SWITCH_CHOICES, adjust, advance, changesIn, editMoves, editSwaps, entering, fitStretch, goBack, pause, planFor, resume, secondsOf, speedIn, stepsOf, stepSpeed, switchText, tick, waiting } from './routine';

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

test('klokken: 10 sekunder til å gjøre seg klar, steget, signal og sidebytte', () => {
  const a = entering(steps[0]!, 0);
  expect(tick(steps, a, 9999)).toBeNull();
  const b = tick(steps, a, 10_100)!;
  expect(b).toEqual({ run: { key: steps[0]!.key, stage: 'aktiv', endsAt: 40_000, left: null } });
  const c = tick(steps, b.run!, 40_100)!;
  expect(c.done).toBe(steps[0]);
  expect(c.signal).toBe('bytte');
  expect(c.run).toEqual({ key: steps[1]!.key, stage: 'klar', endsAt: 50_000, left: null });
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
  expect(adjust(p, 15, 0).left).toBe(35_000);
  expect(resume(p, 50_000).endsAt).toBe(70_000);
  expect(adjust(run, 15, 10_000).endsAt).toBe(45_000);
});

test('steg med reps har ingen klokke og starter med en gang', () => {
  const cat = steps[6]!;
  const run = entering(cat, 1000);
  expect(run).toEqual({ key: cat.key, stage: 'aktiv', endsAt: null, left: null });
  expect(pause(run, 0)).toBe(run);
  expect(resume(run, 0)).toBe(run);
  expect(adjust(run, 15, 0)).toBe(run);
  expect(tick(steps, run, 1e9)).toBeNull();
  expect(advance(steps, run, 2000)).toEqual({ key: steps[7]!.key, stage: 'klar', endsAt: 12_000, left: null });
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
    expect(Math.abs(minutes(list(w, 'toying'), DEFAULT_ROUNDS.senter!) - 10)).toBeLessThanOrEqual(3);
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

test('byttetiden kan velges, og er med i samlet tid', () => {
  expect(entering(steps[0]!, 0, 10).endsAt).toBe(10_000);
  expect(tick(steps, { key: steps[0]!.key, stage: 'aktiv', endsAt: 1000, left: null }, 1000, 5)!.run!.endsAt).toBe(6000);
  expect(advance(steps, waiting(steps[0]!), 0, 5)!.endsAt).toBe(5000);
  expect(goBack(steps, waiting(steps[1]!), 0, 10).endsAt).toBe(10_000);
  expect(secondsOf(steps, 10) - secondsOf(steps, 5)).toBe(5 * (steps.length - 1));
  expect(secondsOf(steps)).toBe(secondsOf(steps, 10));
  expect(SWITCH_CHOICES).toEqual([5, 7, 10, 15]);
});

test('15 sekunder kortere går aldri under 5 sekunder, og gjør aldri tiden lengre', () => {
  const run = (left: number) => ({ key: 'x', stage: 'aktiv' as const, endsAt: 100_000 + left, left: null });
  const left = (n: number) => adjust(run(n), -15, 100_000).endsAt! - 100_000;
  expect([left(30_000), left(20_000), left(12_000), left(3000)]).toEqual([15_000, 5000, 5000, 3000]);
  expect(adjust({ key: 'x', stage: 'aktiv', endsAt: null, left: 18_000 }, -15, 0).left).toBe(5000);
});

test('byttetiden sier hva jeg skal gjøre', () => {
  expect(steps.map((_, i) => switchText(steps, i))).toEqual([
    'Gjør deg klar, venstre side først', 'Bytt til høyre side', 'Bytt til venstre side', 'Bytt til høyre side',
    'Gjør deg klar', 'Slapp av, så en runde til', 'Gjør deg klar', 'Gjør deg klar',
  ]);
});

test('viser hva som er byttet og fjernet', () => {
  const std = ['a', 'b', 'c', 'd'];
  expect(changesIn(std, std)).toEqual({ swapped: [], removed: [] });
  expect(changesIn(std, ['x', 'c', 'd'], { x: 'b' })).toEqual({ swapped: [{ to: 'x', from: 'b' }], removed: ['a'] });
  // Endringer gjort før byttene ble lagret.
  expect(changesIn(std, ['a', 'x', 'c', 'd'])).toEqual({ swapped: [{ to: 'x', from: 'b' }], removed: [] });
  expect(changesIn(std, ['x', 'c', 'd'])).toEqual({ swapped: [{ to: 'x', from: null }], removed: ['a', 'b'] });
  expect(changesIn(std, ['a', 'c'])).toEqual({ swapped: [], removed: ['b', 'd'] });
});

test('flere bytter på rad husker den opprinnelige øvelsen', () => {
  const one = editSwaps({}, 'b', 'x');
  expect(one).toEqual({ x: 'b' });
  expect(editSwaps(one, 'x', 'y')).toEqual({ y: 'b' });
  expect(editSwaps(one, 'x', 'b')).toEqual({});
  expect(editSwaps(one, 'x', null)).toEqual({});
});

test('farten leses fra egen tekst og endres i steg på 0,1', () => {
  expect(speedIn('Gå i 4,5–4,8 km/t')).toBe(4.5);
  expect(speedIn('Gå rolig')).toBe(5);
  expect(speedIn(undefined)).toBe(5);
  expect(stepSpeed(5.1, 1)).toBe(5.2);
  expect(stepSpeed(5.3, -1)).toBe(5.2);
  expect(stepSpeed(0.5, -1)).toBe(0.5);
});
