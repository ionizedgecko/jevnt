import { describe, expect, it } from 'vitest';
import type { Access } from '../types';
import { FIRST_GYM, accessEnd, accessError, accessList, accessOrder, accessStart, accessStatus, accessText, byGym, firstAccess, gymAt, gyms, importedAccess, isMachine, removeAccess, withAccess } from './access';

const t = (d: string) => new Date(`${d}T10:00:00`).getTime();
const a = (id: string, from: string | null, to: string | null, more: Partial<Access> = {}): Access => ({ id, from, to, name: '', gym: FIRST_GYM, ...more });
const first = a('a', null, '2031-02-10'), second = a('b', '2031-08-10', null, { gym: 'g2' });

describe('datoene', () => {
  it('sier fra om overlapp, også på samme dag', () => {
    expect(accessError([first], { from: '2031-02-10', to: null })).toMatch(/overlapper/);
    expect(accessError([first], { from: '2031-02-11', to: null })).toBeNull();
    expect(accessError([a('a', '2031-05-01', '2031-06-01')], { from: '2031-04-01', to: null })).toMatch(/overlapper/);
  });
  it('ber om sluttdato på en åpen tilgang', () => expect(accessError([second], { from: '2031-09-01', to: null })).toMatch(/ingen sluttdato/));
  it('regner ikke med seg selv eller slettede', () => {
    expect(accessError([second], { from: '2031-08-12', to: null }, 'b')).toBeNull();
    expect(accessError([{ ...second, deleted: true }], { from: '2031-08-12', to: null })).toBeNull();
  });
  it('krever fra-dato, unntatt på den aller første', () => {
    expect(accessError([first], { from: null, to: null })).toBe('Velg en fra-dato.');
    expect(accessError([first], { from: null, to: '2031-03-01' }, 'a')).toBeNull();
    expect(accessError([], { from: '2031-02-30', to: null })).toBe('Velg en fra-dato.');
  });
  it('avviser slutt før start', () => expect(accessError([], { from: '2031-03-02', to: '2031-03-01' })).toMatch(/samme dag/));
  it('viser status, tekst og nyeste først', () => {
    expect([accessStatus(first, t('2031-02-10')), accessStatus(first, t('2031-02-11')), accessStatus(second, t('2031-02-11'))]).toEqual(['nå', 'utløpt', 'kommer']);
    expect(accessText(first)).toBe('Frem til 10. februar 2031');
    expect(accessText(second)).toBe('Fra 10. august 2031, uten sluttdato');
    expect(accessList([first, second]).map((x) => x.id)).toEqual(['b', 'a']);
    expect(accessError([first], { from: '2031-02-01', to: null })).toContain('Frem til 10. februar 2031');
  });
  it('på siden: nå, så kommer (nærmeste først), så tidligere (siste først)', () => {
    const l = [a('gammel', '2029-01-01', '2029-06-01'), a('senere', '2032-01-01', null), a('snart', '2031-09-01', '2031-10-01'), a('nå', '2031-03-01', '2031-08-01'), a('nylig', '2030-01-01', '2030-06-01')];
    expect(accessOrder(l, t('2031-04-01')).map((x) => x.id)).toEqual(['nå', 'snart', 'senere', 'nylig', 'gammel']);
  });
});

describe('slutt', () => {
  it('varsler fra 14 dager før og spør fra datoen', () => {
    expect(accessEnd([first], t('2031-01-26'))).toBeNull();
    expect(accessEnd([first], t('2031-01-27'))).toMatchObject({ kind: 'varsel', days: 14 });
    expect(accessEnd([first], t('2031-02-10'))).toMatchObject({ kind: 'spør', full: true });
    expect(accessEnd([{ ...first, endAsked: '2031-02-10' }], t('2031-02-11'))).toMatchObject({ kind: 'spør', full: false });
  });
  it('«Ikke nå» før datoen gjemmer varselet til selve dagen, og en ny dato varsler igjen', () => {
    const x = { ...first, warnAnswered: '2031-02-10' };
    expect(accessEnd([x], t('2031-02-05'))).toBeNull(); expect(accessEnd([x], t('2031-02-10'))).toMatchObject({ kind: 'spør' });
    expect(accessEnd([{ ...x, to: '2031-02-12' }], t('2031-02-05'))).toMatchObject({ kind: 'varsel' });
  });
  it('tier når jeg har svart, når det ikke er noen slutt, og når en ny tar over', () => {
    expect(accessEnd([{ ...first, endAnswered: true }], t('2031-02-12'))).toBeNull();
    expect(accessEnd([second], t('2031-12-01'))).toBeNull();
    expect(accessEnd([first, a('c', '2031-02-11', null)], t('2031-02-05'))).toBeNull();
    expect(accessEnd([first, second], t('2031-02-05'))).not.toBeNull();
  });
});

describe('ny tilgang', () => {
  const home = t('2031-02-11');
  it('spør fra dagen den starter', () => {
    expect(accessStart([first, second], home, t('2031-08-09'))).toBeNull();
    expect(accessStart([first, second], home, t('2031-08-10'))?.id).toBe('b');
  });
  it('spør ikke når jeg har svart, har byttet bort etterpå, eller for den gamle datoen', () => {
    expect(accessStart([{ ...second, startAnswered: true }], home, t('2031-08-10'))).toBeNull();
    expect(accessStart([second], t('2031-08-15'), t('2031-08-20'))).toBeNull();
    expect(accessStart([first], undefined, t('2031-02-01'))).toBeNull();
  });
});

describe('senter', () => {
  it('følger datoene, og det siste gjelder mellom tilgangene', () => {
    const list = [first, second];
    expect(['2030-01-01', '2031-05-01', '2031-08-10'].map((d) => gymAt(list, t(d)))).toEqual([FIRST_GYM, FIRST_GYM, 'g2']);
    expect(gymAt(undefined, 0)).toBe(FIRST_GYM);
  });
  it('en slettet tilgang holder øktene på riktig senter', () => {
    const list = removeAccess([first, second], 'b', [t('2031-09-01')], t('2031-10-01'));
    expect(list[1]).toMatchObject({ deleted: true, to: '2031-10-01' });
    expect(gymAt(list, t('2031-09-01'))).toBe('g2');
    expect(gymAt(list, t('2031-11-01'))).toBe(FIRST_GYM);
    expect(removeAccess([first, second], 'b', [], t('2031-10-01'))).toEqual([first]);
  });
  it('gir navn når det er flere', () => {
    expect(gyms([first])).toEqual([{ gym: FIRST_GYM, name: '' }]);
    expect(gyms([first, second]).map((g) => g.name)).toEqual(['Senter 2', 'Senter 1']);
    expect(gyms([first, { ...second, name: 'Testsenteret' }])[0]!.name).toBe('Testsenteret');
  });
  it('maskiner, kabler og assistert er bundet til senteret', () => expect((['maskin', 'kabel', 'assistert', 'stang', 'to manualer', 'kropp'] as const).map(isMachine)).toEqual([true, true, true, false, false, false]));
});

it('sluttdatoen fra før blir den første i listen', () => {
  expect(firstAccess({ endDate: null })).toEqual([]);
  expect(firstAccess({ endDate: '2031-02-10' })).toEqual([{ ...first, id: 'forste', imported: true }]);
  expect(firstAccess({ endDate: '2031-02-10', endEdited: true, endAnswered: '2031-02-10' })).toEqual([{ ...first, id: 'forste', endAnswered: true }]);
});

it('deler øktene i maskiner etter senter, og lar resten være samlet', () => {
  const p = ['2031-01-05', '2031-02-01', '2031-08-12'].map((d) => ({ at: t(d) })), list = [first, second];
  expect(byGym('maskin', p, list).map((g) => [g.gym, g.points.length])).toEqual([['g2', 1], [FIRST_GYM, 2]]);
  expect(byGym('to manualer', p, list)).toHaveLength(1);
  expect(byGym('maskin', p, [first])).toHaveLength(1);
  expect(byGym('maskin', [], list)).toEqual([]);
});
it('eldre data får sluttdatoen som tilgang én gang, og startfilen overskriver ikke mine egne', () => {
  const loc: { id: string; endDate: string; access?: Access[] } = { id: 'senter', endDate: '2031-02-10' }, once = withAccess(loc);
  expect(once).toMatchObject({ endDate: '2031-02-10', access: [{ id: 'forste', to: '2031-02-10' }] });
  expect(withAccess(once)).toBe(once);
  expect(withAccess({ id: 'senter', endDate: '2031-02-10', access: [] }).access).toEqual([]);
  expect(withAccess({ id: 'hjemme', endDate: '2031-02-10' })).not.toHaveProperty('access');
  expect(importedAccess(once.access, '2031-03-01')[0]!.to).toBe('2031-03-01');
  expect(importedAccess([second], '2031-03-01')).toEqual([second]);
  expect(importedAccess([], '2031-03-01')).toEqual([]);
});
