import { describe, expect, it } from 'vitest';
import { figureSvg, joints, topOf, type Pose } from '../logic/figure';
import { DRAWINGS, TEXT_ONLY } from './drawings';
import { EXERCISES } from './exercises';
import { GUIDES } from './guides';
import { MOVES, TRAPPER } from './moves';

const ids = [...EXERCISES, ...MOVES, TRAPPER].map((x) => x.id).sort();
describe('tegninger og forklaringer', () => {
  it('finnes for hver øvelse, og ingen er til overs', () => {
    expect([...Object.keys(DRAWINGS), ...TEXT_ONLY].sort()).toEqual(ids);
    expect(Object.keys(GUIDES).sort()).toEqual(ids);
  });
  it('har 3–5 steg og én vanlig feil, og sier hvilke muskler oppvarming og tøying gjelder', () => {
    for (const [id, x] of Object.entries(GUIDES)) {
      expect(x.steps.length, id).toBeGreaterThanOrEqual(3); expect(x.steps.length, id).toBeLessThanOrEqual(5);
      expect(x.mistake, id).toBeTruthy();
    }
    for (const x of Object.values(GUIDES)) if (x.muscles) expect(x.muscles).toMatch(/^[A-ZÆØÅ][^A-ZÆØÅ]*$/), expect(x.muscles).not.toContain(' og ');
    for (const m of MOVES) expect(GUIDES[m.id]!.muscles, m.id).toBeTruthy();
  });
  it('holder kroppen over gulvet og innenfor bildet', () => {
    for (const [id, d] of Object.entries(DRAWINGS)) for (const p of [d.first?.pose ?? d.a, d.a, d.b] as Pose[]) {
      if (p.view === 'ovenfra' || p.view === 'hånd') continue;
      for (const [part, [x, y]] of Object.entries(joints(p))) {
        expect(y, `${id} ${part}`).toBeLessThanOrEqual(99.5); expect(y, `${id} ${part}`).toBeGreaterThanOrEqual(-6);
        expect(x, `${id} ${part}`).toBeGreaterThanOrEqual(3); expect(x, `${id} ${part}`).toBeLessThanOrEqual(117);
      }
    }
  });
  it('viser hva som skal strekke i alle tøyninger med tegning', () => {
    for (const m of MOVES.filter((x) => x.kind === 'tøy' && x.sec && DRAWINGS[x.id])) expect(DRAWINGS[m.id]!.b.mark, m.id).toBeTruthy();
  });
  it('beskjærer ikke hodet', () => {
    for (const [id, d] of Object.entries(DRAWINGS)) for (const p of [d.first?.pose ?? d.a, d.a, d.b]) if (p.view !== 'hånd') expect(joints(p).head[1] - 6.8, id).toBeGreaterThanOrEqual(topOf(d));
  });
  it('gir gyldige tall i hver tegning', () => {
    for (const d of Object.values(DRAWINGS)) expect(figureSvg(d, 'a') + figureSvg(d, 'b')).not.toMatch(/NaN|undefined/);
  });
});
