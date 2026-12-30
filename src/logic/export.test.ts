import { expect, test } from 'vitest';
import type { Exercise, Session, SessionExercise, SetRow } from '../types';
import { recordName } from './names';
import { collect, type ExportData, type Private, spanOf, toCsv, totalsOf } from './export';

const at = (d: number, m = 2) => new Date(2030, m, d, 17, 5).getTime(), c = { createdAt: 0, updatedAt: 0 };
const exercise = (id: string, name: string, more: Partial<Exercise>) => ({ id, name, ...c, primary: 'bryst', secondary: [], equipment: 'maskin', type: 'vekt', cue: '', alternatives: [], ...more }) as unknown as Exercise;
const session = (id: string, startedAt: number, more: Partial<Session> = {}) => ({ id, ...c, locationId: 'x', workoutId: 'a', name: 'Økt A', startedAt, endedAt: startedAt + 3_600_000, status: 'fullført', phase: 'styrke', bonus: false, short: false, light: false, blockId: null, rating: 4, note: '', currentIndex: 0, restEndsAt: null, ...more }) as Session;
const ex = (id: string, sessionId: string, exerciseId: string, more = {}) => ({ id, ...c, sessionId, exerciseId, order: 0, note: '', pain: null, targets: {}, plannedSets: 3, ...more }) as unknown as SessionExercise;
const set = (sessionId: string, exId: string, exerciseId: string, order: number, more: Partial<SetRow>) => ({ id: `${exId}${order}`, ...c, sessionId, sessionExerciseId: exId, exerciseId, locationId: 'x', order, type: 'arbeid', kg: null, reps: null, meters: null, seconds: null, rir: null, completedAt: 0, ...more }) as SetRow;
const data: ExportData = {
  places: [{ id: 'x', name: 'Ås; sal 2' }],
  exercises: [exercise('press', 'Brystpress', {}), exercise('pull', 'Assistert pull-up', { type: 'assistert', equipment: 'assistert' })],
  sessions: [
    session('1', at(1)), session('2', at(8), { note: '=1+1 "bra"\nlinje to', light: true, form: { energy: 'lav', body: 'stive', joints: ['kne'], swollen: true } as unknown as Session['form'] }),
    session('3', at(9), { kind: 'kondisjon', name: 'Kondisjon', rating: null, cardio: { type: 'rolig', activity: 'gange', steps: [], clock: {}, minutes: 20, rounds: null, km: 1.8, resistance: null, pulse: 110, effort: 3, worse: ['kne'] } as unknown as Session['cardio'] }),
    session('4', at(10), { status: 'aktiv' }),
  ],
  exs: [ex('1a', '1', 'press'), ex('2a', '2', 'press', { pain: { joint: 'skulder' }, note: 'hemmelig' }), ex('2b', '2', 'pull', { order: 1 })],
  sets: [set('1', '1a', 'press', 0, { kg: 20, reps: 10, rir: 1 }), set('2', '2a', 'press', 0, { kg: 22.5, reps: 10, feel: 'passe' as SetRow['feel'] }), set('2', '2b', 'pull', 0, { kg: 40, reps: 8 })],
};
const ALL = { from: 0, to: at(28) }, none = new Set<Private>();
/** Leser filen slik Excel gjør. */
const parse = (csv: string) => {
  const [head, ...rows] = csv.slice(1).trimEnd().split('\r\n').map((l) => [...l.matchAll(/(?:^|;)(?:"((?:[^"]|"")*)"|([^;]*))/g)].map((m) => (m[1] === undefined ? m[2]! : m[1].replaceAll('""', '"'))));
  return { head: head!, rows: rows.map((r) => { expect(r).toHaveLength(head!.length); return Object.fromEntries(head!.map((h, i) => [h, r[i]!])); }) };
};

test('CSV-filen passer til norsk Excel', () => {
  const csv = toCsv(collect(data, ALL), none), { head, rows } = parse(csv);
  expect(csv.startsWith('\uFEFFType;Dato;')).toBe(true);
  expect(new Set(head).size).toBe(head.length);
  expect(rows.map((r) => r['Type'])).toEqual(['Økt', 'Sett', 'Økt', 'Sett', 'Sett', 'Rekord', 'Rekord', 'Kondisjon']);
  expect(rows[3]).toMatchObject({ Dato: '08.03.2030', Klokkeslett: '17:05', Sted: 'Ås; sal 2', Øvelse: 'Brystpress', Vekt: '22,5', Vektenhet: 'kg', Reps: '10', Kjentes: 'Passe', 'Løftet vekt (kg)': '225' });
  expect(rows[4]).toMatchObject({ Vektenhet: 'kg hjelp', 'Løftet vekt (kg)': '' });
  expect(rows[5]).toMatchObject({ Rekord: 'Tyngste vekt', Rekordverdi: '22,5', 'Forrige verdi': '20' });
  expect(rows[7]).toMatchObject({ 'Varighet (min)': '20', 'Distanse (km)': '1,8', Puls: '110' });
});

test('dagsform, vondt og notater er bare med når de er valgt', () => {
  const plain = toCsv(collect(data, ALL), none);
  for (const word of ['hemmelig', 'linje to', 'lav', 'stive', 'kne', 'skulder', 'vondt', 'Lett økt', 'Hovent']) expect(plain).not.toContain(word);
  const notes = parse(toCsv(collect(data, ALL), new Set<Private>(['notater'])));
  expect(notes.rows[2]!['Notat']).toBe(`'=1+1 "bra" linje to`);
  expect(notes.head).not.toContain('Energi');
  const pain = parse(toCsv(collect(data, ALL), new Set<Private>(['vondt'])));
  expect(pain.rows[2]).toMatchObject({ 'Vonde ledd': 'kne' });
  expect(pain.rows[3]).toMatchObject({ 'Gjorde vondt': 'skulder' });
  expect(pain.rows[7]).toMatchObject({ 'Gjorde vondt': 'verre etterpå: kne' });
  expect(pain.head).not.toContain('Energi');
});

test('rekorder sammenlignes også med økter før valgt tid', () => {
  const late = collect(data, { from: at(5), to: at(28) });
  expect(late.entries.map((e) => e.session.id)).toEqual(['2', '3']);
  expect(late.records.map((r) => r.record.previous)).toContain(20);
  expect(late.top.map((x) => [x.exercise.id, x.best.kind, x.best.value, x.first])).toEqual([['pull', 'hjelp', 40, true], ['press', 'vekt', 22.5, false]]);
  expect(collect(data, { from: 0, to: at(5) }).top[0]!.best.value).toBe(20);
  expect(collect(data, { from: 0, to: at(5) }).records).toEqual([]);
  expect(totalsOf(late)).toMatchObject({ strength: 1, work: 2, kg: 225, cardio: 1, cardioMinutes: 20, minutes: 60 });
});

test('valgt tid', () => {
  const now = at(28);
  expect(spanOf('4 uker', now)).toEqual({ from: new Date(2030, 2, 1).getTime(), to: now });
  expect(spanOf('i år', now)!.from).toBe(new Date(2030, 0, 1).getTime());
  expect(spanOf('egen', now, { from: '2030-03-08', to: '2030-03-08' })).toEqual({ from: new Date(2030, 2, 8).getTime(), to: new Date(2030, 2, 8, 23, 59, 59, 999).getTime() });
  expect(spanOf('egen', now, { from: '2030-03-09', to: '2030-03-08' })).toBeNull();
  expect(spanOf('egen', now, { from: '', to: '2030-03-08' })).toBeNull();
});

test('beregnet styrke sier hva vekten gjelder', () => {
  expect(recordName({ type: 'vekt', equipment: 'to manualer' }, { kind: 'styrke', kg: null }).unit).toBe('kg per manual');
  expect(recordName({ type: 'vekt', equipment: 'maskin' }, { kind: 'styrke', kg: null }).unit).toBe('kg');
});
