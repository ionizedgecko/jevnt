import { expect, it } from 'vitest';
import { EXERCISES } from './exercises';
import { MOVES, TRAPPER } from './moves';
import { SHORT } from './short';

it('har «Kort sagt» for hver øvelse, oppvarming og tøyning, og ingen er til overs', () => {
  expect(Object.keys(SHORT).sort()).toEqual([...EXERCISES, ...MOVES, TRAPPER].map((x) => x.id).sort());
});

it('er én setning på høyst 20 ord, uten faguttrykk', () => {
  const jargon = /\b(hinge|lats|triceps|biceps|setet?|reps?|sett|skulderblad\w*|isometrisk|statisk|rotasjon\w*|hoftehinge|manual\w*|kjerne\w*|excentrisk|konsentrisk|utfall|knebøy|grep)\b/i;
  for (const [id, { say, needs }] of Object.entries(SHORT)) {
    expect(say, id).toMatch(/^Du [^.!?]+\.$/);
    expect(say.split(/\s+/).length, id).toBeLessThanOrEqual(20);
    expect(say, id).not.toMatch(jargon);
    expect(needs, id).toMatch(/^[A-ZÆØÅÉ].*[^.]$/);
  }
});
