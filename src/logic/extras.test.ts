import { describe, expect, it, test } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { EXTRAS, INSTEAD, LONG, STEADY } from '../data/extras';
import { PROGRAMS } from '../data/programs';
import { extrasAt, pickExtras } from './extras';
import { countsInPeriod, endChoice, workDone } from './plan';
import { type Past, propose } from './progression';

const pool = EXTRAS.map((e) => e.exerciseId), at = (id: string) => extrasAt(pool, EXERCISES, { id }, INSTEAD);
describe('ekstra øvelser i lang økt', () => {
  it('finnes alle, og standarden er to per økt på senteret', () => {
    for (const id of pool) expect(EXERCISES.some((e) => e.id === id), id).toBe(true);
    expect(new Set(pool).size).toBe(pool.length);
    expect(LONG).toMatchObject({ 'senter-a': ['larcurl', 'sidehev'], 'senter-b': ['tahev', 'roing-bryststotte'] });
    // Alle stedene har to som passer, og ingen av dem er med i økten fra før.
    for (const p of PROGRAMS) for (const w of p.workouts) {
      expect(LONG[w.id], w.id).toHaveLength(2);
      for (const id of LONG[w.id]!) { expect(at(p.locationId), w.id).toContain(id); expect(w.items.map((i) => i.exerciseId), w.id).not.toContain(id); }
    }
  });
  it('viser bare det stedet har', () => {
    expect(at('senter')).toEqual(expect.arrayContaining(['beinspark', 'hofte-ut-maskin', 'utrotasjon-kabel', 'omvendt-flyes', 'steg-opp', 'ett-bein', 'handklem']));
    expect(at('senter')).not.toContain('beinloft-side');
    expect(at('senter')).not.toContain('utrotasjon-side');
    expect(at('uten')).toEqual(['beinloft-side', 'steg-opp', 'tahev', 'ett-bein', 'utrotasjon-side', 'handklem']);
    expect(at('hjemme')).toEqual([...at('uten').slice(0, 4), 'sidehev', 'utrotasjon-side', 'handklem']);
  });
  it('gir alltid nøyaktig to, og aldri en som alt er med', () => {
    const o = { standard: ['larcurl', 'sidehev'], pool: at('senter'), taken: [] };
    expect(pickExtras({ ...o, chosen: undefined })).toEqual(['larcurl', 'sidehev']);
    expect(pickExtras({ ...o, chosen: ['handklem', 'ett-bein'] })).toEqual(['handklem', 'ett-bein']);
    expect(pickExtras({ ...o, chosen: ['handklem'] })).toEqual(['handklem', 'larcurl']);
    expect(pickExtras({ ...o, chosen: undefined, taken: ['larcurl', 'sidehev'] })).toHaveLength(2);
    expect(pickExtras({ ...o, chosen: ['larcurl', 'larcurl', 'finnes-ikke'], taken: ['sidehev'] })[0]).toBe('larcurl');
    for (const w of PROGRAMS.find((p) => p.id === 'senter')!.workouts) expect(pickExtras({ ...o, chosen: undefined, standard: LONG[w.id]!, taken: w.items.map((i) => i.exerciseId) })).toEqual(LONG[w.id]);
  });
  it('fyller på når et valg alt er med i økten, og gir høyst to', () => {
    const o = { standard: LONG['uten-a']!, pool: at('uten'), taken: ['tahev'] };
    expect(pickExtras({ ...o, chosen: undefined })).toEqual(LONG['uten-a']);
    expect(pickExtras({ ...o, chosen: ['tahev', 'handklem'] })).toEqual(['handklem', 'steg-opp']);
    expect(pickExtras({ ...o, chosen: ['handklem', 'ett-bein', 'steg-opp'] })).toHaveLength(2);
  });
});

test('ekstra øvelser jeg hopper over, gjør ikke økten ufullstendig', () => {
  const exs = [{ id: 'a', plannedSets: 2 }, { id: 'b', plannedSets: 2, extra: true }], set = (sessionExerciseId: string) => ({ sessionExerciseId, type: 'arbeid' as const });
  expect(workDone(exs, [set('a'), set('a')])).toEqual({ done: 2, total: 2 });
  expect(workDone(exs, [set('a'), set('b')])).toEqual({ done: 2, total: 3 });
  expect(endChoice({ strength: true, ...workDone(exs, [set('a')]), anything: true })).toBe('teller');
});
test('lang økt teller som en vanlig økt', () => {
  const s = { startedAt: 0, status: 'fullført' as const, bonus: false, short: false, long: true };
  expect(countsInPeriod(s)).toBe(true);
});
test('korte øvelser på tid blir stående når målet er nådd', () => {
  const now = new Date(2030, 2, 28).getTime(), goal = { sets: 2, min: 20, max: 30 };
  const past = (days: number, sec: number): Past => ({ at: now - days * 86_400_000, phase: 'styrke', goal, sets: [0, 1].map(() => ({ type: 'arbeid', kg: null, reps: null, meters: null, seconds: sec, rir: null })) });
  const ask = (history: Past[], more = {}) => propose({ type: 'tid', scale: { step: 1 }, phase: 'styrke', goal, now, history, steady: true, ...more });
  expect(ask([past(4, 25)]).amounts).toEqual([30, 30]);
  const full = ask([past(3, 30), past(6, 30), past(9, 30), past(12, 30)]);
  expect(full).toMatchObject({ amounts: [30, 30], rule: 'behold', reason: 'Målet er nådd: samme antall sekunder.' });
  expect(full.stuck).toBeFalsy();
  expect(ask([past(3, 30)], { pain: true })).toMatchObject({ rule: 'vondt', alternative: true });
  expect(STEADY.has('handklem')).toBe(true);
});
