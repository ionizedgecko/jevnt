import { describe, expect, it } from 'vitest';
import { PATHS, pathOf, type PathStep } from '../data/paths';
import { EXERCISES } from '../data/exercises';
import { PROGRAMS } from '../data/programs';
import type { Location, PathState, TemplateExercise } from '../types';
import { balanceRounds, blocked, expand, forStep, joinRow, keepSteps, leaveRow, nextStep, notesFor, type PathDay, replay, rowAt, settleBar, shownSteps, spotsIn, stepAt, stepBelow, stepsHere } from './paths';
import type { Proposal } from './progression';

const loc = (id: string, has?: Location['has']) => ({ id, name: id, ...(has ? { has } : {}) }) as unknown as Location;
const senter = loc('senter'), uten = loc('uten'), hjemme = loc('hjemme', { stang: true, manualer: true, pullupstang: true });
const rowsOf = (id: string): TemplateExercise[] => PROGRAMS.find((p) => p.id === id)!.workouts.flatMap((w) => w.items.map((i, order) => ({ ...i, id: `${w.id}-${order}`, workoutId: w.id, order, createdAt: 0, updatedAt: 0 })));
const state = (id: PathState['id'], step: string, x: Partial<PathState> = {}): PathState => ({ id, start: step, startedAt: 0, step, goal: pathOf(id).steps.at(-1)!.key, at: 0, reached: {}, ...x });
const sets = (...n: number[]) => n.map((amount) => ({ amount, kg: null }));
const day = (at: number, x: Partial<PathDay> = {}): PathDay => ({ at, now: [], next: [], planned: 2, form: 'god', ...x });
const plank = pathOf('planke'), kne = stepAt(plank, 'kne')!, t20 = stepAt(plank, '20')!, on = { at: 0, startedAt: 0 };

it('har riktige trinn, og alle øvelsene finnes', () => {
  expect(PATHS.map((p) => p.steps.length)).toEqual([5, 8, 6, 4, 6, 4, 5, 5, 6, 4]);
  for (const p of PATHS) { expect(new Set(p.steps.map((s) => s.key)).size).toBe(p.steps.length); for (const s of p.steps) if (s.exerciseId) expect(EXERCISES.some((e) => e.id === s.exerciseId), s.exerciseId).toBe(true); }
  expect(pathOf('planke').steps.at(-1)!.goal).toBe(60); expect(pathOf('gange').steps.map((s) => s.goal)).toEqual([5, 10, 15, 20, 25, 30]);
  expect(stepAt(pathOf('pullup'), 'senkefase')).toMatchObject({ goal: 5, targets: { sets: 2 } });
});

describe('klar for neste trinn', () => {
  it('krever målet i alle settene to økter på rad', () => {
    expect(replay(kne, null, on, [day(1, { now: sets(30, 30) })])).toMatchObject({ run: 1, up: false, reachedAt: null });
    expect(replay(kne, null, on, [day(1, { now: sets(30, 30) }), day(2, { now: sets(30, 31) })])).toMatchObject({ up: true, reachedAt: 2 });
    for (const miss of [sets(30, 25), sets(30)]) expect(replay(kne, null, on, [day(1, { now: sets(30, 30) }), day(2, { now: miss }), day(3, { now: sets(30, 30) })]).up).toBe(false);
  });
  it('«Tungt», «Gjør vondt» og rolig start teller ikke, og en kort økt eller dårlig dag bryter ikke rekken', () => {
    const ok = (at: number, x = {}) => day(at, { now: sets(30, 30), ...x });
    for (const x of [{ tungt: true }, { vondt: true }, { rolig: true }]) expect(replay(kne, null, on, [ok(1), ok(2, x)]).up).toBe(false);
    for (const x of [{ kort: true }, { form: 'dårlig' as const }]) { expect(replay(kne, null, on, [ok(1), ok(2, x)]).run).toBe(1); expect(replay(kne, null, on, [ok(1), ok(2, x), ok(3)]).up).toBe(true); }
  });
  it('spør igjen tidligst etter fire økter når jeg sier «Ikke ennå»', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => day(i + 1, { now: sets(30, 30) }));
    expect(replay(kne, null, { ...on, laterAt: 2.5 }, many(5)).up).toBe(false); expect(replay(kne, null, { ...on, laterAt: 2.5 }, many(6)).up).toBe(true);
  });
  it('én push-up er nok, og pull-up krever lite hjelp', () => {
    const push = stepAt(pathOf('pushup'), 'pushup')!, assist = stepAt(pathOf('pullup'), 'assistert-pullup')!, kg = (n: number, r = 6) => [1, 2, 3].map(() => ({ amount: r, kg: n }));
    expect(replay(push, null, on, [day(1, { now: sets(1) })]).reachedAt).toBe(1);
    expect(replay(assist, null, on, [day(1, { now: kg(20), planned: 3 }), day(2, { now: kg(20), planned: 3 })]).up).toBe(false);
    expect(replay(assist, null, on, [day(1, { now: kg(15), planned: 3 }), day(2, { now: kg(10), planned: 3 })]).up).toBe(true);
  });
});

it('foreslår lettere trinn ved vondt, og ved tungt under målet, men bare etter at jeg begynte', () => {
  expect(replay(kne, null, on, [day(1, { now: sets(30, 20), vondt: true })]).down).toBe('vondt'); expect(replay(kne, null, on, [day(1, { now: sets(10, 10), tungt: true })]).down).toBe('tungt');
  expect(replay(kne, null, on, [day(1, { now: sets(20, 20), tungt: true })]).down).toBeNull(); expect(replay(kne, null, { at: 0, startedAt: 5 }, [day(1, { now: sets(20), vondt: true })]).down).toBeNull();
  expect(replay(kne, null, { ...on, laterAt: 2 }, [day(1, { now: sets(20), vondt: true })]).down).toBeNull();
});

describe('nytt trinn', () => {
  const s = { ...on, tryAt: 10 };
  it('starter i ett sett, og får ett til hver gang det går bra', () => {
    expect(replay(kne, t20, s, []).tries).toBe(1);
    expect(replay(kne, t20, s, [day(11, { next: sets(12), now: sets(30) })]).tries).toBe(2);
    expect(replay(kne, t20, s, [day(11, { next: sets(12) }), day(12, { next: sets(12, 12) })])).toMatchObject({ done: true });
    expect(replay(kne, t20, s, [day(11, { next: sets(8) })])).toMatchObject({ tries: 1, back: null });
  });
  it('går tilbake når det blir for tungt eller gjør vondt', () => {
    for (const x of [{ next: sets(4) }, { next: sets(12), tungt: true }]) expect(replay(kne, t20, s, [day(11, x)]).back).toBe('tungt');
    expect(replay(kne, t20, s, [day(11, { next: sets(12), vondt: true })]).back).toBe('vondt');
  });
  it('deler settene, så økten ikke blir lengre', () => {
    const r = joinRow(rowsOf('uten').find((x) => x.exerciseId === 'dead-bug')!, { id: 'planke', step: 'kne' }, uten), st = [state('planke', 'kne', { tryAt: 1, next: '20' })];
    const e = expand([r], st, { planke: 1 }, false);
    expect(e.map((x) => [x.exerciseId, x.sets, x.on?.trying])).toEqual([['planke', 1, true], ['planke-kne', 1, undefined]]);
    expect(expand([r], st, { planke: 2 }, false).map((x) => x.exerciseId)).toEqual(['planke']); expect(expand([r], st, { planke: 1 }, true).map((x) => x.exerciseId)).toEqual(['planke-kne']);
  });
  it('samme øvelse på begge trinn blir én rad', () => {
    const r = { ...joinRow(rowsOf('uten').find((x) => x.exerciseId === 'dead-bug')!, { id: 'planke', step: '20' }, uten) };
    const e = expand([r], [state('planke', '20', { tryAt: 1, next: '40' })], { planke: 1 }, false);
    expect(e).toHaveLength(1); expect(e[0]!.on).toMatchObject({ step: '20', next: '40', tries: 1 });
    const p = { kg: null, amounts: [20, 20], rule: 'behold', reason: '' } as unknown as Proposal;
    expect(forStep(p, e[0]!.on, null).amounts).toEqual([25, 20]);
  });
});

it('forslaget går aldri over målet på trinnet, og foreslår verken tempo eller variant', () => {
  const p = { kg: null, amounts: [65, 65], rule: 'variant', reason: '', variant: true, stuck: true } as unknown as Proposal, out = forStep(p, { id: 'planke', step: '60' }, null);
  expect(out.amounts).toEqual([60, 60]); expect(out.variant).toBeUndefined(); expect(out.stuck).toBeUndefined(); expect(forStep(p, undefined, null)).toBe(p);
});

describe('programmet', () => {
  it('pull-up hjemme tar plassen til skulderpress i økt B, ikke roingen', () => {
    const rows = rowsOf('hjemme'), p = pathOf('pullup'), spots = spotsIn(p, stepAt(p, 'heng')!, rows);
    expect(spots.map((s) => [s.workoutId, s.row.exerciseId])).toEqual([['hjemme-b', 'skulderpress']]);
    const mine = joinRow(spots[0]!.row, { id: 'pullup', step: 'heng' }, hjemme); expect(mine).toMatchObject({ exerciseId: 'heng', path: 'pullup', was: { exerciseId: 'skulderpress' } });
    expect(leaveRow(mine)).toEqual(spots[0]!.row);
  });
  it('push-ups som alt er med, endres ikke, og beholdes når veien avsluttes', () => {
    for (const r of [...rowsOf('hjemme'), ...rowsOf('uten')].filter((x) => x.exerciseId === 'pushup-knestaende' || x.slow)) {
      const { path, was, ...rest } = joinRow(r, { id: 'pushup', step: 'pushup-knestaende' }, r.workoutId.startsWith('uten') ? uten : hjemme);
      expect(path).toBe('pushup'); expect(was).toBeDefined(); expect(rest).toEqual(r); expect(leaveRow({ ...rest, path, was })).toEqual(r);
    }
  });
  it('raden følger trinnet, også den i rolig tempo', () => {
    const slow = joinRow(rowsOf('uten').find((r) => r.slow)!, { id: 'pushup', step: 'pushup-knestaende' }, uten);
    expect(rowAt(slow, { id: 'pushup', step: 'pushup-lav-benk' }, uten).exerciseId).toBe('pushup-knestaende');
  });
  it('trinn uten utstyr på stedet vises ikke', () => {
    expect(stepsHere(pathOf('pullup'), uten)).toEqual([]); expect(stepsHere(pathOf('pullup'), senter).map((s) => s.key)).toEqual(['nedtrekk', 'assistert-pullup', 'heng', 'skulderblad-heng', 'senkefase', 'pullup']);
    expect(stepsHere(pathOf('pullup'), hjemme).map((s) => s.key)).toEqual(['heng', 'skulderblad-heng', 'senkefase', 'pullup']);
  });
  it('senteret har stang til jeg sier noe annet, og uten den fortsetter veien med mindre hjelp', () => {
    const p = pathOf('pullup'), uten = { ...senter, noBar: true } as Location, s = { step: 'assistert-pullup', goal: 'pullup' };
    expect(nextStep(p, s, senter)?.key).toBe('heng'); expect(nextStep(p, s, uten)?.key).toBe('assistert-10'); expect(nextStep(p, { ...s, step: 'assistert-10' }, uten)?.key).toBe('assistert-5'); expect(nextStep(p, { ...s, step: 'assistert-5' }, uten)).toBeUndefined();
    expect(shownSteps(p, [senter, hjemme])).toHaveLength(6); expect(shownSteps(p, [uten, hjemme])).toHaveLength(8);
    expect(settleBar(state('pullup', 'heng', { tryAt: 3, next: 'skulderblad-heng' }), [uten])).toMatchObject({ step: 'assistert-10', tryAt: null, goal: 'pullup' }); expect(settleBar(state('pullup', 'assistert-pullup', { tryAt: 3, next: 'heng' }), [uten])).toMatchObject({ step: 'assistert-pullup', tryAt: null });
    expect(settleBar(state('pullup', 'assistert-5'), [senter]).step).toBe('assistert-pullup'); const home = state('pullup', 'heng'); expect(settleBar(home, [uten, hjemme])).toBe(home); expect(settleBar(home, [senter])).toBe(home);
    const r = joinRow(rowsOf('senter').find((x) => x.exerciseId === 'assistert-pullup')!, { id: 'pullup', step: 'heng' }, senter); expect(r.exerciseId).toBe('heng'); expect(rowAt(r, { id: 'pullup', step: 'heng' }, uten)).toMatchObject({ exerciseId: 'assistert-pullup', min: 6, max: 10 });
  });
  it('hjemme kreves egen stang', () => { expect(stepsHere(pathOf('pullup'), loc('hjemme', { pullupstang: false })).filter((s) => s.bar)).toEqual([]); });
  it('neste trinn stopper på målet, og hopper over det jeg ikke vil ha', () => {
    expect(nextStep(plank, { step: 'hoy', goal: '60' }, uten, ['planke-lav'])?.key).toBe('kne'); expect(nextStep(plank, { step: 'kne', goal: 'kne' }, uten)).toBeUndefined();
    expect(stepBelow(plank, 'hoy', uten)).toBeUndefined(); expect(stepBelow(plank, 'kne', uten, ['planke-lav'])?.key).toBe('hoy');
  });
  it('tre veier, og én for hver del av kroppen', () => {
    const list = [state('pushup', 'pushup'), state('stol', 'hoy')];
    expect(blocked('gulv', list)).toContain('samme del av kroppen'); expect(blocked('planke', list)).toBeNull(); expect(blocked('gange', [...list, state('planke', 'hoy')])).toContain('Avslutt en av dem'); expect(blocked('gulv', list.map((s) => ({ ...s, ended: true })))).toBeNull();
  });
});

it('trinnet er med i økter med 3 og 5 øvelser, uten at de blir mye lengre', () => {
  const all = rowsOf('uten').filter((r) => r.workoutId === 'uten-a').map((r) => (r.exerciseId === 'dead-bug' ? joinRow(r, { id: 'planke', step: 'hoy' }, uten) : r.exerciseId === 'kneboy-stol' ? joinRow(r, { id: 'stol', step: 'mest' }, uten) : r)), st = [state('planke', 'hoy'), state('stol', 'mest')];
  const three = keepSteps(all.slice(0, 3), all, st), five = keepSteps(all.slice(0, 5), all, st);
  expect(three.map((r) => r.exerciseId)).toEqual(['stol-mest-ett', 'pushup-knestaende', 'glute-bridge-gulv', 'planke-hoy']); expect(five).toHaveLength(5); expect(five.some((r) => r.exerciseId === 'planke-hoy')).toBe(true);
  expect(keepSteps(all.slice(1, 3), all, [])).toEqual(all.slice(1, 3));
});

it('skriver rolige linjer etter økten', () => {
  const at = (x: Partial<ReturnType<typeof replay>>) => ({ run: 0, reachedAt: null, up: false, down: null, tries: 0, done: false, back: null, ...x });
  expect(notesFor(plank, kne, undefined, at({}), at({ reachedAt: 3 }), false)).toEqual(['Du klarte planke på knærne i 30 sekunder.']); expect(notesFor(plank, kne, undefined, at({}), at({ reachedAt: 3 }), true)).toEqual([]);
  expect(notesFor(plank, kne, t20, at({ tries: 1 }), at({ tries: 2 }), true)[0]).toBe('Det gikk bra. Neste gang blir det to sett på det nye trinnet.');
  const text = JSON.stringify([notesFor(plank, kne, t20, at({ tries: 1 }), at({ back: 'tungt' }), true), PATHS.map((p) => [p.name, p.note, p.steps.map((s: PathStep) => s.did)])]); expect(text).not.toMatch(/mislyk|tapt|dessverre/i);
});

it('balansen prøver nytt trinn i første runde', () => {
  expect(balanceRounds({ step: 'finger' }).map((s) => s.key)).toEqual(['finger', 'finger']); expect(balanceRounds({ step: 'finger', next: '10', tries: 1 }).map((s) => s.key)).toEqual(['10', 'finger']);
});
