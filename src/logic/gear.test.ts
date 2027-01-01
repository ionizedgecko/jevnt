import { expect, test } from 'vitest';
import { PROGRAMS } from '../data/programs';
import type { HomeGear, TemplateExercise } from '../types';
import { canDo, gearChanges, missingGear, takenBy, withPicks } from './gear';
import { NOTHING } from './kit';

const rows = PROGRAMS.find((p) => p.id === 'hjemme')!.workouts.flatMap((w) => w.items.map((i, order) => ({ id: `${w.id}-${order}`, workoutId: w.id, order, createdAt: 0, updatedAt: 0, ...i }))) as TemplateExercise[];
const loc = (...gear: HomeGear[]) => ({ id: 'hjemme', has: { ...NOTHING, ...Object.fromEntries(gear.map((g) => [g, true])) } });
const all = (c: ReturnType<typeof gearChanges>) => Object.fromEntries(c.map((x) => [x.key, x.to[0]!]));

test('uten endring er det ingenting å velge', () => expect(gearChanges(rows, loc('stang', 'manualer'), loc('stang', 'manualer'))).toEqual([]));
test('med benk kan floor press byttes med manualpress på benk, men ingenting byttes av seg selv', () => {
  const c = gearChanges(rows, loc('stang', 'manualer'), loc('stang', 'manualer', 'benk'));
  expect(c.every((x) => x.kind === 'mulig')).toBe(true);
  expect(c.find((x) => x.from === 'floor-press')).toMatchObject({ to: ['manualpress'], workouts: ['hjemme-a', 'hjemme-b'] });
  expect(c.find((x) => x.from === 'glute-bridge-stang')!.to).toEqual(['hip-thrust']);
  expect(withPicks(rows, c, {})).toEqual(rows);
});
test('justerbar benk gir også manualpress på skrå benk', () => expect(gearChanges(rows, loc('stang', 'manualer'), loc('stang', 'manualer', 'justerbar')).find((x) => x.from === 'floor-press')!.to).toEqual(['manualpress', 'skra-manualpress']));
test('strikk og kettlebell foreslås ikke i stedet for manualer og stang', () => expect(gearChanges(rows, loc('stang', 'manualer'), loc('stang', 'manualer', 'kettlebell', 'strikk'))).toEqual([]));
test('mister jeg alt utenom kettlebell eller strikk, får hver øvelse et forslag som kan gjøres', () => {
  for (const gear of [['kettlebell'], ['strikk'], ['manualer'], ['stang'], []] as HomeGear[][]) {
    const after = loc(...gear), c = gearChanges(rows, loc('stang', 'manualer'), after), next = withPicks(rows, c, all(c));
    // Uten manualer finnes det ingen skulderøvelse med bare stang. Da sier appen fra i stedet.
    expect(missingGear(next, after), gear.join()).toEqual([...new Set(c.filter((x) => !x.to.length).map((x) => x.from))]);
    if (gear[0] !== 'stang' && gear.length) expect(missingGear(next, after), gear.join()).toEqual([]);
    expect(next.length).toBe(rows.length);
    for (const w of ['hjemme-a', 'hjemme-b']) { const ids = next.filter((r) => r.workoutId === w).map((r) => r.exerciseId); expect(new Set(ids).size, `${gear} ${ids}`).toBe(ids.length); }
    for (const x of c) for (const id of x.to) expect(canDo(id, after), id).toBe(true);
  }
});
test('velger jeg bare én, blir resten stående, og samme øvelse kan ikke velges to ganger i en økt', () => {
  const c = gearChanges(rows, loc('stang', 'manualer'), loc('kettlebell')), rdl = c.find((x) => x.from === 'rdl-stang')!;
  const next = withPicks(rows, c, { [rdl.key]: 'rdl-kettlebell' });
  expect(next.filter((r, n) => r !== rows[n]).map((r) => r.exerciseId)).toEqual(['rdl-kettlebell']);
  const floor = c.find((x) => x.from === 'floor-press')!;
  expect(takenBy(c, { [rdl.key]: 'rdl-kettlebell' }, floor, 'rdl-kettlebell')).toBe(true);
  expect(withPicks(rows, c, { [floor.key]: 'dead-bug' })).toEqual(rows);
});
test('ledd og bortvalgte øvelser gjelder også her', () => {
  const after = loc('stang', 'manualer', 'benk');
  expect(gearChanges(rows, loc('stang', 'manualer'), after, { joints: ['skulder'] }).some((x) => x.to.includes('manualpress'))).toBe(false);
  expect(gearChanges(rows, loc('stang', 'manualer'), after, { avoid: ['hip-thrust'] }).some((x) => x.to.includes('hip-thrust'))).toBe(false);
});
