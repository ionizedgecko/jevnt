import { describe, expect, it } from 'vitest';
import { PROGRAMS } from '../data/programs';
import { easyBars, easyLeftOf, periodPosition } from './plan';
import { exercisesDone, namesText, pickSize, sizeNow, skippedOften, smaller, type Turn } from './size';

const rows = (id: string) => PROGRAMS.flatMap((p) => p.workouts).find((w) => w.id === id)!.items;
const ids = (id: string, size: 'liten' | 'middels' | 'full') => pickSize(rows(id), size).map((r) => r.exerciseId);

describe('øvelsene i hver størrelse', () => {
  const liten: Record<string, string[]> = {
    'senter-a': ['beinpress', 'brystpress', 'kabelroing'], 'senter-b': ['goblet-squat', 'manualpress', 'assistert-pullup'],
    'hjemme-a': ['rdl-stang', 'floor-press', 'enarms-roing'], 'hjemme-b': ['goblet-squat', 'enarms-roing', 'floor-press'],
    'uten-a': ['kneboy-stol', 'pushup-knestaende', 'skulderbladtrekk'], 'uten-b': ['utfall-stotte', 'pushup-hoy-benk', 'handkle-roing'],
  };
  const middels: Record<string, string[]> = {
    'senter-a': ['beinpress', 'rdl-manualer', 'brystpress', 'kabelroing', 'farmers-carry'], 'senter-b': ['goblet-squat', 'hip-thrust', 'manualpress', 'assistert-pullup', 'pallof'],
    'hjemme-a': ['rdl-stang', 'floor-press', 'enarms-roing', 'skulderpress', 'dead-bug'], 'hjemme-b': ['goblet-squat', 'glute-bridge-stang', 'enarms-roing', 'floor-press', 'dead-bug'],
    'uten-a': ['kneboy-stol', 'pushup-knestaende', 'glute-bridge-gulv', 'skulderbladtrekk', 'dead-bug'], 'uten-b': ['utfall-stotte', 'pushup-hoy-benk', 'glute-bridge-ett-bein', 'handkle-roing', 'sideplanke-kne'],
  };
  for (const id of Object.keys(liten)) it(id, () => { expect(ids(id, 'liten')).toEqual(liten[id]); expect(ids(id, 'middels')).toEqual(middels[id]); expect(ids(id, 'full')).toEqual(rows(id).map((r) => r.exerciseId)); });
  it('mine egne bytter følger med', () => {
    const mine = rows('senter-a').map((r) => (r.exerciseId === 'brystpress' ? { ...r, exerciseId: 'manualpress' } : r));
    expect(pickSize(mine, 'liten').map((r) => r.exerciseId)).toEqual(['beinpress', 'manualpress', 'kabelroing']);
  });
  it('mangler en del av kroppen, blir det likevel tre øvelser', () => {
    expect(pickSize(rows('senter-a').filter((r) => r.exerciseId !== 'brystpress'), 'liten')).toHaveLength(3);
    expect(pickSize(rows('senter-a').slice(0, 2), 'liten')).toHaveLength(2);
  });
  it('ekstra fokus er bare med i Middels og Full', () => {
    const focus = [...rows('senter-a'), { ...rows('senter-b')[5]!, exerciseId: 'sidehev', afterEasy: true }];
    expect(pickSize(focus, 'liten').some((r) => r.exerciseId === 'sidehev')).toBe(false);
    expect(pickSize(focus, 'middels').some((r) => r.exerciseId === 'sidehev')).toBe(true);
  });
});

it('bare i dag går foran, og Full gjelder når ingenting er valgt', () => {
  expect(sizeNow({}, '2027-01-04')).toBe('full');
  expect(sizeNow({ size: 'liten', sizeToday: { size: 'full', date: '2027-01-04' } }, '2027-01-04')).toBe('full');
  expect(sizeNow({ size: 'liten', sizeToday: { size: 'full', date: '2027-01-04' } }, '2027-01-05')).toBe('liten');
  expect([smaller('full'), smaller('middels'), smaller('liten')]).toEqual(['middels', 'liten', null]);
});

describe('rolig start', () => {
  const s = (n: number, few?: boolean) => ({ startedAt: n, status: 'fullført' as const, bonus: false, short: false, ...(few === undefined ? {} : { few }) });
  it('går bare videre når minst tre øvelser er gjort, mens perioden går videre uansett', () => {
    const list = [s(1), s(2, true), s(3, false)];
    expect(easyLeftOf(list, { easySessions: 4 })).toBe(2);
    expect(periodPosition(list, 16)).toBe(4);
    expect(easyBars(list, { easySessions: 4 })).toBe(5);
  });
  it('øvelser telles med minst ett arbeidssett', () => {
    const exs = [{ id: 'a', exerciseId: 'x' }, { id: 'b', exerciseId: 'y' }, { id: 'c', exerciseId: 'z', path: { trying: true } }];
    expect(exercisesDone(exs, [{ sessionExerciseId: 'a', type: 'arbeid' }, { sessionExerciseId: 'b', type: 'oppvarming' }, { sessionExerciseId: 'c', type: 'arbeid' }])).toBe(1);
  });
});

describe('tre hopp på rad', () => {
  const t = (exerciseId: string, done = false, excused = false): Turn => ({ exerciseId, done, excused });
  it('spør etter tre, men ikke etter to eller når den er gjort imellom', () => {
    expect(skippedOften(['a'], [t('a'), t('a'), t('a')])).toEqual(['a']);
    expect(skippedOften(['a'], [t('a'), t('a')])).toEqual([]);
    expect(skippedOften(['a'], [t('a'), t('a', true), t('a')])).toEqual([]);
  });
  it('vondt og dårlige dager regnes ikke med, og et svar gjelder for godt', () => {
    expect(skippedOften(['a'], [t('a'), t('a', false, true), t('a')])).toEqual([]);
    expect(skippedOften(['a'], [t('a'), t('a', false, true), t('a'), t('a')])).toEqual(['a']);
    expect(skippedOften(['a', 'b'], ['a', 'b'].flatMap((x) => [t(x), t(x), t(x)]), { a: 1 })).toEqual(['b']);
  });
});

it('navnene blir en setning', () => expect(namesText(['Beinpress', 'Brystpress', 'Roing'])).toBe('Beinpress, brystpress og roing'));
