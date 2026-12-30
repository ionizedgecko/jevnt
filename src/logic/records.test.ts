import { describe, expect, it } from 'vitest';
import type { ExerciseType, SetRow } from '../types';
import { bestsOf, recordsIn } from './records';

type V = [kg: number | null, amount: number, type?: SetRow['type']];
const key = { vekt: 'reps', assistert: 'reps', kroppsvekt: 'reps', tid: 'seconds', distanse: 'meters' } as const;
const points = (type: ExerciseType, ...sessions: V[][]) => sessions.map((sets, i) => ({
  sessionId: `${i + 1}`, at: i + 1,
  sets: sets.map(([kg, n, t]) => ({ kg, reps: null, meters: null, seconds: null, type: t ?? 'arbeid', [key[type]]: n }) as unknown as SetRow),
}));
const last = (type: ExerciseType, ...s: V[][]) => {
  const r = recordsIn({ type }, points(type, ...s), `${s.length}`);
  return { first: r.first, records: r.records.map((x) => [x.kind, x.value, x.previous, x.kg]) };
};

describe('rekorder i en økt', () => {
  it('første gang er et utgangspunkt, ikke en rekord', () => {
    expect(last('vekt', [[60, 10]])).toEqual({ first: true, records: [] });
  });
  it('tyngste vekt og høyere beregnet styrke', () => {
    expect(last('vekt', [[60, 10]], [[70, 10]]).records).toEqual([['vekt', 70, 60, null], ['styrke', 93, 80, null]]);
  });
  it('flest reps på en vekt jeg har brukt før', () => {
    expect(last('vekt', [[60, 8], [50, 10]], [[60, 9], [50, 12]]).records).toEqual([['styrke', 78, 76, null], ['reps', 9, 8, 60]]);
  });
  it('en ny, lettere vekt og like tall gir ingen rekord', () => {
    expect(last('vekt', [[60, 10]], [[40, 12]]).records).toEqual([]);
    expect(last('vekt', [[60, 10]], [[60, 10]]).records).toEqual([]);
  });
  it('over 12 reps gir ingen beregnet styrke', () => {
    expect(last('vekt', [[60, 12]], [[60, 15]]).records).toEqual([['reps', 15, 12, 60]]);
  });
  it('oppvarming og dropsett teller ikke', () => {
    expect(last('vekt', [[60, 10]], [[80, 5, 'oppvarming'], [60, 14, 'dropp'], [60, 10]]).records).toEqual([]);
    expect(last('vekt', [[60, 10]], [[80, 5, 'oppvarming']])).toEqual({ first: false, records: [] });
    expect(last('vekt', [[60, 10, 'oppvarming']], [[60, 10]]).first).toBe(true);
  });
  it('assistert: minst hjelp er best, uten beregnet styrke', () => {
    expect(last('assistert', [[40, 8]], [[35, 6]]).records).toEqual([['hjelp', 35, 40, null]]);
    expect(last('assistert', [[40, 8]], [[45, 12]]).records).toEqual([]);
    expect(last('assistert', [[40, 8]], [[40, 10]]).records).toEqual([['reps', 10, 8, 40]]);
  });
  it('kroppsvekt, tid og avstand', () => {
    expect(last('kroppsvekt', [[null, 8]], [[null, 11]]).records).toEqual([['reps', 11, 8, null]]);
    expect(last('tid', [[null, 20]], [[null, 25]]).records).toEqual([['sekunder', 25, 20, null]]);
    expect(last('distanse', [[20, 20]], [[20, 30], [22, 20]]).records).toEqual([['vekt', 22, 20, null], ['meter', 30, 20, 20]]);
  });
  it('sammenligner bare med tidligere økter, og regnes på nytt når en økt fjernes eller rettes', () => {
    const all = points('vekt', [[60, 10]], [[70, 10]], [[65, 10]]);
    expect(recordsIn({ type: 'vekt' }, all, '3').records).toEqual([]);
    expect(recordsIn({ type: 'vekt' }, all, '2').records).toHaveLength(2);
    const without = all.filter((p) => p.sessionId !== '2');
    expect(recordsIn({ type: 'vekt' }, without, '3').records.map((r) => [r.kind, r.previous])).toEqual([['vekt', 60], ['styrke', 80]]);
    all[1]!.sets[0]!.kg = 50;
    expect(recordsIn({ type: 'vekt' }, all, '3').records[0]).toMatchObject({ kind: 'vekt', value: 65, previous: 60 });
  });
});

describe('beste til nå', () => {
  const show = (type: ExerciseType, ...s: V[][]) => bestsOf({ type }, points(type, ...s)).map((b) => [b.kind, b.value, b.kg, b.sessionId]);
  it('viser økten der tallet ble nådd første gang', () => {
    expect(show('vekt', [[60, 10]], [[70, 6]], [[70, 6]], [[60, 12]])).toEqual([['vekt', 70, null, '2'], ['styrke', 84, null, '2'], ['reps', 6, 70, '2']]);
  });
  it('assistert og uten vekt', () => {
    expect(show('assistert', [[40, 8]], [[30, 5]], [[30, 7]])).toEqual([['hjelp', 30, null, '2'], ['reps', 7, 30, '3']]);
    expect(show('kroppsvekt', [[null, 8]], [[null, 6]])).toEqual([['reps', 8, null, '1']]);
    expect(show('vekt')).toEqual([]);
  });
});
