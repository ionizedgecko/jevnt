import { expect, test } from 'vitest';
import { barPlates, buildLoads, loadsFor, plateChange, platesFor, roundDown, scaleFor, setupFor, stepWeight } from './weights';
import { changeLines, plateLines } from '../components/text';

// Oppdiktet utstyr. Det ekte utstyret ligger bare i den private startfilen.
const barbell = { bar: 10, collars: 1, plates: [{ kg: 5, count: 4 }, { kg: 2.5, count: 4 }, { kg: 1, count: 4 }] };
const dumbbells = { handle: 2, plates: [{ kg: 1, count: 4 }, { kg: 2, count: 4 }], singleConfirmed: true, singleUnconfirmedMax: 10 };
const home = { barbell, dumbbells, steps: {} };
const kgs = (l: { kg: number }[] | null) => l!.map((x) => x.kg);

test('stang: fra tom stang til alle skivene', () => {
  const k = kgs(loadsFor(home, 'stang'));
  expect(k[0]).toBe(11);
  expect(k.at(-1)).toBe(45);
});

test('runder ned til en vekt som kan bygges, og viser skivene per side', () => {
  const s = scaleFor(home, { id: 'x', equipment: 'stang' });
  expect(roundDown(s, 33.75)).toBe(33);
  expect(platesFor(s, 33)).toEqual([5, 5, 1]);
  expect(platesFor(s, 46)).toBeNull();
});

test('to manualer deler skivene, én manual får alle', () => {
  expect(kgs(loadsFor(home, 'to manualer'))).toEqual([2, 4, 6, 8]);
  expect(kgs(loadsFor(home, 'en manual'))).toEqual([2, 4, 6, 8, 10, 12, 14]);
});

test('velger færrest skiver når flere kombinasjoner gir samme vekt', () => {
  expect(loadsFor(home, 'en manual')!.find((l) => l.kg === 6)!.perSide).toEqual([2]);
});

test('én manual stopper på grensen til plassen er bekreftet', () => {
  const gear = { ...home, dumbbells: { ...dumbbells, singleConfirmed: false } };
  expect(kgs(loadsFor(gear, 'en manual')).at(-1)).toBe(10);
});

test('knappene følger mulige vekter og stopper i endene', () => {
  const s = scaleFor(home, { id: 'x', equipment: 'to manualer' });
  expect(stepWeight(s, 6, 1)).toBe(8);
  expect(stepWeight(s, 8, 1)).toBe(8);
  expect(stepWeight(s, 2, -1)).toBe(2);
  expect(stepWeight(s, 5, -1)).toBe(4);
});

test('faste steg på senteret, med eget steg per øvelse', () => {
  const gym = { barbell: null, dumbbells: null, steps: { roing: 2.5 } };
  expect(scaleFor(gym, { id: 'beinpress', equipment: 'maskin' })).toEqual({ step: 5 });
  expect(scaleFor(gym, { id: 'roing', equipment: 'kabel' })).toEqual({ step: 2.5 });
  expect(roundDown({ step: 2.5 }, 54)).toBe(52.5);
  expect(roundDown({ step: 2.5 }, 48)).toBe(47.5);
  expect(stepWeight({ step: 5 }, 0, -1)).toBe(0);
});

test('62,5 kg på en stang på 20 kg er 20 + 1,25 per side', () => {
  const loads = buildLoads(20, [20, 10, 5, 2.5, 1.25].map((kg) => ({ kg, count: 2 })), 1);
  expect(loads.find((l) => l.kg === 62.5)!.perSide).toEqual([20, 1.25]);
});

test('skiver på en vanlig stang', () => {
  expect(barPlates(62.5)).toEqual([20, 1.25]);
  expect(barPlates(20)).toEqual([]);
  expect(barPlates(61)).toBeNull();
  expect(barPlates(15)).toBeNull();
});

/** Teksten uten harde mellomrom. */
const plain = (t: string) => t.replace(/\u00a0/g, ' ');
const gym = { barbell: null, dumbbells: null, steps: {}, bars: { lett: 15 } };
test('stangvekten kan endres per øvelse, og vektene følger stangen', () => {
  const s = scaleFor(gym, { id: 'lett', equipment: 'stang' });
  expect(s).toEqual({ step: 2.5, bar: 15 });
  expect(scaleFor(gym, { id: 'x', equipment: 'stang' })).toEqual({ step: 2.5, bar: 20 });
  expect([roundDown(s, 10), roundDown(s, 41), stepWeight(s, 15, -1), stepWeight(s, 0, 1), stepWeight(s, 41, 1), stepWeight(s, 41, -1), stepWeight(s, 40, -1)]).toEqual([15, 40, 15, 15, 42.5, 40, 37.5]);
  const odd = scaleFor({ ...gym, bars: { x: 17 } }, { id: 'x', equipment: 'stang' });
  expect([roundDown(odd, 60), stepWeight(odd, 60, 1)]).toEqual([59.5, 62]);
});
test('tekstene for stang, tom stang og manualer', () => {
  const text = (loc: Parameters<typeof setupFor>[0], id: string, equipment: 'stang' | 'en manual' | 'to manualer', kg: number) => { const s = setupFor(loc, { id, equipment }, kg); return s?.ok ? plateLines(s).map(plain) : s; };
  expect(text(gym, 'x', 'stang', 62.5)).toEqual(['Stang: 20 kg', 'Sett på hver side: 1 skive på 20 kg og 1 skive på 1,25 kg']);
  expect(text(gym, 'x', 'stang', 20)).toEqual(['Stang: 20 kg', 'Bare stangen']);
  expect(text(home, 'x', 'stang', 33)).toEqual(['Stang: 10 kg. Låser: 1 kg', 'Sett på hver side: 2 skiver på 5 kg og 1 skive på 1 kg']);
  expect(text(home, 'x', 'to manualer', 6)).toEqual(['Håndtak: 2 kg', 'Sett i hver ende: 1 skive på 2 kg', 'Gjør likt på begge manualene']);
  expect(text(home, 'x', 'en manual', 2)).toEqual(['Håndtak: 2 kg', 'Bare håndtaket']);
  expect(setupFor(gym, { id: 'x', equipment: 'to manualer' }, 10)).toBeNull();
  expect(setupFor(gym, { id: 'x', equipment: 'maskin' }, 10)).toBeNull();
});
test('nærmeste vekt under og over når vekten ikke kan bygges', () => {
  const near = (loc: Parameters<typeof setupFor>[0], kg: number) => setupFor(loc, { id: 'x', equipment: 'stang' }, kg);
  expect(near(gym, 61)).toMatchObject({ ok: false, under: 60, over: 62.5 });
  expect(near(gym, 12)).toMatchObject({ ok: false, under: null, over: 20 });
  expect(near(home, 46)).toMatchObject({ ok: false, under: 45, over: null });
});
test('hva som skal av og på mellom to sett', () => {
  expect(plateChange([20, 1.25], [20, 5])).toEqual({ off: [1.25], on: [5] });
  expect(plateChange([5, 5], [5])).toEqual({ off: [5], on: [] });
  expect(changeLines('stang', [10], [10, 5, 5]).map(plain)).toEqual(['Legg til på hver side: 2 skiver på 5 kg']);
});
