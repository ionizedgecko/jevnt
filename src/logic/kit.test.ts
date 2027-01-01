import { describe, expect, it } from 'vitest';
import type { Dumbbells } from '../types';
import { location } from '../db/seed';
import { PROGRAMS } from '../data/programs';
import { formOf, HOME_GEAR, NOTHING, readKit } from './kit';
import { equipmentAt, hasGear } from './place';
import { isFree, loadsFor, roundDown, scaleFor, setupFor } from './weights';

const empty = { barbell: null, dumbbells: null };
const form = (p = {}) => ({ ...formOf(empty, false), ...p });
describe('utstyr hjemme', () => {
  it('leser stang og manualer med komma', () => {
    const k = readKit(form({ bar: '8', collars: '0,5', barPlates: [{ kg: '5', count: '4' }, { kg: '2,5', count: '2' }, { kg: '', count: '' }], handle: '2', plates: [{ kg: '1,5', count: '8' }] }), empty);
    expect(k.errors).toEqual([]);
    expect(k.barbell).toEqual({ bar: 8, collars: 0.5, plates: [{ kg: 5, count: 4 }, { kg: 2.5, count: 2 }] });
    expect(k.dumbbells).toEqual({ handle: 2, plates: [{ kg: 1.5, count: 8 }], singleConfirmed: false, singleUnconfirmedMax: 8 });
    const loc = { id: 'hjemme', steps: {}, ...k };
    expect(loadsFor(loc, 'stang')!.map((l) => l.kg)).toEqual([8.5, 13.5, 18.5, 23.5, 28.5, 33.5]);
    // Et gammelt forslag rundes ned til en vekt som kan bygges.
    expect(roundDown(scaleFor(loc, { id: 'floor-press', equipment: 'to manualer' }), 7.5)).toBe(5);
  });
  it('det som ligger der, kommer uendret tilbake', () => {
    const dumbbells: Dumbbells = { handle: 2, plates: [{ kg: 1, count: 4 }, { kg: 2, count: 4 }], singleConfirmed: false, singleUnconfirmedMax: 7 }, old = { barbell: { bar: 7.5, collars: 0.4, plates: [{ kg: 5, count: 2 }] }, dumbbells };
    const k = readKit(formOf(old, false), old);
    expect(k.barbell).toEqual(old.barbell); expect(k.dumbbells!.singleUnconfirmedMax).toBe(7);
    expect(loadsFor(k, 'to manualer')).toEqual(loadsFor(old, 'to manualer'));
  });
  it('utstyr som slås av, beholder tallene', () => {
    const old = { barbell: { bar: 9, collars: 0, plates: [] }, dumbbells: null }, f = formOf(old, false);
    expect(readKit({ ...f, bar: '', has: { ...f.has, stang: false } }, old).barbell).toEqual(old.barbell);
  });
  it('ett håndtak gir ingen vekter for to manualer', () => { const k = readKit(form({ count: 1, handle: '2', plates: [{ kg: '1', count: '4' }] }), empty); expect(loadsFor(k, 'to manualer')).toBeNull(); });
  it('like skiver slås sammen, og feil forklares', () => {
    expect(readKit(form({ bar: '10', barPlates: [{ kg: '5', count: '2' }, { kg: '5,0', count: '2' }] }), empty).barbell!.plates).toEqual([{ kg: 5, count: 4 }]);
    for (const bad of [{ bar: 'x' }, { bar: '0' }, { bar: '10', barPlates: [{ kg: '5', count: '' }] }, { bar: '10', barPlates: [{ kg: '5', count: '1,5' }] }, { barPlates: [{ kg: '5', count: '2' }] }, { handle: '99' }, { plates: [{ kg: '-1', count: '2' }], handle: '2' }]) expect(readKit(form(bad), empty).errors, JSON.stringify(bad)).toHaveLength(1);
  });
});

const kit = (p: Partial<ReturnType<typeof formOf>>) => readKit({ ...formOf({ ...empty, has: NOTHING }, false), has: { ...NOTHING, manualer: true, kettlebell: true, strikk: true }, ...p }, empty);
const kgs = (k: Parameters<typeof loadsFor>[0], q: 'en manual' | 'to manualer' | 'kettlebell') => loadsFor(k, q)?.map((l) => l.kg) ?? null;
describe('flere slags utstyr', () => {
  it('fast vekt: bare vektene som finnes, og to manualer bare når det er to av dem', () => {
    const k = kit({ kind: 'fast', fixed: [{ kg: '6', two: true }, { kg: '11', two: false }, { kg: '3,5', two: true }, { kg: '', two: true }] });
    expect(k.errors).toEqual([]); expect(kgs(k, 'to manualer')).toEqual([3.5, 6]); expect(kgs(k, 'en manual')).toEqual([3.5, 6, 11]);
    expect(setupFor({ id: 'hjemme', steps: {}, ...k }, { id: 'goblet-squat', equipment: 'en manual' }, 6)).toBeNull();
  });
  it('bare én av hver: øvelser med to manualer passer ikke', () => {
    const k = kit({ kind: 'fast', fixed: [{ kg: '9', two: false }] });
    expect(equipmentAt({ id: 'hjemme', has: { ...NOTHING, manualer: true }, ...k })).toEqual(['en manual', 'kropp']);
  });
  it('justerbare: fra laveste til høyeste, også når siste trinn ikke går opp', () => {
    expect(kgs(kit({ kind: 'justerbar', min: '3', max: '10', step: '2' }), 'to manualer')).toEqual([3, 5, 7, 9, 10]);
    expect(kgs(kit({ kind: 'justerbar', count: 1, min: '3', max: '5', step: '1' }), 'to manualer')).toBeNull();
    for (const bad of [{ min: '5', max: '3', step: '1' }, { min: '3', max: '', step: '1' }, { min: '3', max: '9', step: '0' }]) expect(kit({ kind: 'justerbar', ...bad }).errors).toHaveLength(1);
  });
  it('kettlebell og strikk', () => {
    const k = kit({ bells: ['14', '9', '9', ''], bands: ['tung', 'lett'] });
    expect(kgs(k, 'kettlebell')).toEqual([9, 14]); expect(k.bands).toEqual(['lett', 'tung']); expect(kit({ bells: ['x'] }).errors).toHaveLength(1);
  });
  it('detaljene kan hoppes over, og da finnes det ingen vekter å foreslå', () => {
    for (const kind of ['skiver', 'fast', 'justerbar'] as const) { const k = kit({ kind }); expect(k.errors).toEqual([]); expect(isFree(scaleFor({ id: 'hjemme', steps: {}, ...k }, { id: 'goblet-squat', equipment: 'en manual' }))).toBe(true); }
    expect(isFree(scaleFor({ id: 'senter', steps: {}, ...empty }, { id: 'goblet-squat', equipment: 'en manual' }))).toBe(false);
  });
  it('skjemaet viser det som er lagret', () => {
    const has = { ...NOTHING, manualer: true, kettlebell: true, strikk: true };
    for (const p of [{ kind: 'fast' as const, fixed: [{ kg: '6', two: true }] }, { kind: 'justerbar' as const, count: 1 as const, min: '3', max: '9', step: '2' }, { bells: ['9'], bands: ['lett' as const] }]) { const k = kit(p); expect(readKit(formOf({ ...k, has }, false), k)).toEqual(k); }
  });
  it('benk må være huket av når jeg har svart, men ikke før', () => {
    expect(hasGear('manualpress', { id: 'hjemme', has: NOTHING })).toBe(false); expect(hasGear('manualpress', { id: 'hjemme', has: { ...NOTHING, justerbar: true } })).toBe(true);
    expect(hasGear('manualpress', { id: 'hjemme' })).toBe(true); expect(hasGear('manualpress', { id: 'senter' })).toBe(true);
  });
});

it('en ny installasjon er tom', () => {
  for (const id of ['senter', 'hjemme', 'uten']) expect(location(id, id)).toMatchObject({ barbell: null, dumbbells: null, references: {} });
  const home = location('hjemme', 'Hjemme');
  for (const k of ['hand', 'kettlebells', 'bands', 'band', 'kitSeen', 'bars'] as const) expect(home[k]).toBeUndefined();
  expect(home.steps).toEqual({}); expect(Object.values(home.has!).some(Boolean)).toBe(false); expect(Object.keys(home.has!)).toEqual(HOME_GEAR);
  expect(equipmentAt(home)).toEqual(['kropp']);
  expect(formOf(home, false)).toMatchObject({ has: NOTHING, bar: '', collars: '', barPlates: [], handle: '', plates: [], fixed: [], min: '', max: '', step: '', bells: [], bands: [] });
  expect(JSON.stringify(PROGRAMS)).not.toContain('"kg"');
});
it('utstyr fra før listen ble utvidet, er helt likt etter åpne og lagre', () => {
  const old = { barbell: { bar: 9, collars: 0.3, plates: [{ kg: 4, count: 4 }] }, dumbbells: { handle: 1.5, plates: [{ kg: 1, count: 8 }], singleConfirmed: true, singleUnconfirmedMax: 5.5 } };
  const { errors, ...k } = readKit(formOf(old, false), old);
  expect(errors).toEqual([]); expect(k).toEqual(old); expect(Object.keys(k)).toEqual(Object.keys(old));
  expect(equipmentAt({ id: 'hjemme', ...old })).toEqual(['en manual', 'to manualer', 'stang', 'kropp']);
});
