import { expect, test } from 'vitest';
import { parseStartFile } from './startfile';

const known = new Set(['skulderpress']);
const file = (locations: unknown) => JSON.stringify({ format: 'jevnt-startfil', version: 1, locations });

test('godtar en riktig startfil', () => {
  const ok = file({ hjemme: { endDate: '2030-01-01', references: { skulderpress: { kg: 10, text: '2 × 12' } } } });
  expect(parseStartFile(ok, known).locations.hjemme!.references!.skulderpress!.kg).toBe(10);
});
test('avviser feil med en forklaring', () => {
  expect(() => parseStartFile('{', known)).toThrow('gyldig JSON');
  expect(() => parseStartFile('{}', known)).toThrow('ikke en startfil');
  expect(() => parseStartFile(file({ hytta: {} }), known)).toThrow('Ukjent sted');
  expect(() => parseStartFile(file({ hjemme: { references: { tull: { kg: 1, text: '' } } } }), known)).toThrow('Ukjent øvelse');
  expect(() => parseStartFile(file({ hjemme: { barbell: { bar: 'x' } } }), known)).toThrow('vektstangen');
  expect(() => parseStartFile(file({ hjemme: { routines: { oppvarming: 'gå' } } }), known)).toThrow('oppvarmingen');
});
