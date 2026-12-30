import { expect, test } from 'vitest';
import { dateText, endState, moveTo } from './move';

const at = (d: string, h = 8) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`).getTime();
const gym = { id: 'senter', endDate: '2031-06-30' };

test('varsler fra 14 dager før, og spør på datoen', () => {
  expect(endState(gym, 'senter', at('2031-06-15', 23))).toBeNull();
  expect(endState(gym, 'senter', at('2031-06-16', 0))).toMatchObject({ kind: 'varsel', days: 14 });
  expect(endState(gym, 'senter', at('2031-06-29', 23))).toMatchObject({ kind: 'varsel', days: 1 });
  expect(endState(gym, 'senter', at('2031-06-30', 0))).toMatchObject({ kind: 'spør', days: 0, full: true });
});
test('hele spørsmålet vises bare den første dagen, og aldri etter at jeg har svart', () => {
  const asked = { ...gym, endAsked: '2031-06-30' };
  expect(endState(asked, 'senter', at('2031-06-30', 22))?.full).toBe(true);
  expect(endState(asked, 'senter', at('2031-07-01'))).toMatchObject({ kind: 'spør', full: false });
  expect(endState({ ...asked, endAnswered: '2031-06-30' }, 'senter', at('2031-07-01'))).toBeNull();
  // En ny dato gir et nytt varsel.
  expect(endState({ ...asked, endDate: '2031-07-31', endAnswered: '2031-06-30' }, 'senter', at('2031-07-20'))).toMatchObject({ kind: 'varsel', days: 11 });
});
test('gjelder bare stedet jeg vanligvis trener på, og når datoen finnes', () => {
  expect(endState(gym, 'hjemme', at('2031-06-30'))).toBeNull();
  expect(endState({ ...gym, endDate: null }, 'senter', at('2031-06-30'))).toBeNull();
});
test('foreslår hjemme, og er ikke låst til to steder', () => {
  const places = [{ id: 'uten' }, { id: 'hjemme' }, { id: 'senter' }];
  expect(moveTo(places, 'senter')?.id).toBe('hjemme'); expect(moveTo(places, 'hjemme')?.id).toBe('uten'); expect(moveTo([{ id: 'senter' }], 'senter')).toBeUndefined();
  expect(dateText('2031-06-30', at('2031-01-01'))).toBe('30. juni'); expect(dateText('2031-06-30', at('2030-12-01'))).toBe('30. juni 2031');
});
