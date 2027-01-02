import { expect, test, it } from 'vitest';
import type { Cardio, CardioType } from '../types';
import { adjustStep, cardioAdvice, cardioState, cardioSteps, type CardioInput, type CardioPast, closeCardio, easyLevel, goodIntervals, hasCardio, pastCardio, pauseClock, plannedMinutes, roundsDone, skipStep, startClock, strengthOn, weekMinutes } from './cardio';
import { countsInPeriod, sessionsThisWeek, chainIndex, isStrength } from './plan';

const MIN = 60_000;
const at = (d: string) => new Date(`${d}T18:00:00`).getTime();
const make = (type: CardioType, minutes = 20, elapsed = 0): Cardio => ({ type, activity: 'sykkel', steps: cardioSteps(type, minutes), clock: { elapsed, since: null }, minutes: null, rounds: null, km: null, resistance: null, pulse: null, effort: null, worse: null });
const past = (o: Partial<CardioPast> = {}): CardioPast => ({ at: 0, type: 'rolig', activity: 'sykkel', minutes: 20, rounds: null, effort: 4, worse: [], ...o });
const input = (o: Partial<CardioInput> = {}): CardioInput => ({ past: [], phase: 'styrke', readiness: null, strengthToday: false, home: false, ...o });

test('intervallene har oppvarming, runder og avslutning', () => {
  const light = cardioSteps('intervaller', 0), hard = cardioSteps('4x4', 0);
  expect(light.filter((s) => s.kind === 'jobb').map((s) => s.sec)).toEqual(Array(6).fill(60));
  expect(light.filter((s) => s.kind === 'pause').map((s) => s.sec)).toEqual(Array(5).fill(120));
  expect([light[0], light.at(-1)]).toEqual([{ kind: 'varm', sec: 600 }, { kind: 'ned', sec: 300 }]);
  expect(plannedMinutes(light)).toBe(31);
  expect(plannedMinutes(hard)).toBe(40);
});

test('klokken vet hvor jeg er også etter at appen har vært lukket', () => {
  const c = { ...make('intervaller'), clock: startClock({ elapsed: 0, since: null }, 1000) };
  expect(cardioState(c, 1000)).toMatchObject({ index: 0, left: 600_000, round: 0, rounds: 6, running: true });
  expect(cardioState(c, 1000 + 10.5 * MIN)).toMatchObject({ step: { kind: 'jobb' }, next: { kind: 'pause' }, left: 30_000, round: 1 });
  expect(cardioState(c, 1000 + 12 * MIN)).toMatchObject({ step: { kind: 'pause' }, round: 1, left: MIN });
  expect(cardioState(c, 1000 + 500 * MIN)).toMatchObject({ done: true, elapsed: 31 * MIN, left: 0, running: false });
});

test('pause stopper klokken, og en klokke stilt bakover gir aldri negativ tid', () => {
  const c = make('rolig');
  const clock = pauseClock({ ...c, clock: { elapsed: MIN, since: 0 } }, 2 * MIN);
  expect(clock).toEqual({ elapsed: 3 * MIN, since: null });
  expect(cardioState({ ...c, clock }, 900 * MIN).elapsed).toBe(3 * MIN);
  expect(cardioState({ ...c, clock: { elapsed: MIN, since: 5000 } }, 0).elapsed).toBe(MIN);
});

test('steget kan gjøres lengre, kortere eller hoppes over', () => {
  const c = make('rolig', 20, 19.5 * MIN);
  expect(adjustStep(c, 0, 60)[0]!.sec).toBe(21 * 60);
  expect(cardioState({ ...c, steps: adjustStep(c, 0, -60) }, 0).left).toBe(5000);
  const near = make('rolig', 20, 20 * MIN - 3000);
  expect(cardioState({ ...near, steps: adjustStep(near, 0, -60) }, 0).left).toBe(3000);
  const i = make('intervaller', 0, 2 * MIN);
  expect(cardioState({ ...i, steps: skipStep(i, 0) }, 0)).toMatchObject({ step: { kind: 'jobb' }, left: MIN, elapsed: 2 * MIN });
});

test('fri økt teller oppover uten slutt', () => {
  expect(cardioState(make('fri', 0, 90 * MIN), 0)).toMatchObject({ left: null, done: false, elapsed: 90 * MIN });
});

test('tid og runder skrives ned når økten avsluttes', () => {
  expect(closeCardio(make('intervaller', 0, 31 * MIN), 0)).toMatchObject({ minutes: 31, rounds: 6 });
  expect(roundsDone(make('intervaller', 0, 13.5 * MIN), 0)).toBe(1);
  const skipped = make('intervaller', 0, 10 * MIN + 5000);
  expect(roundsDone({ ...skipped, steps: skipStep(skipped, 0), clock: { elapsed: 14 * MIN, since: null } }, 0)).toBe(1);
  expect(closeCardio(make('rolig', 20, 12.4 * MIN), 0)).toMatchObject({ minutes: 12, rounds: null });
  expect(hasCardio(make('fri', 0, 20_000), 0)).toBe(false);
});

test('to lette rolige økter på rad gir 5 minutter mer, opp til 45', () => {
  expect(easyLevel([])).toEqual({ minutes: 20, streak: 0 });
  expect(easyLevel([past()])).toEqual({ minutes: 20, streak: 1 });
  expect(easyLevel([past(), past()])).toEqual({ minutes: 25, streak: 0 });
  expect(easyLevel(Array.from({ length: 40 }, () => past({ minutes: 60 }))).minutes).toBe(45);
});

test('verre ledd, tung økt eller manglende svar beholder tiden', () => {
  expect(easyLevel([past(), past({ worse: ['kne'] })])).toEqual({ minutes: 20, streak: 0 });
  expect(easyLevel([past(), past({ effort: 5 }), past()])).toEqual({ minutes: 20, streak: 1 });
  expect(easyLevel([past(), past({ worse: null })]).minutes).toBe(20);
  expect(easyLevel([past(), past({ effort: null })]).minutes).toBe(20);
  // En kort økt på en dårlig dag bryter ikke rekken, men teller ikke.
  expect(easyLevel([past(), past({ minutes: 10 })])).toEqual({ minutes: 20, streak: 1 });
  expect(easyLevel([past(), past({ minutes: 10 }), past()]).minutes).toBe(25);
  // Andre økttyper påvirker ikke den rolige tiden.
  expect(easyLevel([past(), past({ type: 'kort', effort: 8 }), past()]).minutes).toBe(25);
});

test('intervaller åpnes etter rolig start, 4 × 4 etter fire gode intervalløkter', () => {
  expect(cardioAdvice(input({ phase: 'rolig' })).locked).toMatchObject({ intervaller: expect.stringContaining('rolig start'), '4x4': expect.any(String) });
  expect(Object.keys(cardioAdvice(input()).locked)).toEqual(['4x4']);
  const good = past({ type: 'intervaller', rounds: 6, effort: 7 });
  expect(goodIntervals([good, good, good, { ...good, effort: 8 }, { ...good, worse: ['kne'] }, { ...good, rounds: 3 }, { ...good, worse: null }])).toBe(3);
  expect(cardioAdvice(input({ past: [good, good, good] })).locked['4x4']).toContain('Du har 3');
  expect(cardioAdvice(input({ past: [good, good, good, good] })).locked).toEqual({});
});

test('ingen intervaller samme dag som styrke eller når dagsformen ikke er god', () => {
  const four = Array.from({ length: 4 }, () => past({ type: 'intervaller', rounds: 6, effort: 6 }));
  for (const o of [{ strengthToday: true }, { readiness: 'middels' as const }, { readiness: 'dårlig' as const }]) expect(Object.keys(cardioAdvice(input({ past: four, ...o })).locked)).toEqual(['intervaller', '4x4']);
  expect(cardioAdvice(input({ strengthToday: true })).suggested).toBe('kort');
  expect(cardioAdvice(input({ readiness: 'dårlig', strengthToday: true }))).toMatchObject({ suggested: 'rolig', minutes: { rolig: 10, kort: 10 } });
  expect(strengthOn([{ startedAt: at('2027-01-04'), status: 'fullført' }], at('2027-01-04'))).toBe(true);
  expect(strengthOn([{ startedAt: at('2027-01-04'), status: 'fullført', kind: 'kondisjon' }], at('2027-01-04'))).toBe(false);
  expect(strengthOn([{ startedAt: at('2027-01-04'), status: 'utkast' }], at('2027-01-04'))).toBe(false);
});

test('ble et ledd verre, foreslås en annen aktivitet neste gang', () => {
  const a = cardioAdvice(input({ past: [past({ worse: ['kne'] })] }));
  expect(a).toMatchObject({ activity: 'ellipsemaskin', avoid: { activity: 'sykkel', joints: ['kne'] }, minutes: { rolig: 20 } });
  expect(cardioAdvice(input({ home: true, past: [past({ worse: ['kne'] })] })).activity).toBe('gange');
  expect(cardioAdvice(input({ past: [past({ activity: 'romaskin' })] }))).toMatchObject({ activity: 'romaskin', avoid: null });
});

test('kondisjon teller aldri som styrkeøkt', () => {
  const s = { id: 'k', workoutId: null, startedAt: at('2027-01-04'), status: 'fullført' as const, bonus: false, short: false, kind: 'kondisjon' as const };
  expect([isStrength(s), countsInPeriod(s), sessionsThisWeek([s], at('2027-01-05'))]).toEqual([false, false, 0]);
  expect(chainIndex([s], [{ id: 'a', order: 0 }, { id: 'b', order: 1 }])).toBe(0);
});

test('minutter per uke, også over nyttår', () => {
  const w = weekMinutes([{ at: at('2026-12-30'), minutes: 20 }, { at: at('2027-01-03'), minutes: 15 }, { at: at('2027-01-04'), minutes: 30 }, { at: at('2026-01-01'), minutes: 99 }], at('2027-01-06'), 3);
  expect(w.map((x) => x.minutes)).toEqual([0, 35, 30]);
});

test('historikken tar med kondisjon etter styrken, men ikke utkast', () => {
  const c = closeCardio(make('kort', 10, 10 * MIN), 0);
  expect(pastCardio([{ startedAt: 2, status: 'fullført', cardio: c }, { startedAt: 1, status: 'fullført' }, { startedAt: 0, status: 'utkast', cardio: c }])).toHaveLength(1);
});

it('en kort tur i trappen er en økt, men et feiltrykk er ikke det', () => {
  const c = { steps: [], clock: { elapsed: 12_000, since: null } };
  expect(hasCardio(c, 0)).toBe(false); expect(hasCardio({ ...c, stairs: { step: '1', ok: null } }, 0)).toBe(true);
  expect(hasCardio({ ...c, clock: { elapsed: 0, since: null }, stairs: { step: '1', ok: null } }, 0)).toBe(false);
});
