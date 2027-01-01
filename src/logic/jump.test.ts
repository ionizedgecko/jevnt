import { describe, expect, it } from 'vitest';
import type { Exercise, Location, SetRow } from '../types';
import { proposalText } from '../components/text';
import { changeOf, type Point } from './progress';
import { type Input, type Past, propose, standsStill } from './progression';
import { bestsOf, recordsIn } from './records';
import { suggestSet } from './suggest';
import { isSplit, scaleFor } from './weights';

const DAY = 86_400_000, NOW = new Date(2031, 4, 20, 12).getTime(), goal = { sets: 3, min: 8, max: 12 };
const place = { id: 'hjemme', barbell: null, dumbbells: null, steps: {}, kettlebells: [9, 14] } as unknown as Location;
const scale = scaleFor(place, { id: 'rdl-kettlebell', equipment: 'kettlebell' });
type Feel = 'tungt' | 'passe' | 'lett' | null;
/** Settene som [kg, reps]. */
const past = (daysAgo: number, sets: [number, number][], feel: Feel = 'passe', more: Partial<Past> = {}): Past =>
  ({ at: NOW - daysAgo * DAY, phase: 'styrke', goal, sets: sets.map(([kg, reps], i) => ({ type: 'arbeid', kg, reps, meters: null, seconds: null, rir: null, feel: i === sets.length - 1 ? feel : null })), ...more });
const all = (kg: number, reps: number, n = 3) => Array.from({ length: n }, (): [number, number] => [kg, reps]);
const run = (history: Past[], more: Partial<Input> = {}) => propose({ type: 'vekt', scale, phase: 'styrke', goal, now: NOW, history, ...more });
const full = past(6, all(9, 17)), one = (reps: number, feel: Feel = 'passe') => past(3, [[14, reps], ...all(9, 17, 2)], feel);

describe('et stort hopp tas ett sett om gangen', () => {
  it('begynner med første sett, når alle settene har nådd øvre grense + 5', () => {
    expect(run([full])).toMatchObject({ kg: 9, kgs: [14, 9, 9], amounts: [8, 17, 17], orMore: true });
    expect(run([past(3, all(9, 17), 'tungt')]).kgs).toBeUndefined();
  });
  it('tar ett sett til når det tunge settet nådde nedre grense', () => {
    expect(run([one(9), full])).toMatchObject({ kgs: [14, 14, 9], amounts: [9, 8, 17] });
    expect(run([past(3, [[14, 9], [14, 8], [9, 17]]), full])).toMatchObject({ kg: 14, amounts: [9, 8, 8], rule: 'øk' });
    expect(run([past(3, [[14, 9], [14, 8], [9, 17]]), full]).kgs).toBeUndefined();
    expect(run([one(9, null), full]).kgs).toEqual([14, 14, 9]);
  });
  it('samme fordeling igjen ved 5–7 reps, Tungt eller middels dagsform', () => {
    for (const p of [run([one(6), full]), run([one(6, 'tungt'), full]), run([one(9, 'tungt'), full]), run([one(9), full], { readiness: 'middels' })]) expect(p.kgs).toEqual([14, 9, 9]);
    // Svaret på selve det tunge settet teller også.
    const h = one(9); h.sets[0]!.feel = 'tungt'; expect(run([h, full]).kgs).toEqual([14, 9, 9]);
  });
  it('under 5 reps: tilbake, og fire økter før neste forsøk', () => {
    const h = [past(30, [[14, 4], ...all(9, 17, 2)]), past(33, all(9, 17))], first = run(h, { now: NOW - 27 * DAY });
    expect(first).toMatchObject({ kg: 9, amounts: [17, 17, 17], rule: 'hopp tilbake' }); expect(first.kgs).toBeUndefined();
    for (let n = 1; n <= 4; n++) { h.unshift(past(30 - n * 3, all(9, 17))); const p = run(h, { now: h[0]!.at + 3 * DAY }); expect(p.kgs, `${n}`).toEqual(n < 4 ? undefined : [14, 9, 9]); expect(p.stuck).toBeUndefined(); }
  });
  it('«Gjør vondt»: tilbake til den gamle vekten, og fire økter før neste forsøk', () => {
    const hurt = past(15, [[14, 8], ...all(9, 17, 2)], 'passe', { pain: true });
    expect(run([hurt, full], { pain: true })).toMatchObject({ kg: 9, rule: 'vondt' });
    const p = run([past(3, all(9, 17)), past(6, all(9, 17)), past(9, all(9, 17)), hurt]); expect(p).toMatchObject({ kg: 9, rule: 'hopp venter' }); expect(p.kgs).toBeUndefined();
  });
  it('stoppet jeg etter det tunge settet, hopper ikke alle settene neste gang', () => expect(run([past(3, [[14, 9]]), full]).kgs).toEqual([14, 14, 9]));
  it('har jeg selv valgt den tyngre vekten i alle settene, gjelder den', () => expect(run([past(3, all(14, 9)), full])).toMatchObject({ kg: 14, amounts: [10, 10, 10] }));
  it('pause og dårlig dagsform gir den gamle vekten, og veien tilbake tas også ett sett om gangen', () => {
    expect(run([one(9), full], { readiness: 'dårlig' })).toMatchObject({ kg: 9 }); expect(run([one(9), full], { readiness: 'dårlig' }).kgs).toBeUndefined();
    expect(run([past(3, all(9, 12), 'lett'), past(33, all(14, 10))]).kgs).toEqual([14, 9, 9]);
  });
  it('to sett, og manualer med fast vekt', () => {
    const two = { sets: 2, min: 8, max: 12 }, hand = { ...place, kettlebells: undefined, hand: { kind: 'fast', list: [{ kg: 5, two: true }, { kg: 10, two: true }] } } as unknown as Location;
    expect(run([past(3, all(5, 17, 2), 'passe', { goal: two })], { goal: two, scale: scaleFor(hand, { id: 'skulderpress', equipment: 'to manualer' }) }).kgs).toEqual([10, 5]);
  });
  it('settene får hver sin vekt, og mitt eget valg følger med', () => {
    const proposal = run([full]), at = (index: number, ...kg: number[]) => suggestSet({ type: 'vekt', scale, proposal, index, current: kg.map((k) => ({ kg: k, completedAt: 1 })) });
    expect([at(0), at(1, 14), at(2, 14, 9)].map((s) => [s.kg, s.reps])).toEqual([[14, 8], [9, 17], [9, 17]]);
    expect(at(1, 9).kg).toBe(9); expect(at(3, 14, 9, 9).kg).toBe(9);
    expect(suggestSet({ type: 'vekt', scale, proposal, index: 1, current: [{ kg: 14, completedAt: 1 }], painAt: 2 }).kg).toBe(9);
    expect(proposalText({ type: 'vekt', equipment: 'kettlebell', perSide: false }, proposal, 3)).toBe('14 kg, 1 × 8 eller flere reps, så 9 kg, 2 × 17 reps');
  });
  it('ulik vekt i settene gir riktige rekorder og grafer, og regnes ikke som stillstand', () => {
    const e = { type: 'vekt' } as Exercise, p = (sessionId: string, at: number, sets: [number, number][]) => ({ sessionId, at, locationId: 'hjemme', volume: 0, sets: sets.map(([kg, reps]) => ({ type: 'arbeid', kg, reps, meters: null, seconds: null }) as SetRow) }) as Point;
    const points = [p('a', 1, all(9, 17)), p('b', 2, [[14, 8], [9, 18], [9, 17]]), p('c', 3, [[14, 9], [14, 8], [9, 17]])];
    expect(recordsIn(e, points, 'b').records.map((r) => [r.kind, r.value, r.kg])).toEqual([['vekt', 14, null], ['reps', 18, 9]]);
    expect(bestsOf(e, points).find((r) => r.kind === 'reps')).toMatchObject({ value: 9, kg: 14 }); expect(changeOf('vekt', points)).toEqual({ amount: 5, unit: 'verdi' });
    expect(standsStill([past(3, all(14, 8)), past(6, all(14, 8)), past(9, [[14, 9], [14, 8], [9, 17]])], 'reps')).toBe(false);
    expect([isSplit(scale, [{ kg: 14 }, { kg: 9 }]), isSplit(scale, [{ kg: 9 }]), isSplit({ step: 5 }, [{ kg: 14 }, { kg: 9 }])]).toEqual([true, false, false]);
  });
});
