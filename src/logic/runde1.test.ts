import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { MOVES } from '../data/moves';
import { longStop, trueName } from './extras';
import { loadText } from './names';
import { type Past, propose } from './progression';
import { advance, goBack, planFor, stepsOf, tick } from './routine';
import { mostLike } from './similar';
import { isBare, scaleFor, stepWeight } from './weights';

const ex = (id: string) => EXERCISES.find((e) => e.id === id)!;
const senter = { id: 'senter', steps: {}, bars: {}, plates: [], dumbbells: null } as unknown as Parameters<typeof scaleFor>[0];
const now = new Date(2030, 4, 20).getTime(), goal = { sets: 2, min: 8, max: 12 };
const past = (days: number, sets: [number, number][], feel: 'lett' | 'passe' | 'tungt' | null = null, more: Partial<Past> = {}): Past => ({
  at: now - days * 86_400_000, phase: 'styrke', goal, sets: sets.map(([kg, reps]) => ({ type: 'arbeid', kg, reps, meters: null, seconds: null, rir: null, feel })), ...more } as Past);

describe('uten vekt', () => {
  const scale = scaleFor(senter, ex('hip-thrust'));
  const ask = (history: Past[], more = {}) => propose({ type: 'vekt', scale, phase: 'styrke', goal, now, history, ...more });
  it('finnes for hofte og knebøy, men ikke for press og roing', () => {
    expect(isBare(scale)).toBe(true);
    for (const e of EXERCISES.filter((x) => x.equipment === 'stang' && (x.primary === 'bryst' || x.primary === 'rygg') && x.id.includes('roing'))) expect(isBare(scaleFor(senter, e)), e.id).toBe(false);
  });
  it('ligger ett steg under stangen alene, og opp igjen er stangen', () => {
    const bar = stepWeight(scale, 0, 1);
    expect(bar).toBeGreaterThan(0);
    expect(stepWeight(scale, bar, -1)).toBe(0);
    expect(stepWeight(scale, 0, -1)).toBe(0);
    expect(loadText(ex('hip-thrust'), 0)).toBe('uten vekt');
  });
  it('gir flere reps først, og så den letteste vekten', () => {
    const more = ask([past(4, [[0, 9], [0, 9]], 'passe')]);
    expect(more.kg).toBe(0);
    expect(Math.min(...more.amounts)).toBeGreaterThan(9);
    expect(ask([past(4, [[0, 12], [0, 12]], 'passe')])).toMatchObject({ kg: stepWeight(scale, 0, 1), rule: 'øk' });
  });
  it('bygger på det tyngste settet med god kontroll når settene er ulike', () => {
    expect(ask([past(4, [[0, 10], [30, 10]], 'passe')]).kg).toBe(30);
    // Klarte jeg ikke nedre grense med vekt, er det settet uten vekt som gjelder.
    expect(ask([past(4, [[0, 10], [30, 4]], 'passe')]).kg).toBe(0);
  });
  it('foreslår lettere etter «Tungt» eller «Gjør vondt»', () => {
    expect(ask([past(4, [[0, 10], [30, 10]], 'tungt')]).kg!).toBeLessThan(30);
    expect(ask([past(4, [[20, 10], [20, 10]], 'passe', { pain: true } as Partial<Past>)], { pain: true }).kg).toBe(0);
  });
});

describe('lang økt', () => {
  it('sier hvorfor den ikke kan velges', () => {
    expect(longStop({ poor: false, easyWeek: false, extras: 2 })).toBeNull();
    expect(longStop({ poor: true, easyWeek: false, extras: 2 })).toContain('Dagsformen');
    expect(longStop({ poor: false, easyWeek: true, extras: 2 })).toContain('lettere uke');
    expect(longStop({ poor: false, easyWeek: false, extras: 0 })).toContain('ingen ekstra');
  });
  it('kalles bare lang når en ekstra øvelse ble gjort', () => {
    const exs = [{ id: 'a' }, { id: 'b', extra: true }], set = (sessionExerciseId: string, type = 'arbeid') => ({ sessionExerciseId, type });
    expect(trueName('Økt B (lang)', exs, [set('a')])).toBe('Økt B');
    expect(trueName('Økt B (lang)', exs, [set('a'), set('b', 'oppvarming')])).toBe('Økt B');
    expect(trueName('Økt B (lang)', exs, [set('a'), set('b')])).toBe('Økt B (lang)');
    expect(trueName('Økt B', exs, [set('b')])).toBe('Økt B');
  });
});

describe('neste øvelse i oppvarming og tøying', () => {
  const steps = stepsOf(planFor([...MOVES.filter((m) => m.kind === 'tøy' && m.sides && m.sec).slice(0, 2)], 1)), end = (n: number) => ({ key: steps[n]!.key, stage: 'aktiv' as const, endsAt: 1000, left: null });
  it('bytter side av seg selv, med 10 sekunder', () => {
    expect(tick(steps, end(0), 1000)).toMatchObject({ signal: 'bytte', run: { key: steps[1]!.key, stage: 'klar', endsAt: 11_000 } });
  });
  it('venter på «Neste» etter øvelsen', () => {
    const r = tick(steps, end(1), 1000)!;
    expect(r).toMatchObject({ done: steps[1], signal: 'ferdig', run: { key: steps[1]!.key, stage: 'ferdig', endsAt: null } });
    expect(tick(steps, r.run!, 9e9)).toBeNull();
    expect(advance(steps, r.run!, 5000)).toMatchObject({ key: steps[2]!.key, stage: 'klar' });
    expect(goBack(steps, r.run!, 5000)).toMatchObject({ key: steps[1]!.key });
  });
  it('går videre selv når det er slått på', () => {
    expect(tick(steps, end(1), 1000, 10, true)!.run).toMatchObject({ key: steps[2]!.key, stage: 'klar' });
  });
});

it('nesten alle øvelser har forslag som ligner, høyst fire, og aldri seg selv', () => {
  // Håndklem er alene om underarmene. Da vises hele listen i stedet.
  for (const e of EXERCISES.filter((x) => x.id !== 'handklem')) {
    const list = mostLike(e, EXERCISES, () => true);
    expect(list.length, e.id).toBeGreaterThan(0);
    expect(list.length, e.id).toBeLessThanOrEqual(4);
    expect(list.map((s) => s.id)).not.toContain(e.id);
    for (const s of list) expect(s.why.length, s.why).toBeGreaterThan(5);
  }
});
