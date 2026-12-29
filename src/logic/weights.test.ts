import { expect, test } from 'vitest';
import { buildLoads, loadsFor, platesFor, roundDown, scaleFor, stepWeight } from './weights';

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
