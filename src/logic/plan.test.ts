import { expect, test } from 'vitest';
import { bonusChanges, chainIndex, easyBars, easyLeft, easyLeftOf, endChoice, isBonus, nextIndex, periodPosition, phaseFor, phaseOf, restartState, sessionsThisWeek, undoLeft, workDone } from './plan';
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

test('bonus regnes ut på nytt bare i ukene som er berørt', () => {
  const s = (id: string, d: string, extra = {}) => ({ id, ...done(d, extra) });
  const all = [s('a', '2027-01-04'), s('b', '2027-01-06'), s('c', '2027-01-08', { bonus: true }), s('d', '2027-01-11', { bonus: true })];
  expect(bonusChanges(all, [at('2027-01-05')], 2)).toEqual([]);
  expect(bonusChanges(all.slice(1), [at('2027-01-05')], 2)).toEqual([{ id: 'c', bonus: false }]);
  expect(bonusChanges([...all, s('x', '2027-01-05')], [at('2027-01-05')], 2)).toEqual([{ id: 'b', bonus: true }]);
  // Økter som pågår, er utkast, er tøying eller ikke teller, røres aldri.
  const other = [{ status: 'aktiv' as const }, { status: 'utkast' as const }, { kind: 'tøying' as const }, { uncounted: true }].map((e, i) => ({ ...s(`o${i}`, '2027-01-09'), ...e }));
  expect(bonusChanges([...all, ...other], [at('2027-01-05')], 2)).toEqual([]);
});

test('neste plass i A/B-rekken følger den siste økten som teller', () => {
  const w = [{ id: 'A', order: 0 }, { id: 'B', order: 1 }];
  const s = (id: string, d: string, workoutId: string | null, extra = {}) => ({ id, workoutId, ...done(d, extra) });
  const all = [s('1', '2027-01-04', 'A'), s('2', '2027-01-06', 'B'), s('3', '2027-01-11', 'A')];
  expect(chainIndex(all, w)).toBe(1);
  expect(chainIndex(all.slice(0, 2), w)).toBe(0);
  expect(chainIndex([...all, s('4', '2027-01-13', 'B', { uncounted: true }), s('5', '2027-01-14', null)], w)).toBe(1);
  expect(chainIndex([], w)).toBe(0);
});

const start = { easySessions: 4 };
const five = ['2027-03-29', '2027-03-31', '2027-04-05', '2027-04-07', '2027-04-12'].map((d) => done(d));

test('rolig start på nytt gir fire rolige økter, og perioden fortsetter', () => {
  const restart = at('2027-05-24');
  expect(phaseFor(five, 4, restart)).toBe('rolig');
  const three = [...five, done('2027-05-25'), done('2027-05-27'), done('2027-06-01')];
  expect(easyLeft(three, 4, restart)).toBe(1);
  expect(easyLeft([...three, done('2027-06-02', { bonus: true })], 4, restart)).toBe(1);
  expect(phaseFor([...three, done('2027-06-03')], 4, restart)).toBe('styrke');
  expect(periodPosition(three, 16)).toBe(9);
});

test('rolig start foreslås etter 28 dager, og bare til jeg har svart', () => {
  expect(restartState(five, start, at('2027-05-09')).suggest).toBeNull();
  expect(restartState(five, start, at('2027-05-10')).suggest).toBe(28);
  expect(restartState([...five, done('2027-05-05', { kind: 'kondisjon' as const })], start, at('2027-05-10')).suggest).toBe(28);
  expect(restartState(five, { ...start, easyDeclined: at('2027-04-12') }, at('2027-05-15')).suggest).toBeNull();
  expect(restartState(five, { ...start, easyRestart: { at: at('2027-05-10'), before: null } }, at('2027-05-11'))).toMatchObject({ suggest: null, can: false, again: true, undo: true, left: 4 });
  expect(restartState([], start, at('2027-05-10'))).toMatchObject({ suggest: null, can: false, again: false, undo: false });
});

test('valget kan ikke angres etter at en styrkeøkt er startet', () => {
  const s = { ...start, easyRestart: { at: at('2027-05-10'), before: null } };
  expect(restartState([...five, done('2027-05-11', { kind: 'tøying' as const })], s, at('2027-05-12')).undo).toBe(true);
  expect(restartState([...five, { ...done('2027-05-11'), status: 'aktiv' as const }], s, at('2027-05-12')).undo).toBe(false);
});

test('avslutte rolig start gjelder fra nå, også når den var valgt på nytt, og kan angres til neste økt', () => {
  const two = five.slice(0, 2), end = { easyEnd: { at: at('2027-04-01'), before: null } }, now = at('2027-04-02');
  expect(easyLeftOf(two, start)).toBe(2); expect(easyLeftOf(two, { ...start, ...end })).toBe(0);
  expect(restartState(two, { ...start, ...end }, now)).toMatchObject({ left: 0, ended: true, can: true, again: false });
  expect(restartState(five.slice(0, 3), { ...start, ...end }, at('2027-04-06')).ended).toBe(false);
  expect(periodPosition(two, 16)).toBe(3);
  expect(easyBars(five, start)).toBe(4); expect(easyBars(five, { ...start, ...end })).toBe(2);
  const again = { ...start, easyRestart: { at: at('2027-05-10'), before: null } };
  expect(easyLeftOf(five, again)).toBe(4); expect(easyLeftOf(five, { ...again, easyEnd: { at: at('2027-05-11'), before: null } })).toBe(0);
  // Rolig start på nytt etter at den første ble avsluttet.
  expect(easyLeftOf(five, { ...again, ...end })).toBe(4); expect(restartState(five, { ...again, ...end }, at('2027-05-11'))).toMatchObject({ again: true, ended: false, undo: true });
});

test('en økt som registreres i etterkant, får fasen som gjaldt da', () => {
  const s = { ...start, easyEnd: { at: at('2027-04-08'), before: null }, easyRestart: { at: at('2027-05-10'), before: null } };
  expect(phaseOf(five.slice(0, 2), s, at('2027-04-02'))).toBe('rolig'); expect(phaseOf(five.slice(0, 2), s, at('2027-04-20'))).toBe('styrke'); expect(phaseOf(five.slice(0, 2), s, at('2027-05-11'))).toBe('rolig');
});
