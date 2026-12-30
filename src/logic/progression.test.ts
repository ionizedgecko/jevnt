import { describe, expect, it, test } from 'vitest';
import type { ExerciseType, Feel } from '../types';
import { barPlates, goalText, type Input, type Past, propose } from './progression';
import { buildLoads } from './weights';

const DAY = 86_400_000, NOW = 1000 * DAY;
const G = { sets: 3, min: 6, max: 10 };
const past = (kg: number | null, amounts: number[], feels: (Feel | null)[] | Feel | null, extra: Partial<Past> & { days?: number; key?: 'reps' | 'meters' } = {}): Past => ({
  at: NOW - (extra.days ?? 7) * DAY, phase: extra.phase ?? 'styrke', goal: extra.goal ?? { ...G, sets: amounts.length }, reduced: extra.reduced,
  sets: amounts.map((n, i) => ({ type: 'arbeid', kg, reps: null, meters: null, seconds: null, rir: null, feel: Array.isArray(feels) ? feels[i]! : i === amounts.length - 1 ? feels : null, [extra.key ?? 'reps']: n })),
});
const ask = (history: Past[], o: Partial<Input> = {}) => {
  const p = propose({ type: 'vekt', scale: { step: 2.5 }, phase: 'styrke', goal: G, now: NOW, history, ...o });
  return [p.kg, p.amounts, p.rule];
};

describe('eksemplene i spesifikasjonen', () => {
  it('øker når alle settene nådde målet, og ikke når det var tungt', () => {
    expect(ask([past(60, [10, 10, 10], 'passe')])).toEqual([62.5, [6, 6, 6], 'øk']);
    expect(ask([past(60, [10, 10, 10], 'tungt')])).toEqual([60, [10, 10, 10], 'behold']);
    expect(ask([past(60, [10, 10, 10], ['tungt', null, 'lett'])])).toEqual([60, [10, 10, 10], 'behold']);
    expect(ask([past(60, [10, 10, 10], null)])).toEqual([62.5, [6, 6, 6], 'øk']);
  });
  it('middels dagsform stopper økning', () => expect(ask([past(60, [10, 10, 10], 'passe')], { readiness: 'middels' })).toEqual([60, [10, 10, 10], 'middels']));
  it('Lett og Passe gir én rep mer i alle sett, aldri over øvre grense', () => {
    for (const f of ['lett', 'passe'] as Feel[]) {
      expect(ask([past(60, [8, 8, 7], f)])).toEqual([60, [9, 9, 8], 'én til']);
      expect(ask([past(60, [10, 9, 8], f)])).toEqual([60, [10, 10, 9], 'én til']);
      expect(ask([past(60, [10, 10], f, { goal: G })])).toEqual([60, [10, 10, 10], 'én til']);
      expect(ask([past(60, [12, 9, 8], f)])).toEqual([60, [10, 10, 9], 'én til']);
    }
  });
  it('Tungt og middels dagsform gir samme vekt og samme reps', () => {
    expect(ask([past(60, [8, 8, 7], 'tungt')])).toEqual([60, [8, 8, 7], 'tungt sist']);
    expect(ask([past(60, [6, 5, 5], 'tungt')])).toEqual([60, [6, 5, 5], 'tungt sist']);
    for (const f of ['lett', 'passe', 'tungt', null] as (Feel | null)[]) expect(ask([past(60, [8, 8, 7], f)], { readiness: 'middels' })).toEqual([60, [8, 8, 7], 'middels']);
  });
  it('uten svar gir én rep mer i det svakeste settet', () => {
    expect(ask([past(60, [10, 9, 8], null)])).toEqual([60, [10, 9, 9], 'én til']);
    expect(ask([past(60, [6, 6, 6], null)])).toEqual([60, [6, 6, 7], 'én til']);
  });
  it('etter en vektøkning er målet «6 eller flere», og neste forslag bygger på det jeg gjorde', () => {
    const p = propose({ type: 'vekt', scale: { step: 2.5 }, phase: 'styrke', goal: G, now: NOW, history: [past(60, [10, 10, 10], 'passe')] });
    expect(goalText(p, p.amounts[0]!)).toBe('6 eller flere');
    const after = [past(62.5, [9, 8, 8], 'passe'), past(60, [10, 10, 10], 'passe', { days: 14 })];
    expect(ask(after)).toEqual([62.5, [10, 9, 9], 'én til']);
    expect(propose({ type: 'vekt', scale: { step: 2.5 }, phase: 'styrke', goal: G, now: NOW, history: after }).orMore).toBeFalsy();
  });
  it('når «Gjør vondt» fjernes, kreves én økt til på samme vekt', () => {
    const hurt = (days: number, extra = {}) => ({ ...past(60, [10, 10, 10], 'passe', { days, ...extra }), pain: true });
    expect(ask([hurt(7)])).toEqual([60, [10, 10, 10], 'etter vondt']);
    expect(ask([past(60, [10, 10, 10], 'passe'), hurt(12)])).toEqual([62.5, [6, 6, 6], 'øk']);
    // En lett økt er ikke nok, og reglene som senker, går foran.
    expect(ask([past(52.5, [10, 10], 'lett', { reduced: true, days: 4 }), hurt(9)])[2]).toBe('etter vondt');
    expect(ask([hurt(16)])).toEqual([52.5, [10, 10, 10], 'pause14']);
    expect(ask([hurt(7)], { readiness: 'dårlig' })).toEqual([52.5, [10, 10], 'dårlig']);
  });
  it('pause gir lavere vekt', () => {
    expect(ask([past(60, [10, 10, 10], 'passe', { days: 16 })])[0]).toBe(52.5);
    expect(ask([past(60, [10, 10, 10], 'passe', { days: 30 })])[0]).toBe(47.5);
  });
  it('den laveste vekten vinner, og dårlig dagsform gir høyst 2 sett', () => {
    expect(ask([past(60, [10, 10, 10], 'passe', { days: 30 })], { readiness: 'dårlig' })).toEqual([47.5, [10, 10], 'pause28']);
    expect(ask([past(60, [10, 10, 10], 'passe')], { readiness: 'dårlig' })).toEqual([52.5, [10, 10], 'dårlig']);
  });
  it('«Gjør vondt» stopper alltid økning og viser alternativ, også sammen med en pause', () => {
    const i: Input = { type: 'vekt', scale: { step: 2.5 }, phase: 'styrke', goal: G, now: NOW, pain: true, history: [past(60, [10, 10, 10], 'passe')] };
    expect(propose(i)).toMatchObject({ kg: 60, amounts: [10, 10, 10], alternative: true });
    expect(propose({ ...i, history: [past(60, [10, 10, 10], 'lett', { days: 16 })] })).toMatchObject({ kg: 52.5, alternative: true });
    expect(propose({ ...i, history: [past(60, [8, 8, 8], 'lett')] })).toMatchObject({ kg: 60, amounts: [8, 8, 8] });
    expect(propose({ ...i, history: [past(60, [6, 5, 5], 'passe')] })).toMatchObject({ kg: 60, amounts: [6, 5, 5] });
  });
  it('rolig start', () => {
    const easy = { sets: 2, min: 10, max: 10 };
    const h = (f: Feel) => [past(40, [10, 10], f, { phase: 'rolig', goal: easy })];
    expect(ask(h('tungt'), { phase: 'rolig', goal: easy })).toEqual([35, [10, 10], 'tungt']);
    expect(ask(h('passe'), { phase: 'rolig', goal: easy })).toEqual([40, [10, 10], 'rolig']);
    expect(ask(h('lett'), { phase: 'rolig', goal: easy })).toEqual([40, [10, 10], 'rolig']);
    expect(ask(h('lett'))).toEqual([40, [10, 10, 10], 'tredje sett']);
    expect(ask(h('tungt'))).toEqual([35, [10, 10, 10], 'tungt']);
  });
  it('assistert: mindre hjelp er fremgang', () => {
    const o = { type: 'assistert' as ExerciseType, scale: { step: 5 } };
    expect(ask([past(30, [10, 10, 10], 'passe')], o)).toEqual([25, [6, 6, 6], 'øk']);
    expect(ask([past(30, [10, 10, 10], 'passe', { days: 16 })], o)[0]).toBe(40);
    expect(ask([past(30, [10, 10, 10], 'passe', { days: 30 })], o)[0]).toBe(50);
    expect(ask([past(30, [10, 10, 10], 'passe', { days: 30 })], { ...o, readiness: 'dårlig' })[0]).toBe(50);
    expect(ask([past(0, [10, 10, 10], 'passe')], o)).toEqual([0, [11, 11, 11], 'tyngst']);
  });
  it('farmer\'s carry: først lengre, så tyngre', () => {
    const goal = { sets: 3, min: 20, max: 30 }, o = { type: 'distanse' as ExerciseType, scale: { step: 2 }, goal };
    expect(ask([past(20, [30, 30, 30], null, { key: 'meters', goal })], o)).toEqual([22, [20, 20, 20], 'øk']);
    expect(ask([past(20, [20, 20, 20], null, { key: 'meters', goal })], o)).toEqual([20, [25, 25, 25], 'én til']);
    expect(ask([past(20, [25, 25, 20], 'tungt', { key: 'meters', goal })], o)).toEqual([20, [25, 25, 20], 'tungt sist']);
  });
  it('hjemme foreslås bare vekter som kan bygges, og flere reps på den tyngste', () => {
    const scale = { loads: buildLoads(10, [{ kg: 5, count: 4 }, { kg: 2, count: 2 }], 1) }, goal = { sets: 3, min: 8, max: 12 };
    const kgs = scale.loads.map((l) => l.kg);
    for (const kg of kgs) for (const days of [7, 16, 30]) for (const n of [7, 9, 12]) expect(kgs).toContain(ask([past(kg, [n, n, n], 'passe', { days })], { scale, goal })[0]);
    expect(ask([past(34, [12, 12, 12], 'passe')], { scale, goal })).toEqual([34, [13, 13, 13], 'tyngst']);
    expect(ask([past(34, [20, 20, 20], 'passe')], { scale, goal })).toEqual([34, [20, 20, 20], 'tyngst']);
  });
});

test('to økter på rad under målet gir lavere vekt, én økt gjør det ikke', () => {
  const bad = past(60, [6, 5, 5], 'tungt'), older = past(60, [5, 5, 6], 'tungt', { days: 14 });
  expect(ask([bad, older])).toEqual([52.5, [6, 6, 6], 'nedsatt']);
  expect(ask([bad, past(57.5, [5, 5, 5], 'tungt', { days: 14 })])[0]).toBe(60);
  expect(ask([bad])[0]).toBe(60);
});

test('korte og lette økter er ikke grunnlag, men teller som sist', () => {
  const light = past(50, [10, 10], 'lett', { reduced: true, days: 5 });
  expect(ask([light, past(60, [10, 10, 10], 'passe', { days: 12 })])).toEqual([62.5, [6, 6, 6], 'øk']);
  expect(ask([light, past(60, [10, 10, 10], 'passe', { days: 20 })])[0]).toBe(62.5);
});

test('etter en lett økt sier begrunnelsen at vekten er tilbake', () => {
  const history = [past(50, [8, 8], 'lett', { reduced: true, days: 5 }), past(60, [8, 8, 8], 'passe', { days: 12 })];
  expect(propose({ type: 'vekt', scale: { step: 2.5 }, phase: 'styrke', goal: G, now: NOW, history })).toMatchObject({ kg: 60, reason: 'Passe sist: tilbake til vanlig vekt, én rep mer i alle sett.' });
});

test('uten historikk', () => {
  expect(ask([])).toEqual([null, [6, 6, 6], 'første']);
  expect(ask([], { reference: { kg: 50, text: '' } })).toEqual([40, [6, 6, 6], 'tidligere']);
});

test('et sett med lettere vekt hindrer økning', () => {
  const p = past(60, [10, 10, 10], 'passe');
  p.sets[2]!.kg = 50;
  expect(ask([p])[0]).toBe(60);
  p.sets[2]!.reps = 15;
  p.sets[2]!.feel = 'tungt';
  expect(ask([p])).toEqual([60, [10, 10, 10], 'tungt sist']);
});

test('skiver på en vanlig stang', () => {
  expect(barPlates(62.5)).toEqual([20, 1.25]);
  expect(barPlates(20)).toEqual([]);
  expect(barPlates(61)).toBeNull();
  expect(barPlates(15)).toBeNull();
});
