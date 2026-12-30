import { expect, test } from 'vitest';
import { describeBackup, makeBackup, parseBackup, type Tables } from './backup';

const tables = (): Tables => ({
  settings: [{ id: 'app', locationId: 'senter', weeklyGoal: 2, seedVersion: 1 }],
  locations: [{ id: 'senter', programId: 'p', nextIndex: 0, steps: {}, references: {} }],
  exercises: [{ id: 'e', name: 'E', type: 'vekt', equipment: 'maskin', alternatives: [] }],
  programs: [{ id: 'p', locationId: 'senter' }], workoutTemplates: [], templateExercises: [],
  sessions: [{ id: 's', startedAt: 1, status: 'fullført', locationId: 'senter', phase: 'rolig' }],
  sessionExercises: [], routineSteps: [], trainingBlocks: [],
  sets: [{ id: 'x', sessionId: 's', sessionExerciseId: 'se', exerciseId: 'e', order: 0, type: 'arbeid', completedAt: 1 }],
}) as unknown as Tables;
const text = (t: Tables) => JSON.stringify(makeBackup(t, new Date(0)));

test('en god kopi leses tilbake uendret', () => {
  const b = parseBackup(text(tables()));
  expect(b.tables).toEqual(tables());
  expect(describeBackup(b)).toMatchObject({ sessions: 1, sets: 1 });
});
test('skadede eller fremmede filer avvises', () => {
  expect(() => parseBackup(text(tables()).slice(0, -20))).toThrow('skadet');
  expect(() => parseBackup('{"a":1}')).toThrow('ikke en sikkerhetskopi');
  expect(() => parseBackup(text(tables()).replace('"version":1', '"version":9'))).toThrow('nyere versjon');
  const { sets: _s, ...rest } = tables();
  expect(() => parseBackup(text(rest))).toThrow('ufullstendig');
  expect(() => parseBackup(text({ ...tables(), sessions: [] }))).toThrow('henger ikke sammen');
  expect(() => parseBackup(text({ ...tables(), programs: [{ id: 'p' }] }))).toThrow('ugyldig rad');
  expect(() => parseBackup(text({ ...tables(), settings: [] }))).toThrow('innstillinger');
});

test('egne bilder kontrolleres, og eldre kopier uten bilder godtas', () => {
  const image = { id: 'e:0', exerciseId: 'e', slot: 0, width: 1, height: 1, data: 'data:image/jpeg;base64,/9j/4AAQ==' };
  const withImages = (rows: object[]) => text({ ...tables(), customImages: rows } as unknown as Tables);
  expect(describeBackup(parseBackup(withImages([image]))).images).toBe(1);
  expect(describeBackup(parseBackup(text(tables()))).images).toBeNull();
  expect(() => parseBackup(withImages([{ ...image, data: 'https://eksempel.no/x.jpg' }]))).toThrow('ugyldig bilde');
  expect(() => parseBackup(withImages([{ ...image, slot: 2 }]))).toThrow('ugyldig bilde');
  expect(() => parseBackup(withImages([image, image]))).toThrow('ugyldig bilde');
});
