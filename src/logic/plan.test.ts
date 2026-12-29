import { expect, test } from 'vitest';
import { isBonus, nextIndex, periodPosition, phaseFor, sessionsThisWeek } from './plan';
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
