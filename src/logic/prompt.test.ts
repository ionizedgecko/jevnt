import { expect, test } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { PROGRAMS } from '../data/programs';
import type { Exercise, Form, Location, Session, SessionExercise, SetRow, TemplateExercise, WorkoutTemplate } from '../types';
import { buildPrompt, missingParts, type Part, PARTS, PRESETS, PRIVATE_PARTS, PROMPT_MAX, type PromptInput } from './prompt';

const DAY = 86_400_000, NOW = new Date('2027-05-12T18:00:00').getTime();
const base = { createdAt: 0, updatedAt: 0 };
const preset = (id: string) => PRESETS.find((p) => p.id === id)!;
const exercises = EXERCISES.map((e) => ({ ...e, ...base })) as Exercise[];
const program = PROGRAMS.find((p) => p.id === 'senter')!;
const workouts = program.workouts.map((w, order) => ({ ...base, id: w.id, programId: 'senter', name: w.name, short: w.short, routines: [], order })) as WorkoutTemplate[];
const templates = program.workouts.flatMap((w) => w.items.map((t, order) => ({ ...base, ...t, id: `${w.id}-${order}`, workoutId: w.id, order }))) as TemplateExercise[];
const place = { ...base, id: 'senter', name: 'Treningssenter', programId: 'senter', nextIndex: 0, endDate: null, barbell: null, dumbbells: null, steps: {}, references: {} } as Location;
const form: Form = { energy: 'middels', body: 'dårlig', joints: ['kne'], swollen: true };

/** Oppdiktede økter, to i uka, med noe privat i hver av dem. */
function data(count: number, setCount = 3) {
  const sessions: Session[] = [], exs: SessionExercise[] = [], sets: SetRow[] = [];
  for (let n = 0; n < count; n++) {
    const startedAt = NOW - DAY - n * 3.5 * DAY, w = workouts[n % 2]!, id = `s${n}`;
    sessions.push({ ...base, id, locationId: 'senter', workoutId: w.id, name: w.name, startedAt, endedAt: startedAt + 3_600_000, status: 'fullført', phase: 'styrke', bonus: false, short: false, light: n === 1, blockId: null, rating: null, note: 'HEMMELIG økt', currentIndex: 0, restEndsAt: null, form });
    templates.filter((t) => t.workoutId === w.id).forEach((t, order) => {
      const e = exercises.find((x) => x.id === t.exerciseId)!, ex = `${id}-${order}`;
      exs.push({ ...base, id: ex, sessionId: id, exerciseId: e.id, order, note: 'HEMMELIG øvelse', pain: order === 0 ? { joint: 'kne' } : null, targets: t, plannedSets: 3 });
      for (let k = 0; k < setCount; k++) sets.push({ ...base, id: `${ex}:${k}`, sessionId: id, sessionExerciseId: ex, exerciseId: e.id, locationId: 'senter', order: k, type: 'arbeid', kg: 40, reps: e.type === 'distanse' ? null : 10 - k, meters: e.type === 'distanse' ? 20 : null, seconds: null, rir: null, feel: k === setCount - 1 ? 'passe' : null, completedAt: startedAt + k });
    });
  }
  sessions.push({ ...base, ...sessions[0]!, id: 'k', kind: 'kondisjon', workoutId: null, name: 'Rolig kondisjon', startedAt: NOW - 2 * DAY, form: null, cardio: { type: 'rolig', activity: 'sykkel', steps: [], clock: { elapsed: 0, since: null }, minutes: 20, rounds: null, km: 7.5, resistance: null, pulse: null, effort: 3, worse: ['ankel'] } });
  return { sessions, exs, sets };
}
const input = (o: Partial<PromptInput> = {}): PromptInput => ({
  now: NOW, question: 'Hva bør jeg gjøre?', parts: new Set(PARTS), weeks: 4, exerciseId: 'beinpress', settings: { weeklyGoal: 2, easySessions: 4, goals: 'Bli sterkere' },
  period: { length: 16, focus: 'grunnstyrke' }, place, places: [place], ...data(8), exercises, workouts, templates, form, ...o,
});

test('uten private valg er dagsform, vondt og notater aldri med', () => {
  const { text } = buildPrompt(input());
  expect(text.replace(/ikke still diagnoser.*/i, '')).not.toMatch(/HEMMELIG|vondt|dagsform|hovent|verre|\bkne\b|ankel|lett økt|middels|dårlig|smert/i);
  expect(text).toContain('Bli sterkere');
});

test('hver private del tar bare med sitt eget', () => {
  const only = (p: Part) => buildPrompt(input({ parts: new Set([...PARTS, p]) })).text;
  expect(only('notater')).toContain('HEMMELIG');
  expect(only('notater')).not.toMatch(/vondt|energi|hovent/);
  expect(only('dagsform')).toContain('energi middels, ledd dårlig');
  expect(only('dagsform')).not.toMatch(/\bkne\b|hovent|HEMMELIG|gjorde vondt/);
  expect(only('vondt')).toContain('gjorde vondt (kne)');
  expect(only('vondt')).toContain('verre etterpå (ankel)');
  expect(only('vondt')).not.toMatch(/HEMMELIG|energi/);
});

test('ingen hurtigstart slår på noe privat, men sliten kropp foreslår dagsform og vondt', () => {
  for (const p of PRESETS) expect(p.parts.filter((x) => (PRIVATE_PARTS as readonly string[]).includes(x))).toEqual([]);
  const p = preset('sliten');
  expect(missingParts(p, p.question(null), new Set(p.parts), { formSessions: 0, painSessions: 0 })).toEqual(['dagsform', 'vondt']);
  expect(missingParts(p, '', new Set<Part>([...p.parts, 'dagsform', 'vondt']), { formSessions: 3, painSessions: 3 })).toEqual([]);
});

test('eget spørsmål og tallene i øktene kan også gi forslag', () => {
  const p = preset('eget'), on = new Set(p.parts), none = { formSessions: 0, painSessions: 0 };
  expect(missingParts(p, 'Kan jeg bytte knebøy?', on, none)).toEqual([]);
  expect(missingParts(p, 'Kneet er stivt, hva nå?', on, none)).toEqual(['vondt']);
  expect(missingParts(p, 'Hvor ofte bør jeg sykle?', on, none)).toEqual(['kondisjon']);
  expect(missingParts(p, 'Er kondisjonen min god nok?', on, none)).toEqual(['kondisjon']);
  expect(missingParts(p, 'Hei', on, { formSessions: 1, painSessions: 1 })).toEqual(['dagsform', 'vondt']);
});

test('teksten er kompakt, med datoer, enheter og forklaring', () => {
  const { text, notes } = buildPrompt(input());
  expect(notes).toEqual([]);
  expect(text).toContain('11.5.2027: Økt A, Treningssenter, 60 min');
  expect(text).toContain('- Beinpress: 40 kg × 10, 9, 8. Passe');
  expect(text).toContain('40 kg hjelp × 10, 9, 8');
  expect(text).toContain('× 20, 20, 20 m');
  for (const x of ['Tungt: 0–1', 'Passe: 2–3', 'Lett: 4', 'kg hjelp» er', 'Svar på norsk', 'data mangler', 'diagnoser', 'få endringer']) expect(text).toContain(x);
  expect(text.indexOf('## Spørsmålet mitt')).toBeLessThan(text.indexOf('## Mål'));
  expect(text.indexOf('## Regler')).toBeGreaterThan(text.indexOf('## Utstyr'));
  expect(text).not.toMatch(/undefined|null|NaN|\u00a0/);
});

test('bare øktene i valgt tid er med', () => {
  const o = { ...data(20), parts: new Set<Part>(['økter']) };
  const count = (weeks: 2 | 4) => buildPrompt(input({ ...o, weeks })).text.match(/^\d+\.\d+\.2027: Økt/gm)?.length;
  expect([count(2), count(4)]).toEqual([4, 8]);
});

test('aldri over 8 000 tegn: de eldste øktene blir et sammendrag, og appen sier fra', () => {
  const { text, notes } = buildPrompt(input({ ...data(24, 4), weeks: 8, parts: new Set([...PARTS, ...PRIVATE_PARTS]) }));
  expect(text.length).toBeLessThanOrEqual(PROMPT_MAX);
  expect(text).toContain('Eldre økter, kort:');
  expect(text).toContain('11.5.2027: Økt A');
  expect(notes.join()).toMatch(/eldste øktene er kortet ned/);
  const worst = buildPrompt(input({ ...data(24, 12), weeks: 8, question: 'x'.repeat(1000), settings: { weeklyGoal: 2, easySessions: 4, goals: 'y'.repeat(5000) }, parts: new Set([...PARTS, ...PRIVATE_PARTS]) }));
  expect(worst.text.length).toBeLessThanOrEqual(PROMPT_MAX);
  expect(worst.text).toContain('## Regler for svaret');
});

test('utstyr med skiver og egen vekt på håndtak', () => {
  const home = { ...place, id: 'hjemme', name: 'Hjemme', barbell: { bar: 10, collars: 1, plates: [{ kg: 5, count: 4 }] }, dumbbells: { handle: 2, plates: [{ kg: 1, count: 8 }], singleConfirmed: true, singleUnconfirmedMax: 5 } } as Location;
  const { text } = buildPrompt(input({ place: home, parts: new Set<Part>(['utstyr']) }));
  expect(text).toContain('Stang 10 kg og låser 1 kg. Skiver: 4 × 5 kg. Høyest 31 kg.');
  expect(text).toContain('Høyest 6 kg per manual med to, 10 kg med én.');
});

test('uten økter sier teksten at data mangler', () => {
  const { text } = buildPrompt(input({ sessions: [], exs: [], sets: [], form: null }));
  expect(text).toContain('Ingen økter i denne tiden.');
  expect(text).toContain('Ikke gjort de siste 4 ukene.');
  expect(text).toContain('Ingen ennå.');
});
