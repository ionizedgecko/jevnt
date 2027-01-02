import { expect, it } from 'vitest';
import { EXERCISES } from './exercises';
import { GEAR, gearAnswer } from './gear';
import { MORE } from './more';
import { MOVES, TRAPPER } from './moves';

const all = [...EXERCISES, ...MOVES, TRAPPER], ids = all.map((x) => x.id);

it('har lang forklaring for hver øvelse, med alle delene', () => {
  expect(Object.keys(MORE).sort()).toEqual([...ids].sort());
  for (const [id, x] of Object.entries(MORE)) for (const part of [x.start, x.move, x.breath, x.feel, x.stop]) expect(part, id).toMatch(/^[A-ZÆØÅ].{6,}[.]$/);
  expect(MORE['farmers-carry']!.tight).toBeTruthy();
});

it('ber aldri om å holde pusten', () => {
  for (const [id, x] of Object.entries(MORE)) if (/hold(e)? pusten/i.test(x.breath)) expect(x.breath, id).toMatch(/ikke hold pusten|lett å holde pusten|må du holde pusten, er/i);
});

it('lar forklaringen følge svaret om utstyr, og deler svaret mellom øvelser', () => {
  for (const [id, q] of Object.entries(GEAR)) {
    expect(ids).toContain(id);
    expect(q.options.length).toBeGreaterThan(1);
    for (const o of q.options) { expect(o.steps.length, id).toBeGreaterThanOrEqual(3); expect(o.steps.length, id).toBeLessThanOrEqual(5); }
  }
  for (const gear of new Set(Object.values(GEAR).map((q) => q.gear))) {
    const same = Object.values(GEAR).filter((q) => q.gear === gear).map((q) => q.options.map((o) => o.id).join());
    expect(new Set(same).size, gear).toBe(1);
  }
  expect(gearAnswer('bakside-lar', undefined)).toBeUndefined();
  expect(gearAnswer('bakside-lar', { stropp: 'handkle' })?.cue).toContain('håndkle');
  expect(gearAnswer('forside-lar', { stropp: 'handkle' })?.label).toBe('Håndkle');
  expect(gearAnswer('beinpress', { stropp: 'handkle' })).toBeUndefined();
});

it('har skrå brystpress som egen øvelse, med engelske navn på begge', () => {
  const by = (id: string) => EXERCISES.find((e) => e.id === id)!;
  expect(by('skra-brystpress')).toMatchObject({ en: 'Incline Press', equipment: 'maskin' });
  expect(by('brystpress')).toMatchObject({ en: 'Chest Press' });
  expect(by('brystpress').alternatives.at(-1)).toBe('skra-brystpress');
  for (const e of EXERCISES) if (e.en) expect(e.en, e.id).not.toBe(e.name);
});

it('holder push-ups mot vegg i oppvarmingen og i styrken fra hverandre, selv om navnet er likt', () => {
  const warm = MOVES.find((m) => m.id === 'veggpress')!, strength = EXERCISES.find((e) => e.id === 'pushup-vegg')!;
  expect(warm.name).toBe(strength.name);
  expect(EXERCISES.some((e) => e.id === warm.id)).toBe(false);
  expect(MOVES.some((m) => m.id === strength.id)).toBe(false);
});
