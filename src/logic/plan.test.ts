import { expect, test } from 'vitest';
import { endChoice, isBonus, nextIndex, periodPosition, phaseFor, sessionsThisWeek, undoLeft, workDone } from './plan';
import { dateKey, weekStart } from './week';

const at = (d: string) => new Date(`${d}T18:00:00`).getTime();
const done = (d: string, extra = {}) => ({ startedAt: at(d), status: 'fullført' as const, bonus: false, short: false, ...extra });

test('uka starter på mandag', () => {
  expect(dateKey(weekStart(at('2027-01-10')))).toBe('2027-01-04'); // søndag
  expect(dateKey(weekStart(at('2027-01-11')))).toBe('2027-01-11'); // mandag
});

test('tredje styrkeøkt samme uke er bonus', () => {
  const s = [done('2027-01-04'), done('2027-01-06')];
  expect(isBonus(s.slice(0, 1), at('2027-01-06'), 2)).toBe(false);
  expect(isBonus(s, at('2027-01-08'), 2)).toBe(true);
  expect(isBonus(s, at('2027-01-11'), 2)).toBe(false);
  expect(sessionsThisWeek(s, at('2027-01-08'))).toBe(2);
});

test('rolig start er fire tellende økter, bonus og korte økter teller ikke', () => {
  const three = [done('2027-01-04'), done('2027-01-06'), done('2027-01-11')];
  expect(phaseFor([], 4)).toBe('rolig');
  expect(phaseFor([...three, done('2027-01-08', { bonus: true }), done('2027-01-12', { short: true })], 4)).toBe('rolig');
  expect(phaseFor([...three, done('2027-01-13')], 4)).toBe('styrke');
});

test('en aktiv økt teller ikke', () => {
  expect(phaseFor([0, 1, 2, 3].map(() => ({ ...done('2027-01-04'), status: 'aktiv' as const })), 4)).toBe('rolig');
});

test('økt 17 starter en ny periode uten at noe må velges', () => {
  const s = Array.from({ length: 16 }, () => done('2027-01-04'));
  expect(periodPosition(s, 16)).toBe(1);
  expect(periodPosition(s.slice(1), 16)).toBe(16);
  expect(phaseFor(s, 4)).toBe('styrke');
});

test('A og B veksler', () => {
  expect(nextIndex(0, 2)).toBe(1);
  expect(nextIndex(1, 2)).toBe(0);
});

test('bare tøying endrer ikke ukemål, bonus, rolig start eller periode', () => {
  const stretch = Array.from({ length: 9 }, () => done('2027-01-05', { kind: 'tøying' as const }));
  const s = [done('2027-01-04'), ...stretch];
  expect(sessionsThisWeek(s, at('2027-01-08'))).toBe(1);
  expect(isBonus(s, at('2027-01-08'), 2)).toBe(false);
  expect(phaseFor(s, 4)).toBe('rolig');
  expect(periodPosition(s, 16)).toBe(2);
});

test('en økt lagret uten å telle endrer ikke ukemål, bonus, rolig start eller periode', () => {
  const s = [done('2027-01-04'), done('2027-01-05', { uncounted: true })];
  expect(sessionsThisWeek(s, at('2027-01-08'))).toBe(1);
  expect(isBonus(s, at('2027-01-08'), 2)).toBe(false);
  expect(periodPosition(s, 16)).toBe(2);
  expect(phaseFor(Array.from({ length: 4 }, () => done('2027-01-04', { uncounted: true })), 4)).toBe('rolig');
});

test('arbeidssett telles uten oppvarming og dropsett', () => {
  const exs = [{ id: 'a', plannedSets: 3 }, { id: 'b', plannedSets: 2 }, { id: 'c', plannedSets: 0 }];
  const set = (sessionExerciseId: string, type: 'arbeid' | 'oppvarming' | 'dropp') => ({ sessionExerciseId, type });
  expect(workDone(exs, [])).toEqual({ done: 0, total: 5 });
  expect(workDone(exs, [set('a', 'oppvarming'), set('a', 'arbeid'), set('b', 'dropp')])).toEqual({ done: 1, total: 3 });
  expect(workDone(exs, [set('c', 'arbeid')])).toEqual({ done: 1, total: 6 });
});

test('økten teller når minst halvparten av arbeidssettene er gjort', () => {
  const s = { strength: true, anything: true, total: 12 };
  expect(endChoice({ ...s, done: 6 })).toBe('teller');
  expect(endChoice({ ...s, done: 5 })).toBe('velg');
  expect(endChoice({ ...s, done: 7, total: 13 })).toBe('teller');
  expect(endChoice({ ...s, done: 6, total: 13 })).toBe('velg');
  expect(endChoice({ ...s, done: 0 })).toBe('uten');
  expect(endChoice({ ...s, done: 0, anything: false })).toBe('ingenting');
  expect(endChoice({ strength: false, anything: true, done: 0, total: 0 })).toBe('tøying');
});

test('angre varer i ti sekunder', () => {
  expect(undoLeft(1000, 1000)).toBe(10_000);
  expect(undoLeft(1000, 10_999)).toBe(1);
  expect(undoLeft(1000, 11_000)).toBe(0);
  expect(undoLeft(1000, 500)).toBe(0);
});
