import { describe, expect, it, test } from 'vitest';
import type { ExerciseType, Feel } from '../types';
import { easier, goalText, painNote, pauseBetween, type Input, type Past, propose, threeMonthsBefore } from './progression';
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

test('sett jeg hopper over fordi det gjør vondt, teller ikke som få reps', () => {
  const cut = (n: number[], feel: Feel | null, days = 7, kg = 60): Past => ({ ...past(kg, n, feel, { days, goal: G }), pain: true });
  // Neste mål bygger på det jeg klarte, ikke på det siste settet.
  expect(ask([cut([10, 6], 'tungt')], { pain: true })).toEqual([52.5, [10, 6, 10], 'vondt']);
  expect(ask([cut([10], null)], { cleared: true })).toEqual([52.5, [10, 10, 10], 'etter vondt']);
  // Ett svakt sett av tre planlagte er ikke halvparten.
  const row = (sets: Past, o = {}) => propose({ type: 'vekt', scale: { step: 2.5 }, phase: 'styrke', goal: G, now: NOW, history: [sets], pain: true, ...o }).reason;
  expect(row(cut([10, 4], 'tungt'))).toContain('Gjorde vondt sist');
  expect(ask([past(60, [5, 5, 5], null), cut([8, 5], null, 14)], { strength: [] })[2]).not.toBe('nedsatt');
  // Hele øvelsen hoppet over: vekten går ned fra den jeg sist brukte.
  expect(ask([cut([], null), past(60, [8, 8, 8], 'passe', { days: 10 })], { pain: true })).toEqual([52.5, [8, 8, 8], 'vondt']);
});
test('en økt der jeg hoppet over resten, teller ikke som at øvelsen står stille', () => {
  const same = (days: number) => past(60, [8, 8, 8], 'tungt', { days });
  const run = (h: Past[]) => propose({ type: 'vekt', scale: { step: 2.5 }, phase: 'styrke', goal: G, now: NOW, history: h }).stuck;
  expect(run([same(3), same(6), same(9)])).toBe(true);
  expect(run([same(3), { ...past(60, [8], 'tungt', { days: 6, goal: G }), pain: true }, same(9), same(12)])).toBeFalsy();
});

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
    expect(ask([past(60, [6, 6, 5], 'tungt')])).toEqual([60, [6, 6, 5], 'tungt sist']);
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
    expect(ask([hurt(7)])).toEqual([52.5, [10, 10, 10], 'etter vondt']);
    // Én økt på den lavere vekten mens markeringen sto, og så én til etter at den er fjernet.
    const during = { ...past(52.5, [10, 10, 10], 'lett', { days: 4 }), marked: true };
    expect(ask([during, hurt(7)])).toEqual([52.5, [10, 10, 10], 'etter vondt']);
    expect(ask([past(52.5, [10, 10, 10], 'passe', { days: 3 }), during, hurt(7)])).toEqual([55, [6, 6, 6], 'øk']);
    // Gjorde jeg den tyngre vekten likevel, gjelder fortsatt den lavere.
    expect(ask([{ ...past(60, [10, 10, 10], 'lett', { days: 4 }), marked: true }, hurt(7)])[0]).toBe(52.5);
    // Fjernet i dag, men det gjorde vondt på det andre stedet.
    expect(ask([past(60, [10, 10, 10], 'passe')], { cleared: true })).toEqual([52.5, [10, 10, 10], 'etter vondt']);
    // En lett økt er ikke nok, og reglene som senker, går foran.
    expect(ask([past(52.5, [10, 10], 'lett', { reduced: true, days: 4 }), hurt(9)])).toEqual([52.5, [10, 10, 10], 'etter vondt']);
    expect(ask([hurt(16)])).toEqual([52.5, [10, 10, 10], 'etter vondt']);
    expect(ask([hurt(30)])).toEqual([47.5, [10, 10, 10], 'pause28']);
    expect(ask([hurt(7)], { readiness: 'dårlig' })).toEqual([52.5, [10, 10], 'etter vondt']);
  });
  it('pause gir lavere vekt', () => {
    expect(ask([past(60, [10, 10, 10], 'passe', { days: 16 })])[0]).toBe(52.5);
    expect(ask([past(60, [10, 10, 10], 'passe', { days: 30 })])[0]).toBe(47.5);
  });
  it('den laveste vekten vinner, og dårlig dagsform gir høyst 2 sett', () => {
    expect(ask([past(60, [10, 10, 10], 'passe', { days: 30 })], { readiness: 'dårlig' })).toEqual([47.5, [10, 10], 'pause28']);
    expect(ask([past(60, [10, 10, 10], 'passe')], { readiness: 'dårlig' })).toEqual([52.5, [10, 10], 'dårlig']);
  });
  it('«Gjør vondt» gir lavere vekt og viser alternativet først', () => {
    const hurt = (kg: number | null, n: number[], days = 7, o = {}) => ({ ...past(kg, n, 'passe', { days, ...o }), pain: true });
    const i: Input = { type: 'vekt', scale: { step: 2.5 }, phase: 'styrke', goal: G, now: NOW, pain: true, history: [hurt(60, [10, 10, 10])] };
    expect(propose(i)).toMatchObject({ kg: 52.5, amounts: [10, 10, 10], alternative: true, rest: false });
    expect(propose({ ...i, history: [hurt(60, [6, 5, 5])] })).toMatchObject({ kg: 52.5, amounts: [6, 5, 5] });
    // Den laveste vekten vinner fortsatt.
    expect(propose({ ...i, history: [hurt(60, [10, 10, 10], 30)] })).toMatchObject({ kg: 47.5, alternative: true });
    // Så lenge markeringen står, øker ingenting, og vekten går ikke lenger ned av seg selv.
    expect(propose({ ...i, history: [{ ...past(52.5, [10, 10, 10], 'lett', { days: 4 }), marked: true }, hurt(60, [10, 10, 10])] })).toMatchObject({ kg: 52.5, amounts: [10, 10, 10], rest: false });
    // To økter på rad: alternativet er hovedforslaget.
    const twice = propose({ ...i, history: [hurt(52.5, [8, 8, 8], 4), hurt(60, [10, 10, 10])] });
    expect(twice).toMatchObject({ kg: 45, rest: true, alternative: true });
    expect(twice.reason).toContain('spør lege eller fysioterapeut');
    // Assistert: to steg mer hjelp.
    expect(propose({ ...i, type: 'assistert', scale: { step: 5 }, history: [hurt(30, [8, 8, 8])] }).kg).toBe(40);
    // Uten lettere vekt foreslås aldri den som gjorde vondt.
    const scale = { loads: buildLoads(5, [{ kg: 2, count: 2 }], 1) };
    expect(propose({ ...i, scale, history: [hurt(5, [8, 8, 8])] })).toMatchObject({ kg: null, rest: true });
    expect(propose({ ...i, type: 'kroppsvekt', history: [hurt(null, [8, 8, 8])] })).toMatchObject({ kg: null, rest: true });
    // Markert på det andre stedet: lettere her også, men bare én gang.
    expect(propose({ ...i, history: [past(60, [8, 8, 8], 'passe')] }).kg).toBe(52.5);
    expect(easier('vekt', { step: 2.5 }, 60)).toBe(52.5);
    expect(easier('assistert', { step: 5 }, 30)).toBe(40);
    expect(easier('vekt', scale, 5)).toBeNull();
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
    expect(ask([past(34, [20, 20, 20], 'passe')], { scale, goal })).toEqual([34, [10, 10, 10], 'tempo']);
  });
});

test('for tungt: ned med en gang når svaret er Tungt, ellers etter to økter på rad', () => {
  expect(ask([past(60, [3, 3, 2], 'tungt')])).toEqual([52.5, [6, 6, 6], 'for tungt']);
  expect(ask([past(60, [6, 5, 5], 'tungt')])).toEqual([52.5, [6, 6, 6], 'for tungt']);
  for (const f of ['passe', null] as (Feel | null)[]) {
    expect(ask([past(60, [6, 5, 5], f)])[0]).toBe(60);
    expect(ask([past(60, [6, 5, 5], f), past(60, [5, 5, 6], f, { days: 14 })])).toEqual([52.5, [6, 6, 6], 'nedsatt']);
    expect(ask([past(60, [6, 5, 5], f), past(57.5, [5, 5, 5], f, { days: 14 })])[0]).toBe(60);
  }
  // Uten vekt å ta av blir ikke målet høyere enn det jeg klarte.
  expect(ask([past(null, [4, 3, 3], 'tungt')], { type: 'kroppsvekt' })).toEqual([null, [4, 3, 3], 'for tungt']);
});

describe('pause', () => {
  const at = (...days: number[]) => days.map((d) => NOW - d * DAY);
  it('14–27 dager måles fra siste styrkeøkt, uansett øvelse', () => {
    expect(ask([past(60, [10, 10, 10], 'passe', { days: 14 })], { strength: at(14, 7) })).toEqual([62.5, [6, 6, 6], 'øk']);
    expect(ask([past(60, [10, 10, 10], 'passe', { days: 14 })], { strength: at(14) })[2]).toBe('pause14');
    // Etter en pause gjelder den også øvelsene i den andre økten.
    expect(ask([past(60, [10, 10, 10], 'passe', { days: 23 })], { strength: at(23, 20, 3) })).toEqual([52.5, [10, 10, 10], 'pause14']);
  });
  it('28 dager gir 10 % når bare øvelsen har vært borte', () => {
    const weekly = at(28, 21, 14, 7);
    expect(ask([past(60, [10, 10, 10], 'passe', { days: 28 })], { strength: weekly })).toEqual([52.5, [10, 10, 10], 'lenge']);
    expect(ask([past(60, [10, 10, 10], 'passe', { days: 27 })], { strength: weekly })[2]).toBe('øk');
  });
  it('teller kalenderdager, uansett klokkeslett', () => {
    const noon = new Date(2027, 2, 1, 7).getTime(), late = new Date(2027, 1, 15, 21).getTime();
    expect(pauseBetween(late, noon, []).part).toBe(10);
    expect(pauseBetween(late, new Date(2027, 1, 28, 23).getTime(), []).part).toBe(0);
  });
  it('Lett etter pausen gir ett steg per økt med samme reps til gammel vekt', () => {
    const before = past(60, [8, 8, 8], 'passe', { days: 40 });
    const strength = at(40, 20, 17, 13, 10, 7, 4);
    const one = past(52.5, [8, 8, 8], 'lett', { days: 20 }), two = past(55, [8, 8, 8], 'lett', { days: 13 });
    expect(ask([past(52.5, [8, 8, 8], 'lett', { days: 7 }), { ...before, at: NOW - 25 * DAY }], { strength: at(25, 7, 3) })).toEqual([55, [8, 8, 8], 'tilbake']);
    expect(ask([two, one, before], { strength })).toEqual([57.5, [8, 8, 8], 'tilbake']);
    expect(ask([past(60, [8, 8, 8], 'lett'), two, one, before], { strength })).toEqual([60, [9, 9, 9], 'én til']);
    expect(ask([{ ...two, sets: past(55, [8, 8, 8], 'passe').sets }, one, before], { strength })).toEqual([55, [9, 9, 9], 'én til']);
    expect(ask([two, one, before], { strength, readiness: 'middels' })[2]).toBe('middels');
    expect(ask([two, { ...one, pain: true }, before], { strength })[2]).toBe('én til');
    expect(ask([two, one, { ...before, pain: true }], { strength })[2]).toBe('én til');
  });
  it('gjelder også tidligere vekter, som er fra før en pause', () => {
    const o = { reference: { kg: 60, text: '' } };
    expect(ask([past(47.5, [6, 6, 6], 'lett')], o)).toEqual([50, [6, 6, 6], 'tilbake']);
    expect(ask([past(47.5, [6, 6, 6], 'passe')], o)).toEqual([47.5, [7, 7, 7], 'én til']);
  });
});

describe('står stille', () => {
  const still = (days: number, n = [8, 8, 8], o = {}) => ({ ...past(60, n, 'tungt', { days }), ...o });
  const stuck = (history: Past[], o: Partial<Input> = {}) => propose({ type: 'vekt', scale: { step: 2.5 }, phase: 'styrke', goal: G, now: NOW, history, ...o });
  it('sier fra etter tre vanlige økter på rad uten flere reps', () => {
    expect(stuck([still(4), still(7), still(11)]).stuck).toBe(true);
    expect(stuck([still(4), still(7)]).stuck).toBeFalsy();
    expect(stuck([still(4, [9, 8, 8]), still(7), still(11)]).stuck).toBeFalsy();
    expect(stuck([still(4), still(7, [8, 7, 7]), still(11)]).stuck).toBe(true);
    expect(stuck([still(4), still(7), { ...past(57.5, [8, 8, 8], 'tungt', { days: 11 }) }]).stuck).toBeFalsy();
  });
  it('teller ikke dårlige eller middels dager', () => {
    expect(stuck([still(4), still(7, [8, 8, 8], { readiness: 'middels' }), still(9)]).stuck).toBeFalsy();
    expect(stuck([still(4), still(7, [6, 6, 6], { readiness: 'middels' }), still(9), still(12)]).stuck).toBe(true);
    expect(stuck([still(4), still(7), still(11)], { readiness: 'middels' }).stuck).toBeFalsy();
  });
  it('valget følges, og tellingen starter på nytt', () => {
    const h = [still(4), still(7), still(11)];
    expect(stuck(h, { chose: 'fortsett' })).toMatchObject({ kg: 60, rule: 'tungt sist' });
    expect(stuck(h, { chose: 'fortsett' }).stuck).toBeFalsy();
    expect(stuck(h, { chose: 'ned' })).toMatchObject({ kg: 57.5, amounts: [8, 8, 8], rule: 'ned ett steg' });
    expect(stuck([still(4), still(7, [8, 8, 8], { chose: true }), still(11), still(14)]).stuck).toBeFalsy();
    expect(stuck([still(4), still(7), still(11, [8, 8, 8], { chose: true }), still(14)]).stuck).toBe(true);
  });
  it('gjelder ikke når vekten skal opp, eller når jeg gjør 20 rolige reps på den tyngste', () => {
    const up = [4, 7, 11].map((d) => past(60, [10, 10, 10], 'passe', { days: d }));
    expect(stuck(up)).toMatchObject({ rule: 'øk' });
    expect(stuck(up).stuck).toBeFalsy();
    const top = [4, 7, 11].map((d) => past(10, [20, 20, 20], 'passe', { days: d }));
    expect(stuck(top, { scale: { loads: buildLoads(10, [], 1) } }).stuck).toBeFalsy();
  });
});

test('floor press på den tyngste vekten: opp til 20 reps, så roligere tempo, aldri mer vekt', () => {
  const scale = { loads: buildLoads(2, [{ kg: 1, count: 8 }], 2) }, goal = { sets: 3, min: 10, max: 15 };
  const h = (n: number[]) => propose({ type: 'vekt', scale, phase: 'styrke', goal, now: NOW, history: [past(6, n, 'passe', { goal })] });
  for (let n = 15; n < 20; n++) expect(h([n, n, n])).toMatchObject({ kg: 6, amounts: [n + 1, n + 1, n + 1] });
  // Roligere tempo: målet er «10 eller flere», og bygges opp til 15.
  expect(h([20, 20, 20])).toMatchObject({ kg: 6, amounts: [10, 10, 10], orMore: true, tempo: true, rule: 'tempo' });
  const slow = (n: number[], f: Feel | null = 'passe', o: Partial<Input> = {}, before: Past[] = [past(6, [20, 20, 20], 'passe', { goal, days: 14 })]) => propose({ type: 'vekt', scale, phase: 'styrke', goal, now: NOW, history: [{ ...past(6, n, f, { goal }), tempo: true }, ...before], ...o });
  expect(slow([10, 10, 10])).toMatchObject({ kg: 6, amounts: [11, 11, 11], tempo: true });
  expect(slow([10, 10, 10]).orMore).toBeFalsy();
  expect(slow([15, 14, 14], 'lett')).toMatchObject({ amounts: [15, 15, 15], tempo: true });
  expect(slow([12, 12, 12], 'tungt')).toMatchObject({ amounts: [12, 12, 12], tempo: true });
  expect(slow([12, 12, 12], 'passe', { readiness: 'middels' })).toMatchObject({ amounts: [12, 12, 12], tempo: true, rule: 'middels' });
  // Deretter en tyngre variant, aldri mer vekt.
  expect(slow([15, 15, 15])).toMatchObject({ kg: 6, amounts: [15, 15, 15], tempo: true, variant: true, rule: 'variant' });
  expect(slow([15, 15, 15], 'tungt').variant).toBeFalsy();
  expect(slow([15, 15, 15], 'passe', { chose: 'fortsett' }).variant).toBeFalsy();
  // Færre reps fordi tempoet ble roligere, er ikke å stå stille.
  expect(slow([12, 12, 12], 'tungt', {}, [past(6, [20, 20, 20], 'passe', { goal, days: 11 }), past(6, [20, 20, 20], 'passe', { goal, days: 14 })]).stuck).toBeFalsy();
  // Får jeg tyngre skiver, gjelder vanlig fremgang igjen.
  expect(slow([15, 15, 15], 'passe', { scale: { step: 2 } })).toMatchObject({ kg: 8, rule: 'øk' });
  // Målet går ikke ned igjen selv om ett sett havner under 15.
  expect(h([17, 16, 14])).toMatchObject({ kg: 6, amounts: [17, 17, 15] });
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

test('vekter som har gjort vondt de siste tre månedene', () => {
  const at = (d: string) => new Date(d + 'T12:00').getTime(), now = at('2027-08-09'), hurt = [{ kg: 50, at: at('2027-05-10') }];
  const note = (kg: number | null, o: Partial<Parameters<typeof painNote>[0]> = {}) => painNote({ type: 'vekt', kg, hurt, past: [], now, ...o });
  expect(note(50)).toEqual({ kg: 50, at: hurt[0]!.at, heavier: false });
  expect(note(47.5)).toBeNull();
  expect(note(null)).toBeNull();
  expect(note(55)).toMatchObject({ kg: 50, heavier: true });
  // Når jeg har klart vekten uten vondt, sies det bare på den samme vekten.
  const fine = [{ ...past(50, [8, 8], null), at: at('2027-07-01') }];
  expect(note(55, { past: fine })).toBeNull();
  expect(note(50, { past: fine })).not.toBeNull();
  // Etter tre måneder er det borte.
  expect(note(50, { now: at('2027-08-10') })).not.toBeNull();
  expect(note(50, { now: at('2027-08-11') })).toBeNull();
  // Assistert: mindre hjelp er tyngre.
  expect(note(45, { type: 'assistert' })).toMatchObject({ heavier: true });
  expect(note(55, { type: 'assistert' })).toBeNull();
  expect(new Date(threeMonthsBefore(at('2027-05-31'))).getDate()).toBe(28);
});

test('de to første øktene etter et bytte av sted gir Lett ett vektsteg opp', () => {
  const arrivedAt = NOW - 10 * DAY;
  expect(ask([past(60, [8, 8, 8], 'lett', { days: 7 })], { arrivedAt })).toEqual([62.5, [8, 8, 8], 'etter bytte']);
  expect(ask([past(60, [8, 8, 8], 'lett', { days: 3 }), past(57.5, [8, 8, 8], 'lett', { days: 7 })], { arrivedAt })[2]).toBe('etter bytte');
  // Den tredje økten, Passe, middels dagsform og «Gjør vondt» følger de vanlige reglene.
  expect(ask([past(60, [8, 8, 8], 'lett', { days: 2 }), past(60, [7, 7, 7], 'lett', { days: 4 }), past(60, [6, 6, 6], 'lett', { days: 7 })], { arrivedAt })[2]).toBe('én til');
  expect(ask([past(60, [8, 8, 8], 'passe', { days: 7 })], { arrivedAt })[2]).toBe('én til');
  expect(ask([past(60, [8, 8, 8], 'lett', { days: 7 })], { arrivedAt, readiness: 'middels' })[2]).toBe('middels');
  expect(ask([{ ...past(60, [8, 8, 8], 'lett', { days: 7 }), pain: true }], { arrivedAt, pain: true })[2]).toBe('vondt');
  // Uten bytte, og med økter fra før byttet, gjelder heller ikke regelen.
  expect(ask([past(60, [8, 8, 8], 'lett', { days: 7 })])[2]).toBe('én til');
  expect(ask([past(60, [8, 8, 8], 'lett', { days: 12 })], { arrivedAt })[2]).toBe('én til');
});
test('lettere uke gir 10 % lavere vekt, og etterpå fortsetter jeg fra siste vanlige uke', () => {
  const before = past(60, [8, 8, 8], 'passe', { days: 9 });
  expect(ask([before], { easyWeek: true, goal: { ...G, sets: 2 } })).toEqual([52.5, [8, 8], 'lettere uke']);
  const [light, light2] = [5, 2].map((days) => past(52.5, [8, 8], 'lett', { days, reduced: true }));
  expect(ask([light!, before], { easyWeek: true, goal: { ...G, sets: 2 } })[0]).toBe(52.5);
  expect(ask([light2!, light!, before])).toEqual([60, [9, 9, 9], 'én til']);
});

describe('uten utstyr', () => {
  const goal = { sets: 3, min: 8, max: 12 };
  const body = (history: Past[], o: Partial<Input> = {}) => propose({ type: 'kroppsvekt', scale: { step: 1 }, phase: 'styrke', goal, now: NOW, history, ...o });
  const p = (n: number, extra: Partial<Past> = {}, days = 7): Past => ({ ...past(null, [n, n, n], 'passe', { goal, days }), ...extra });

  it('gir flere reps, så rolig tempo, så en tyngre variant', () => {
    expect(body([p(12)])).toMatchObject({ kg: null, amounts: [13, 13, 13], rule: 'tyngst' });
    expect(body([p(20)])).toMatchObject({ amounts: [10, 10, 10], rule: 'tempo', tempo: true });
    expect(body([p(15, { tempo: true })])).toMatchObject({ rule: 'variant', variant: true, tempo: true });
  });
  it('holder rolige sett atskilt fra vanlige, og sier fra ved øvre grense', () => {
    expect(body([p(20)], { slow: true })).toMatchObject({ rule: 'første', tempo: true });
    expect(body([p(12)], {}).tempo).toBeUndefined();
    const slow = { slow: true, tempo: true };
    expect(body([p(9, slow), p(20, {}, 9)], { slow: true })).toMatchObject({ amounts: [10, 10, 10], tempo: true });
    expect(body([p(12, slow)], { slow: true })).toMatchObject({ rule: 'variant', variant: true, reason: '12 rolige reps i alle settene. Nå er det på tide med en tyngre variant.' });
    expect(body([p(9, slow), p(12, {}, 9)])).toMatchObject({ amounts: [13, 13, 13] });
    // Vondt i rolige sett stopper også økning i vanlig tempo.
    expect(body([p(9, { ...slow, pain: true }), p(12, {}, 9)], { pain: true }).rule).toBe('vondt');
  });
  it('øvelser på tid går opp 5 sekunder til 45, og så til en tyngre variant', () => {
    const hold = (n: number): Past => ({ ...past(null, [n, n, n], null, { goal: { sets: 3, min: 20, max: 30 } }), sets: [n, n, n].map((seconds) => ({ type: 'arbeid', kg: null, reps: null, meters: null, seconds, rir: null, feel: null })) });
    const ask = (n: number) => propose({ type: 'tid', scale: { step: 5 }, phase: 'styrke', goal: { sets: 3, min: 20, max: 30 }, now: NOW, history: [hold(n)] });
    expect(ask(20).amounts).toEqual([25, 25, 25]);
    expect(ask(30).amounts).toEqual([35, 35, 35]);
    expect(ask(45)).toMatchObject({ variant: true, amounts: [45, 45, 45] });
  });
});

describe('tilbake etter lang tid', () => {
  const H = 183, home = Array.from({ length: 52 }, (_, n) => NOW - (H - 3 - n * 3.5) * DAY).filter((t) => t < NOW);
  const say = (h: Past[], o: Partial<Input> = {}) => propose({ type: 'vekt', scale: { step: 2.5 }, phase: 'styrke', goal: G, now: NOW, history: h, strength: home, ...o });
  it('10 % lavere når jeg har trent ellers, og bare én nedgang', () => {
    expect(say([past(60, [10, 10, 10], 'passe', { days: H })])).toMatchObject({ kg: 52.5, rule: 'lenge', reason: 'Lenge siden sist: litt lettere i dag.' });
    expect(say([past(60, [10, 10, 10], 'passe', { days: H })], { readiness: 'dårlig' }).kg).toBe(52.5);
  });
  it('en pause fra all trening gir fortsatt 20 %', () => expect(say([past(60, [10, 10, 10], 'passe', { days: H })], { strength: [] })).toMatchObject({ kg: 47.5, rule: 'pause28' }));
  it('en øvelse utenfor størrelsen: samme vekt under 28 dager, og 10 % lavere fra 28', () => {
    const weekly = (d: number) => Array.from({ length: Math.floor(d / 7) }, (_, n) => NOW - (d - 3 - n * 7) * DAY).filter((t) => t < NOW);
    expect(say([past(60, [8, 8, 8], 'passe', { days: 27 })], { strength: weekly(27) }).kg).toBe(60);
    for (const days of [28, 55, 56, 200]) expect(say([past(60, [8, 8, 8], 'passe', { days })], { strength: weekly(days) }), `${days}`).toMatchObject({ kg: 52.5, rule: 'lenge', reason: 'Lenge siden sist: litt lettere i dag.' });
  });
  it('flere regler legges aldri sammen: den laveste vekten vinner', () => {
    const at = (...d: number[]) => d.map((x) => NOW - x * DAY), ask = (strength: number[], o: Partial<Input> = {}) => say([past(60, [8, 8, 8], 'passe', { days: 40 })], { strength, ...o });
    // Pause fra all styrketrening i 30 dager går foran, også når øvelsen var borte enda lenger.
    expect(ask(at(35, 30))).toMatchObject({ kg: 47.5, rule: 'pause28' });
    expect(ask(at(33, 26, 16))).toMatchObject({ kg: 52.5, rule: 'pause14' });
    expect(ask(at(33, 26, 19, 12, 5), { readiness: 'dårlig', easyWeek: true }).kg).toBe(52.5);
  });
  it('uten vekt eller uten noe lettere sier grunnen det', () => {
    const weekly = Array.from({ length: 6 }, (_, n) => NOW - (3 + n * 7) * DAY);
    expect(say([past(null, [8, 8, 8], 'passe', { days: 40 })], { type: 'kroppsvekt', strength: weekly }).reason).toBe('Lenge siden sist: ta det litt roligere i dag.');
  });
  it('assistert pull-up får to steg mer hjelp', () => expect(say([past(30, [8, 8, 8], 'passe', { days: H })], { type: 'assistert', scale: { step: 5 } })).toMatchObject({ kg: 40, reason: 'Lenge siden sist: litt mer hjelp i dag.' }));
  it('på et annet senter foreslås ingen vekt, og den gamle er bare en opplysning', () => {
    const p = say([], { other: { kg: 60 }, reference: { kg: 50, text: '' } });
    expect(p).toMatchObject({ kg: null, rule: 'første' });
    expect(p.reason).toContain('Sist brukt på et annet senter: 60 kg.');
  });
});

test('er ikke vektene hjemme lagt inn, foreslås bare vekter jeg har brukt', () => {
  const o: Partial<Input> = { scale: { step: 2, free: true } }, say = (h: Past[]) => propose({ type: 'vekt', scale: o.scale!, phase: 'styrke', goal: G, now: NOW, history: h });
  expect(say([past(9, [8, 8, 8], 'passe')]).kg).toBe(9);
  expect(say([past(9, [10, 10, 10], 'passe')])).toMatchObject({ kg: null, rule: 'øk', reason: 'Klar for litt tyngre. Velg neste vekt du har. Sist: 9 kg.' });
  const hurt = { ...past(14, [8, 8, 8], null), pain: true };
  expect(say([hurt, past(9, [10, 10, 10], 'lett', { days: 14 })]).kg).toBe(9);
  expect(say([hurt])).toMatchObject({ kg: null }); expect(say([hurt]).reason).toContain('Velg en lettere vekt du har. Sist: 14 kg.');
});
