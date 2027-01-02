import { describe, expect, it } from 'vitest';
import type { HoldRun } from '../types';
import { heldSec, readySec, resumeHold, startHold, stopHold, tickHold } from './hold';

const plank = { ex: 'e', exerciseId: 'planke', slot: 0, goal: 30, sides: false }, leg = { ...plank, exerciseId: 'ett-bein', goal: 20, sides: true };
/** Lar klokken gå til `to`, og samler signalene. */
function play(r: HoldRun, to: number, from = 0) {
  const signals: [number, string][] = []; let run: HoldRun | null = r;
  for (let t = from; t <= to && run; t += 200) { const c = tickHold(run, t); if (c) { run = c.run; if (c.signal) signals.push([t, c.signal]); } }
  return { run, signals };
}

describe('klokken på øvelser med tid', () => {
  it('gir tid til å komme på plass, og teller så mot målet', () => {
    const r = startHold(plank, 0); expect(readySec(r, 0)).toBe(5); expect(readySec(startHold(plank, 0, 10), 1000)).toBe(9); expect(heldSec(r, 3000)).toBe(0);
    const { run, signals } = play(r, 35000); expect(signals).toEqual([[5000, 'start'], [35000, 'mål']]); expect(heldSec(run!, 37500)).toBe(32);
  });
  it('kan stoppes når som helst, og gir tiden', () => {
    const { run } = play(startHold(plank, 0), 17400); expect(stopHold(run!, 17400)).toMatchObject({ stage: 'ferdig', sec: 12 }); expect(stopHold(startHold(plank, 0), 2000)).toBeNull();
  });
  it('planke stopper på 60 sekunder, også med et høyere mål', () => {
    for (const goal of [30, 60, 90]) expect(play(startHold({ ...plank, goal }, 0), 90000).run).toMatchObject({ stage: 'ferdig', sec: 60 });
    expect(play(startHold({ ...plank, exerciseId: 'sideplanke-kne', goal: 90, sides: true }, 0), 180000).run).toMatchObject({ sec: 60 });
  });
  it('tar den andre siden etter 10 sekunder, med samme mål', () => {
    const { run, signals } = play(startHold(leg, 0), 60000); expect(signals).toEqual([[5000, 'start'], [25000, 'mål'], [35000, 'start'], [55000, 'mål']]); expect(run).toMatchObject({ stage: 'ferdig', sec: 20 });
  });
  it('den korteste siden lagres, og jeg kan la være å ta den andre', () => {
    const one = stopHold(play(startHold(leg, 0), 17000).run!, 17000)!; expect(one).toMatchObject({ side: 1, stage: 'klar', first: 12 }); expect(stopHold(one, 18000)).toMatchObject({ stage: 'ferdig', sec: 12 });
    expect(stopHold(play(one, 35000, 17000).run!, 35000)).toMatchObject({ sec: 8 });
  });
  it('tiden er riktig etter at appen har vært i bakgrunnen', () => {
    const r = tickHold(startHold(plank, 0), 20000)!; expect(r.signal).toBeUndefined(); expect(heldSec(r.run!, 20000)).toBe(15);
    const side = tickHold({ ...startHold(leg, 0), stage: 'aktiv' }, 300000)!; expect(side.signal).toBeUndefined(); expect(side.run).toMatchObject({ side: 1, stage: 'klar', at: null, first: 20 }); expect(tickHold(side.run!, 400000)).toBeNull(); expect(readySec(resumeHold(side.run!, 400000), 400000)).toBe(10);
  });
});
