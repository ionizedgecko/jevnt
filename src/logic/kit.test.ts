import { describe, expect, it } from 'vitest';
import type { Dumbbells } from '../types';
import { formOf, readKit } from './kit';
import { loadsFor, roundDown, scaleFor } from './weights';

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
