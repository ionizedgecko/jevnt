import { describe, expect, it, test } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { EXTRAS, INSTEAD, LONG } from '../data/extras';
import { JOINT_LOAD, JOINTS } from '../data/joints';
import { DEFAULT_MOVES, DEFAULT_ROUNDS, MOVES } from '../data/moves';
import { PROGRAMS } from '../data/programs';
import type { Answers } from '../types';
import { extrasAt, pickExtras, standardExtras } from './extras';
import { cardioThisWeek, easyLeft, strengthRun } from './plan';
import { type BasePlace, type Known, minutesOf, options, placesFor, placeWith, propose, stepsFor, stretchFor } from './setup';
import { better, careTips, gentler, loadOn, muchOn, partOf } from './joints';
import { buildLoads } from './weights';

const bases: BasePlace[] = PROGRAMS.map((p) => ({ id: p.id, rounds: DEFAULT_ROUNDS[p.id] ?? 1, workouts: p.workouts.map((w) => ({ id: w.id, name: w.name, items: w.items, routines: w.routines.map((r) => ({ part: r.part, moves: (DEFAULT_MOVES[w.id]?.[r.part] ?? []).map((id) => MOVES.find((m) => m.id === id)!) })) })) }));
const known: Known = { places: ['uten'], main: 'uten', days: 2, locations: PROGRAMS.map((p) => ({ id: p.id })) };
const plan = (a: Partial<Answers> = {}, k: Partial<Known> = {}) => propose({ mode: 'tilpasset', ...a }, bases, { ...known, ...k });
const ids = (p: ReturnType<typeof plan>, n: number, place = 0) => p.places[place]!.workouts[n]!.rows.map((r) => r.exerciseId);

test('alle øvelser har leddgrad, og alle ledd brukes', () => {
  expect(Object.keys(JOINT_LOAD).sort()).toEqual(EXERCISES.map((e) => e.id).sort());
  for (const j of JOINTS) expect(Object.values(JOINT_LOAD).some((l) => l[j] === 'mye' || l[j] === 'litt'), j).toBe(true);
});
test('uten svar: Uten utstyr, to dager og rolig start, med programmet slik det er', () => {
  const p = plan();
  expect(p).toMatchObject({ main: 'uten', days: 2, start: 'rolig', cardio: 0 });
  expect(p.places.map((x) => x.id)).toEqual(['uten']);
  expect(p.places[0]!.workouts.map((w) => w.rows.map((r) => r.exerciseId))).toEqual(PROGRAMS.find((x) => x.id === 'uten')!.workouts.map((w) => w.items.map((i) => i.exerciseId)));
});
test('rolig start er standard for alle, også vant', () => {
  expect(plan({ experience: 'vant' }).start).toBe('rolig');
  expect(plan({ experience: 'vant', start: 'vanlig' }).start).toBe('vanlig');
});
test('i en app som er i bruk, er «Fortsett der jeg er» standard', () => {
  expect(plan({}, { used: true }).start).toBe('fortsett'); expect(plan({ start: 'rolig' }, { used: true }).start).toBe('rolig');
});
test('utstyr spørres det bare om når «Hjemme» er valgt', () => {
  expect(stepsFor({ mode: 'tilpasset', places: ['uten', 'senter'] })).not.toContain('utstyr'); expect(stepsFor({ mode: 'tilpasset', places: ['hjemme'] })).toContain('utstyr');
});
const byId = (id: string) => EXERCISES.find((e) => e.id === id)!;
describe('ledd', () => {
  it('«litt» gir aldri bytte og tar aldri ut noe', () => {
    for (const places of [['senter'], ['hjemme'], ['uten']]) for (const j of JOINTS) {
      const usual = plan({ places }).places[0]!.workouts, now = plan({ places, joints: [j] }).places[0]!.workouts;
      usual.forEach((w, n) => w.rows.forEach((r) => { if (!muchOn(r.exerciseId, [j]).length) expect(now[n]!.rows.some((x) => x.exerciseId === r.exerciseId), `${places} ${j} ${r.exerciseId}`).toBe(true); }));
    }
  });
  it('vekt byttes aldri til en øvelse uten vekt, og beinpress og brystpress blir stående', () => {
    for (const places of [['senter'], ['hjemme']]) for (const j of JOINTS) for (const w of plan({ places, joints: [j] }).places[0]!.workouts) for (const r of w.rows) if (r.why) expect(byId(r.exerciseId).equipment === 'kropp' && byId(r.from).equipment !== 'kropp', `${j} ${r.from}`).toBe(false);
    expect(ids(plan({ places: ['senter'], joints: ['kne'] }), 0)).toEqual(ids(plan({ places: ['senter'] }), 0));
    expect(ids(plan({ places: ['senter'], joints: ['kne'] }), 1)).toEqual(ids(plan({ places: ['senter'] }), 1));
    expect(ids(plan({ places: ['senter'], joints: ['albue'] }), 0)).toContain('brystpress');
    // De lettere ligger fortsatt under «Bytt», med minst belastning øverst.
    expect(options('beinpress', [], { id: 'senter', answers: { joints: ['kne'] }, loc: { id: 'senter' } }, { all: true })[0]).toBe('kneboy-stol');
  });
  it('markløft byttes helst til en annen med bøy i hoften', () => {
    for (const j of ['rygg', 'fingre'] as const) expect(ids(plan({ places: ['senter'], joints: [j] }), 0)[1], j).toBe('kabel-pull-through');
    expect(ids(plan({ places: ['senter'], avoid: ['rdl-manualer'] }), 0)[1]).toMatch(/rdl-stang|kabel-pull-through/);
  });
  it('ved vondt kommer minst belastning øverst, også uten vekt', () => {
    const l = gentler(byId('brystpress'), ['albue']);
    expect(l.length).toBeGreaterThan(0); expect(l.map((x) => loadOn(x, ['albue']))).toEqual([...l].map((x) => loadOn(x, ['albue'])).sort());
    expect(gentler(byId('beinpress'), ['kne'])).toEqual(['glute-bridge', 'kneboy-stol']);
    expect(gentler(byId('beinpress'), [])).toEqual(['goblet-squat', 'glute-bridge']);
    expect([better('beinpress', 'kneboy-stol', ['kne']), better('utfall-stotte', 'kneboy-stol', ['kne']), better('kneboy-stol', 'glute-bridge-gulv', ['kne'])]).toEqual([false, true, false]);
  });
  it('velger den som belaster minst, og så den nærmeste i vanskelighet', () => {
    const p = plan({ joints: ['kne'] });
    expect(ids(p, 1)[0]).toBe('kneboy-stol');
    expect(ids(p, 0)[1]).toBe('pushup-hoy-benk');
  });
  it('beholder hovedøvelsen når ingen belaster mindre, og tar ut tilleggsøvelsen', () => {
    const p = plan({ places: ['senter'], joints: ['albue'] }), a = p.places[0]!.workouts[0]!;
    expect(ids(p, 0)).toContain('kabelroing');
    expect(ids(p, 0)).not.toContain('nedtrekk');
    expect(a.out.some((t) => t.startsWith('Nedtrekk: belaster albue mye'))).toBe(true);
    expect(loadOn('kabelroing', ['albue'])).toBe(2);
  });
  it('sier hva som kan tilpasses for hvert ledd', () => {
    for (const e of EXERCISES) if (e.equipment === 'kropp') for (const t of careTips(e.id, JOINTS)) expect(t.tip, e.id).not.toMatch(/lettere vekt/);
    for (const e of EXERCISES) for (const t of careTips(e.id, JOINTS)) expect(t.tip.length, `${e.id} ${t.joint}`).toBeGreaterThan(10);
    expect(careTips('beinpress', ['kne'])).toEqual([{ joint: 'kne', grade: 'mye', tip: 'Gå mindre dypt, eller flytt føttene litt høyere på platen.' }]);
    expect(careTips('rdl-manualer', ['fingre', 'rygg']).map((t) => t.tip)).toEqual(['Prøv et tykkere grep eller lettere vekt.', 'Stopp høyere oppe.']);
  });
});
describe('vil ikke ha', () => {
  it('foreslår dem aldri', () => {
    for (const place of ['senter', 'hjemme', 'uten']) for (const no of EXERCISES.map((e) => e.id)) for (const w of plan({ places: [place], avoid: [no], focus: 'rygg', goal: 'armer' }).places[0]!.workouts) expect(w.rows.some((r) => r.exerciseId === no), `${place} ${no}`).toBe(false);
  });
  it('utelater delen og sier det når alt er valgt bort', () => {
    const w = plan({ places: ['senter'], avoid: EXERCISES.filter((e) => e.primary === 'bryst').map((e) => e.id) }).places[0]!.workouts[0]!;
    expect(w.rows.some((r) => partOf(r.exerciseId) === 'Press')).toBe(false);
    expect(w.missing).toEqual(['Press er ikke med. Du har valgt bort øvelsene som passer her, så denne delen av kroppen trenes ikke i økten.']);
  });
});
test('hele kroppen er med, uten samme øvelse to ganger, uansett svar', () => {
  for (const places of [['senter'], ['hjemme'], ['uten']]) for (const joints of [[], ...JOINTS.map((j) => [j]), ['kne', 'skulder', 'fingre']] as Answers['joints'][]) for (const time of [undefined, 30, 60, 90]) for (const focus of [undefined, 'bein', 'sete', 'rygg', 'bryst', 'skuldre', 'mage'] as const) for (const days of [2, 4] as const) {
    for (const w of plan({ places, joints, time, focus, days, goal: 'armer' }).places[0]!.workouts) {
      const list = w.rows.map((r) => r.exerciseId), why = JSON.stringify({ places, joints, time, focus });
      expect(new Set(list).size, why).toBe(list.length);
      expect(w.missing, why).toEqual([]);
      expect(new Set(w.out).size, why).toBe(w.out.length);
      expect(w.rows.every((r) => r.targets.sets >= 2 && r.targets.min <= r.targets.max && r.targets.restSec >= 45), why).toBe(true);
    }
  }
});
describe('mål', () => {
  it('kondisjon gir to økter, litt kondisjon gir én', () => {
    expect(plan({ goal: 'kondisjon' }).notes.at(-1)).toContain('De teller ikke som styrkeøkter'); expect(plan({ cardio: 'litt' }).notes.at(-1)).toContain('Den teller ikke som styrkeøkt.');
    expect(plan({ goal: 'kondisjon', cardio: 'litt' }).cardio).toBe(1);
    expect([plan({ goal: 'kondisjon' }).cardio, plan({ cardio: 'litt' }).cardio, plan({ cardio: 'mer' }).cardio, plan({ goal: 'kondisjon', cardio: 'ingen' }).cardio]).toEqual([2, 1, 2, 0]);
  });
  it('nedtrekk er den siste tilleggsøvelsen som ryker på tid når målet er pull-ups', () => {
    const base = bases.find((b) => b.id === 'senter')!, seen: boolean[] = [];
    for (const time of [75, 70, 65, 60, 55, 50]) { const w = plan({ places: ['senter'], goal: 'armer', time }).places[0]!.workouts[0]!, l = w.rows.map((r) => r.exerciseId); seen.push(l.includes('nedtrekk')); if (l.includes('farmers-carry')) expect(l).toContain('nedtrekk'); expect(minutesOf(w, base, 'styrke')).toBeGreaterThan(30); }
    expect(seen[0]).toBe(true); expect(seen.at(-1)).toBe(false);
    const other = plan({ places: ['senter'], time: 70 }).places[0]!.workouts[0]!.rows.map((r) => r.exerciseId);
    expect(other.includes('nedtrekk') && !other.includes('farmers-carry')).toBe(false);
  });
  it('pull-up-trinnene hjemme krever stang', () => {
    expect(ids(plan({ places: ['hjemme'], goal: 'armer', gear: ['stang', 'manualer', 'pullupstang'] }), 1)).toContain('heng');
    expect(ids(plan({ places: ['hjemme'], goal: 'armer', gear: ['stang', 'manualer'] }), 1)).not.toContain('heng');
    expect(ids(plan({ places: ['hjemme'], gear: ['stang', 'manualer', 'pullupstang'] }), 1)).not.toContain('heng');
  });
});
describe('steder og utstyr', () => {
  it('flere steder får hver sin plan, med de samme hensynene', () => {
    const p = plan({ places: ['senter', 'hjemme'], main: 'hjemme', avoid: ['dead-bug'], gear: ['manualer'] });
    expect(p.main).toBe('hjemme'); expect(p.places.map((x) => x.id)).toEqual(['hjemme', 'senter']);
    for (const pl of p.places) for (const w of pl.workouts) expect(w.rows.some((r) => r.exerciseId === 'dead-bug')).toBe(false);
    expect(ids(p, 0)).not.toContain('rdl-stang'); expect(ids(p, 0, 1)).toContain('beinpress');
  });
  it('hjemme uten vekter bruker programmet uten utstyr, én gang', () => {
    expect(placesFor({ mode: 'tilpasset', places: ['hjemme', 'uten'], main: 'hjemme', gear: ['benk'] }, { main: 'uten' })).toEqual({ ids: ['uten'], main: 'uten', bare: true });
  });
  it('bare kettlebell eller bare strikk gir et eget program hjemme, med alle delene av kroppen', () => {
    for (const [gear, kind] of [['kettlebell', 'kettlebell'], ['strikk', 'strikk']] as const) {
      const p = plan({ places: ['hjemme'], gear: [gear] }).places[0]!;
      expect(p.id).toBe('hjemme');
      for (const w of p.workouts) {
        const used = w.rows.map((r) => EXERCISES.find((e) => e.id === r.exerciseId)!.equipment);
        expect(used.every((q) => q === kind || q === 'kropp')).toBe(true); expect(used.filter((q) => q === kind).length).toBeGreaterThanOrEqual(3);
        expect(w.missing).toEqual([]); expect(new Set(w.rows.map((r) => r.exerciseId)).size).toBe(w.rows.length);
      }
    }
  });
  it('bare en stang gir bare øvelser med stang eller kroppsvekt', () => {
    for (const w of plan({ places: ['hjemme'], gear: ['stang'] }).places[0]!.workouts) for (const r of w.rows) expect(['stang', 'kropp']).toContain(EXERCISES.find((e) => e.id === r.exerciseId)!.equipment);
    expect(plan({ places: ['hjemme'], gear: ['stang', 'manualer'] }).places[0]!.workouts[0]!.spin).toBe(false);
  });
  it('uten svar om utstyr endres ingenting', () => { const loc = { id: 'hjemme', has: { stang: false } }; expect(placeWith({ mode: 'standard' }, loc)).toBe(loc); });
});
test('fire dager gir høyst to sett', () => { for (const w of plan({ places: ['senter'], days: 4 }).places[0]!.workouts) expect(Math.max(...w.rows.map((r) => r.targets.sets))).toBe(2); });
test('fokus kommer etter rolig start, og tar ikke plassen til en hovedøvelse', () => {
  const w = plan({ places: ['senter'], focus: 'rygg' }).places[0]!.workouts[0]!, last = w.rows.at(-1)!;
  expect(last).toMatchObject({ exerciseId: 'roing-bryststotte', afterEasy: true, targets: { sets: 2 } });
});
test('push-up-trinnet mitt beholdes, og nye starter mot høy benk', () => {
  expect(ids(plan({ places: ['hjemme'], goal: 'armer' }, { push: 'pushup-lav-benk' }), 0)).toContain('pushup-lav-benk');
  expect(ids(plan({ experience: 'ny' }), 0)).toContain('pushup-hoy-benk');
  expect(ids(plan({ experience: 'ny' }), 1)).toContain('pushup-vegg');
  expect(ids(plan({ experience: 'ny' }, { push: 'pushup' }), 0)).toContain('pushup');
});
test('tøyingen følger standarden for stedet', () => expect([stretchFor(undefined, 2), stretchFor('vanlig', 2), stretchFor('lang', 1), stretchFor('kort', 2), stretchFor('kort', 1)]).toEqual([null, {}, { rounds: 2 }, { rounds: 1 }, { sec: 20 }]));
test('lang økt: aldri samme øvelse to ganger, og ledd og bortvalgte gjelder', () => {
  const pool = extrasAt(EXTRAS.map((e) => e.exerciseId), EXERCISES, { id: 'senter' }, INSTEAD);
  expect(pickExtras({ chosen: undefined, standard: LONG['senter-b']!, pool, taken: ['roing-bryststotte'], exact: true })).toEqual(['tahev', 'larcurl']);
  const load = (id: string) => muchOn(id, ['kne', 'skulder']).length;
  // Sidehev belaster skulderen mye og viker for en annen for skuldrene. Lårcurl belaster kneet litt og står.
  const std = standardExtras(LONG['senter-a']!, pool, EXERCISES, ['kne', 'skulder']);
  expect(pickExtras({ chosen: undefined, standard: std, pool, taken: [], exact: true, load })).toEqual(['larcurl', 'omvendt-flyes']);
  expect(standardExtras(LONG['senter-a']!, pool, EXERCISES, ['kne'])).toEqual(LONG['senter-a']);
  expect(pickExtras({ chosen: ['sidehev'], standard: LONG['senter-a']!, pool, taken: [], exact: true, load })[0]).toBe('sidehev');
});
test('byttelisten er sortert og uten det som alt er i økten', () => {
  const l = options('beinpress', ['beinpress', 'goblet-squat'], { id: 'senter', answers: {}, loc: { id: 'senter' } }, { all: true });
  expect(l).not.toContain('goblet-squat'); expect(l).toContain('beinspark');
});
test('vanlig start hopper over de rolige øktene, men rolig start på nytt virker', () => {
  expect(easyLeft([], 4, null, true)).toBe(0); expect(easyLeft([], 4, null)).toBe(4); expect(easyLeft([], 4, 5, true)).toBe(4);
});
test('råd ved to styrkedager på rad, og kondisjon denne uka', () => {
  const now = new Date(2030, 4, 16, 12).getTime(), day = 86_400_000, s = (d: number, kind?: 'kondisjon') => ({ startedAt: now - d * day, status: 'fullført' as const, bonus: false, short: false, ...(kind ? { kind } : {}) });
  expect([strengthRun([s(1), s(2)], now), strengthRun([s(1), s(3)], now), strengthRun([s(2), s(3)], now), strengthRun([s(0), s(1), s(2)], now), strengthRun([s(1, 'kondisjon'), s(2)], now)]).toEqual([2, 1, 0, 0, 0]);
  expect(cardioThisWeek([s(1, 'kondisjon'), s(1), s(20, 'kondisjon')], now)).toBe(1);
});
test('mange slags skiver regnes ut raskt', () => {
  const t = performance.now(), l = buildLoads(10, [0.25, 0.5, 1, 1.25, 2, 2.5, 5, 10, 15, 20].map((kg) => ({ kg, count: 20 })), 1);
  expect(l[0]!.kg).toBe(10); expect(l.at(-1)!.kg).toBe(10 + 20 * 57.5); expect(performance.now() - t).toBeLessThan(1500);
});

describe('mer trekk hjemme', () => {
  const home = (a: object) => plan({ places: ['hjemme'], gear: ['manualer'], ...a }).places[0]!.workouts;
  const push = (l: string[]) => l.some((id) => id.startsWith('pushup'));
  it('push-ups byttes til trekk for øvre rygg når målet ikke er push-ups', () => {
    for (const [gear, id] of [[['manualer'], 'skulderbladtrekk'], [['kettlebell'], 'skulderbladtrekk'], [['strikk'], 'dra-fra-hverandre'], [['manualer', 'strikk'], 'dra-fra-hverandre']] as const) for (const w of home({ gear: [...gear] })) {
      const l = w.rows.map((r) => r.exerciseId); expect(l).toContain(id); expect(push(l)).toBe(false); expect(w.rows.find((r) => r.exerciseId === id)!.targets.sets).toBe(2); expect(w.missing).toEqual([]);
    }
  });
  it('er målet push-ups, viker skulderpress i stedet, og roingen kommer før', () => {
    for (const w of home({ goal: 'armer' })) { const l = w.rows.map((r) => r.exerciseId); expect(push(l)).toBe(true); expect(l).not.toContain('skulderpress'); expect(l.indexOf('skulderbladtrekk')).toBeGreaterThan(l.indexOf('enarms-roing')); expect(l.length).toBe(7); }
  });
  it('bortvalgte øvelser gjelder, og finnes ingen trekkøvelse, blir push-ups stående', () => {
    const l = home({ avoid: ['skulderbladtrekk'] })[0]!.rows.map((r) => r.exerciseId); expect(l).not.toContain('skulderbladtrekk'); expect(push(l)).toBe(true);
    expect(home({ gear: ['strikk'], avoid: ['dra-fra-hverandre'] })[0]!.rows.map((r) => r.exerciseId)).toContain('skulderbladtrekk');
  });
  it('senteret og «Uten utstyr» er som før', () => { expect(push(plan({ places: ['uten'] }).places[0]!.workouts[0]!.rows.map((r) => r.exerciseId))).toBe(true); });
});
