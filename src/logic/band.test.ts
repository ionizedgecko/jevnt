import { describe, expect, it, test } from 'vitest';
import type { Exercise, SetRow } from '../types';
import { setText, proposalText, recordText } from '../components/text';
import { type Input, type Past, propose } from './progression';
import { changeOf, type Point } from './progress';
import { bestsOf, recordsIn } from './records';
import { suggestSet } from './suggest';
import { liftedKg } from './summary';
import { ceiling, hasLoad, scaleFor } from './weights';

const DAY = 86_400_000, NOW = new Date(2031, 4, 20, 12).getTime(), goal = { sets: 3, min: 10, max: 15 };
const place = { id: 'hjemme', barbell: null, dumbbells: null, steps: {} };
const band = (...bands: ('lett' | 'middels' | 'tung')[]) => scaleFor({ ...place, bands }, { id: 'rdl-strikk', equipment: 'strikk' });
const bells = (...kettlebells: number[]) => scaleFor({ ...place, kettlebells }, { id: 'rdl-kettlebell', equipment: 'kettlebell' });
const past = (daysAgo: number, kg: number | null, reps: number[], more: Partial<Past> = {}, feel: 'tungt' | 'passe' | 'lett' | null = 'passe'): Past =>
  ({ at: NOW - daysAgo * DAY, phase: 'styrke', goal, sets: reps.map((n, i) => ({ type: 'arbeid', kg, reps: n, meters: null, seconds: null, rir: null, feel: i === reps.length - 1 ? feel : null })), ...more });
const run = (scale: Input['scale'], history: Past[], more: Partial<Input> = {}) => propose({ type: 'kroppsvekt', scale, phase: 'styrke', goal, now: NOW, history, ...more });

describe('strikk', () => {
  const two = band('tung', 'lett'), all = band('lett', 'middels', 'tung'), one = band('middels');
  it('starter med den letteste jeg har', () => { expect(run(all, [])).toMatchObject({ kg: 1, amounts: [10, 10, 10], rule: 'første' }); expect(run(one, []).kg).toBe(2); });
  it('øker reps først, så neste strikk med færrest reps', () => {
    expect(run(all, [past(3, 1, [12, 12, 11])])).toMatchObject({ kg: 1, amounts: [13, 13, 12] });
    expect(run(all, [past(3, 1, [15, 15, 15])])).toMatchObject({ kg: 2, amounts: [10, 10, 10], rule: 'øk', orMore: true });
    expect(run(two, [past(3, 1, [15, 15, 15])]).kg).toBe(3);
    expect(run(all, [past(3, 1, [15, 15, 15], {}, 'tungt')])).toMatchObject({ kg: 1, rule: 'behold' });
  });
  it('øker til 20 reps uten tyngre strikk, sier at jeg kan ta kortere tak, og melder aldri stillstand eller rolig tempo', () => {
    const p = run(one, [past(3, 2, [15, 15, 15])]);
    expect(p).toMatchObject({ kg: 2, amounts: [16, 16, 16] }); expect(p.reason).toContain('kortere tak');
    const still = run(one, [3, 6, 9].map((d) => past(d, 2, [20, 20, 20])));
    expect(still).toMatchObject({ kg: 2, amounts: [20, 20, 20] }); expect(still.reason).toContain('kortere tak');
    expect([still.stuck, still.tempo, still.variant]).toEqual([undefined, undefined, undefined]);
  });
  it('vondt, pause og dårlig dagsform gir lettere strikk', () => {
    for (const p of [run(all, [past(3, 3, [12, 12, 12], { pain: true })], { pain: true }), run(all, [past(16, 3, [12, 12, 12])]), run(all, [past(3, 3, [12, 12, 12])], { readiness: 'dårlig' })]) { expect(p.kg).toBe(2); expect(p.reason).toContain('lettere strikk'); expect(p.reason).not.toMatch(/vekt|kg/); }
  });
  it('med bare én strikk blir det færre reps eller sett', () => {
    expect(run(one, [past(3, 2, [12, 12, 12], { pain: true })], { pain: true })).toMatchObject({ kg: 2, amounts: [8, 8, 8] });
    expect(run(one, [past(16, 2, [12, 12, 12])])).toMatchObject({ kg: 2, amounts: [8, 8, 8] });
    expect(run(one, [past(3, 2, [12, 12, 12])], { readiness: 'dårlig' })).toMatchObject({ kg: 2, amounts: [12, 12] });
    // Etterpå bygges repsene opp igjen, uten at det regnes som for få.
    expect(run(one, [past(3, 2, [8, 8, 8]), past(20, 2, [12, 12, 12])])).toMatchObject({ kg: 2, amounts: [9, 9, 9], rule: 'én til' });
    const s = suggestSet({ type: 'kroppsvekt', scale: one, proposal: { kg: 2, amounts: [12] }, index: 1, current: [{ kg: 2, completedAt: 1 }], painAt: 2 });
    expect([s.kg, s.reps]).toEqual([2, 8]);
  });
  it('øvelsen virker uten at strikkene er lagt inn, og gamle sett uten styrke er fortsatt gyldige', () => {
    const none = scaleFor(place, { id: 'strikk-roing', equipment: 'strikk' });
    expect(hasLoad({ equipment: 'strikk' }, none)).toBe(false); expect(hasLoad({ equipment: 'strikk' }, all)).toBe(true);
    expect(run(none, [past(3, null, [12, 12, 12])])).toMatchObject({ kg: null, amounts: [13, 13, 13] });
    expect(run(all, [past(3, null, [12, 12, 12])])).toMatchObject({ kg: 1, amounts: [13, 13, 13] });
  });
  it('vises som styrke, aldri som kg, og regnes ikke med i løftet vekt', () => {
    const e = { id: 'x', type: 'kroppsvekt', equipment: 'strikk' } as Exercise, s = { type: 'arbeid', kg: 2, reps: 12, meters: null, seconds: null } as SetRow;
    expect(setText(s, e)).toBe('middels\u00a0strikk\u00a0×\u00a012'); expect(liftedKg(s, e)).toBe(0);
    expect(proposalText(e, { kg: 3, amounts: [10, 10, 10], orMore: true }, 3)).toBe('tung strikk, 3 × 10 eller flere reps');
  });
  it('rekord er flest reps med samme strikk, eller en tyngre strikk', () => {
    const e = { type: 'kroppsvekt', equipment: 'strikk' } as Exercise, p = (sessionId: string, at: number, kg: number, reps: number) => ({ sessionId, at, locationId: 'hjemme', volume: 0, sets: [{ type: 'arbeid', kg, reps, meters: null, seconds: null } as SetRow] }) as Point;
    const points = [p('a', 1, 1, 12), p('b', 2, 1, 14), p('c', 3, 2, 10)];
    expect(recordsIn(e, points, 'b').records).toMatchObject([{ kind: 'reps', value: 14, kg: 1 }]);
    const r = recordsIn(e, points, 'c').records; expect(r).toHaveLength(1); expect(recordText(e, r[0]!, r[0]!.value)).toEqual({ label: 'Tyngste strikk', value: 'middels' });
    expect(bestsOf(e, points).map((b) => b.kind)).toEqual(['vekt', 'reps']); expect(recordText(e, bestsOf(e, points)[1]!, 10).label).toBe('Flest reps med middels strikk');
    expect(changeOf('reps', points)).toEqual({ amount: 1, unit: 'strikk' });
  });
});

describe('store hopp i vekt', () => {
  const scale = bells(9, 14), g = { sets: 3, min: 8, max: 12 }, go = (h: Past[], more: Partial<Input> = {}) => run(scale, h.map((p) => ({ ...p, goal: g })), { type: 'vekt', goal: g, ...more });
  it('øker øvre grense med 5 reps når neste vekt er mer enn 20 % tyngre', () => {
    expect([ceiling(scale, 9, 12), ceiling(scale, 14, 12), ceiling(bells(10, 12), 10, 12), ceiling({ step: 5 }, 10, 12)]).toEqual([17, 12, 12, 12]);
    expect(go([past(3, 9, [12, 12, 12])])).toMatchObject({ kg: 9, amounts: [13, 13, 13] });
    expect(go([past(3, 9, [17, 17, 17])])).toMatchObject({ kg: 9, kgs: [14, 9, 9], amounts: [8, 17, 17], rule: 'hopp', orMore: true, reason: 'Stort hopp til neste vekt. Prøv den i ett sett først.' });
    expect(go([past(3, 9, [17, 17, 17], {}, 'tungt')])).toMatchObject({ kg: 9, rule: 'behold' });
  });
  it('går tilbake når den nye vekten er for tung', () => expect(go([past(3, 14, [6, 5, 5], {}, 'tungt'), past(6, 9, [17, 17, 17])])).toMatchObject({ kg: 9, rule: 'for tungt' }));
  it('gjelder manualer med fast vekt, men ikke løse skiver eller maskiner', () => {
    const fixed = scaleFor({ ...place, hand: { kind: 'fast', list: [{ kg: 5, two: true }, { kg: 10, two: true }] } }, { id: 'floor-press', equipment: 'to manualer' });
    expect(ceiling(fixed, 5, 15)).toBe(20);
    expect(ceiling(scaleFor({ ...place, dumbbells: { handle: 2, plates: [{ kg: 5, count: 4 }], singleConfirmed: true, singleUnconfirmedMax: 12 } }, { id: 'floor-press', equipment: 'to manualer' }), 2, 15)).toBe(15);
  });
});
test('uten store hopp er reglene som før', () => expect(run(bells(10, 12), [past(3, 10, [15, 15, 15])], { type: 'vekt' })).toMatchObject({ kg: 12, rule: 'øk' }));
