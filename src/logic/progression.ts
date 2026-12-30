import type { ExerciseType, Phase, Reference, SetRow } from '../types';
import { easyStartKg, exerciseFeel, mayIncrease } from './feel';
import { num } from './format';
import { roundDown, type Scale, stepWeight } from './weights';

const DAY = 86_400_000;
export type Readiness = 'god' | 'middels' | 'dårlig';
export interface Goal { sets: number; min: number; max: number }

/** Én tidligere økt med øvelsen, på samme sted. */
export interface Past {
  at: number; phase: Phase; goal: Goal;
  /** Bare arbeidssett. */
  sets: Pick<SetRow, 'type' | 'kg' | 'reps' | 'meters' | 'seconds' | 'feel' | 'rir'>[];
  /** Kort økt eller lett økt. Brukes ikke som grunnlag for neste forslag. */
  reduced?: boolean;
  /** Øvelsen var markert med «Gjør vondt» i denne økten. */
  pain?: boolean;
}
export interface Input {
  type: ExerciseType; scale: Scale; phase: Phase; goal: Goal; now: number;
  /** Nyeste først. */
  history: Past[];
  readiness?: Readiness | null;
  /** Øvelsen er markert med «Gjør vondt», og markeringen er ikke fjernet. */
  pain?: boolean;
  reference?: Reference;
}
export type Rule = 'første' | 'tidligere' | 'dårlig' | 'pause28' | 'pause14' | 'tungt' | 'rolig' | 'tredje sett' | 'øk' | 'tyngst' | 'behold' | 'nedsatt' | 'etter vondt' | 'tungt sist' | 'middels' | 'én til';
export interface Proposal {
  /** Null når jeg må finne vekten selv, eller øvelsen er uten vekt. */
  kg: number | null;
  /** Reps, meter eller sekunder for hvert arbeidssett. */
  amounts: number[];
  /** Etter en vektøkning er målet «6 eller flere». */
  orMore?: boolean;
  rule: Rule; reason: string;
  /** Vis alternative øvelser. */
  alternative: boolean;
}

const MOST_REPS = 20;
/** Målet for ett sett slik det vises, for eksempel «6 eller flere». */
export const goalText = (p: Pick<Proposal, 'orMore'>, amount: number): string => (p.orMore ? `${amount} eller flere` : `${amount}`);

const FIELD = { vekt: 'reps', assistert: 'reps', kroppsvekt: 'reps', distanse: 'meters', tid: 'seconds' } as const;

/** Vekten de fleste settene ble gjort med. Er det likt, gjelder den siste. */
function mainKg(sets: Past['sets']): number | null {
  const n = (kg: number | null) => sets.filter((s) => s.kg === kg).length;
  return sets.reduce<number | null>((best, s) => (n(s.kg) >= n(best) ? s.kg : best), sets[0]?.kg ?? null);
}

/** Forslaget for i dag. Senker flere regler vekten, gjelder den laveste. «Gjør vondt» stopper alltid økning. */
export function propose(i: Input): Proposal {
  const { type, scale, goal } = i;
  const help = type === 'assistert', field = FIELD[type];
  const poor = i.readiness === 'dårlig';
  const sets = poor ? Math.min(2, goal.sets) : goal.sets;
  const fill = (n: number) => Array<number>(sets).fill(n);
  const past = i.history.filter((p) => p.sets.length);
  const done = past.find((p) => !p.reduced) ?? past[0];
  const alternative = !!i.pain;
  const hurts = i.pain ? 'Gjorde vondt sist. ' : '';

  if (!done) {
    if (i.reference) {
      const kg = roundDown(scale, i.reference.kg * 0.8);
      return { kg, amounts: fill(goal.min), rule: 'tidligere', alternative, reason: `${hurts}Tidligere ${num(i.reference.kg)} kg. Starter 20 % lavere etter pausen.` };
    }
    const left = i.phase === 'rolig' ? 'omtrent 4' : '2–3';
    const find = type === 'kroppsvekt' || type === 'tid' ? `Stopp når du har ${left} reps igjen.` : type === 'distanse' ? 'Finn en vekt du bærer trygt hele veien.' : `Finn ${help ? 'en hjelp' : 'en vekt'} der du har ${left} reps igjen.`;
    return { kg: null, amounts: fill(goal.min), rule: 'første', alternative, reason: `${hurts}Første gang. ${find}` };
  }

  const kg = mainKg(done.sets);
  const lighter = (part: 10 | 20): number | null => {
    if (kg === null) return null;
    if (!help) return Math.min(kg, roundDown(scale, kg * (1 - part / 100)));
    return Array.from({ length: part / 5 }).reduce<number>((k) => stepWeight(scale, k, 1), kg);
  };
  // Et sett med lettere vekt enn de andre regnes som under målet.
  const got = done.sets.map((s) => (kg !== null && s.kg !== null && (help ? s.kg > kg : s.kg < kg) ? 0 : s[field] ?? 0));
  // Reps på en lettere vekt sier ikke at jeg klarer like mange på hovedvekten.
  const onMain = Math.min(...done.sets.filter((s) => s.kg === kg).map((s) => s[field] ?? 0));
  const real = done.sets.map((s, n) => (got[n] === 0 ? Math.min(onMain, s[field] ?? 0) : s[field] ?? 0));
  const feel = exerciseFeel(done.sets);
  const days = Math.floor((i.now - past[0]!.at) / DAY);
  const clip = (n: number) => Math.min(goal.max, Math.max(goal.min, n));
  /** Det jeg faktisk gjorde sist. */
  const held = Array.from({ length: sets }, (_, n) => real[n] ?? real.at(-1)!);
  // Innenfor målet for i dag, men «Gjør vondt» skal aldri gi flere reps.
  const same = held.map((n) => (i.pain ? Math.min(goal.max, n) : clip(n)));
  // Vekten rundes ned til en jeg kan bruke, så nedgangen kan bli større enn prosenten.
  const by = (part: 10 | 20) => (kg === null ? '' : help ? `, ${part === 10 ? 'to' : 'fire'} steg` : `, minst ${part} %`);
  const less = help ? 'mer hjelp' : kg === null ? 'ta det roligere' : 'lavere vekt';

  // 1. Regler som senker. Den laveste vinner, og står de likt, den første.
  const lower: { kg: number | null; rule: Rule; reason: string }[] = [];
  if (poor) lower.push({ kg: lighter(10), rule: 'dårlig', reason: `Dårlig dagsform: ${less} og høyst 2 sett.` });
  if (days >= 28) lower.push({ kg: lighter(20), rule: 'pause28', reason: `${days} dager siden sist: ${less}${by(20)}.` });
  else if (days >= 14) lower.push({ kg: lighter(10), rule: 'pause14', reason: `${days} dager siden sist: ${less}${by(10)}.` });
  if (done.phase === 'rolig' && feel === 'tungt') lower.push({ kg: kg === null ? null : easyStartKg(kg, feel, type, scale), rule: 'tungt', reason: `Tungt i rolig start: ${less}${by(10)}.` });
  const normal = past.filter((p) => !p.reduced && p.phase === 'styrke').slice(0, 2);
  const failed = (p: Past) => p.sets.filter((s) => (s[field] ?? 0) < p.goal.min).length * 2 >= p.sets.length;
  if (normal.length === 2 && normal[0] === done && normal.every(failed) && mainKg(normal[1]!.sets) === kg) {
    lower.push({ kg: lighter(10), rule: 'nedsatt', reason: `Under ${done.goal.min} ${field === 'reps' ? 'reps' : field === 'meters' ? 'meter' : 'sekunder'} to ganger på rad: ${less}${by(10)}.` });
  }
  if (lower.length) {
    const best = lower.reduce((a, b) => (a.kg !== null && b.kg !== null && (help ? b.kg > a.kg : b.kg < a.kg) ? b : a));
    return { kg: best.kg, amounts: same, rule: best.rule, reason: hurts + best.reason, alternative };
  }

  // 2. Rolig start holder igjen, og den første vanlige økten får bare flere sett.
  const back = past[0] !== done && mainKg(past[0]!.sets) !== kg;
  const keep = back ? `Tilbake til ${help ? 'vanlig hjelp' : 'vanlig vekt'}` : help ? 'Samme hjelp' : kg === null ? 'Samme mål' : 'Samme vekt';
  if (i.phase === 'rolig') return { kg, amounts: same, rule: 'rolig', reason: `${hurts}Rolig start: ${keep.toLowerCase()}.`, alternative };
  if (done.phase === 'rolig') {
    return { kg, amounts: same, rule: 'tredje sett', alternative, reason: `${hurts}Rolig start er ferdig: ${keep.toLowerCase()}${goal.sets > done.goal.sets ? `, nå med ${goal.sets} sett` : ''}.` };
  }

  // 3. Dobbel progresjon: først flere reps, så mer vekt.
  if (i.pain) return { kg, amounts: held, rule: 'behold', reason: `${hurts}Ingen økning. Vurder et alternativ.`, alternative };
  // Etter at markeringen er fjernet, kreves én vanlig økt til på samme vekt.
  if (past.slice(0, past.indexOf(done) + 1).some((p) => p.pain)) return { kg, amounts: held, rule: 'etter vondt', reason: `«Gjør vondt» er fjernet: én økt til på ${help ? 'samme hjelp' : kg === null ? 'samme nivå' : 'samme vekt'}.`, alternative };
  const unit = field === 'meters' ? 'meter' : field === 'seconds' ? 'sekunder' : 'reps';
  const hold = `${keep.toLowerCase()} og samme ${field === 'reps' ? 'reps' : `antall ${unit}`}`;
  const full = got.length >= done.goal.sets && got.every((n) => n >= goal.max);
  if (full) {
    if (!mayIncrease(got, done.goal.sets, goal.max, feel)) return { kg, amounts: held, rule: 'behold', reason: `Alle settene nådde målet, men det var tungt: ${hold}.`, alternative };
    if (i.readiness === 'middels') return { kg, amounts: held, rule: 'middels', reason: `Middels dagsform: ${hold}.`, alternative };
    const next = kg === null ? null : stepWeight(scale, kg, help ? -1 : 1);
    if (next !== null && next !== kg) {
      return { kg: next, amounts: fill(goal.min), rule: 'øk', orMore: field === 'reps', alternative, reason: `Alle settene nådde ${goal.max} ${unit}: ${help ? 'mindre hjelp' : 'mer vekt'}.${field === 'reps' ? ' Ta gjerne flere, så lenge du har omtrent 2 igjen.' : ''}` };
    }
    // Tyngste vekt jeg har, eller ingen vekt: flere reps, opp til 20.
    const step = field === 'reps' ? 1 : 5, most = field === 'reps' ? Math.max(MOST_REPS, goal.max) : Infinity;
    const low = Math.min(...real);
    const why = help ? 'Du klarer deg uten hjelp' : kg === null ? 'Alle settene nådde målet' : 'Dette er den tyngste vekten du har';
    return low >= most ? { kg, amounts: fill(most), rule: 'tyngst', alternative, reason: `${why}: senk på 3 sekunder, og hold 1 sekund.` }
      : { kg, amounts: fill(Math.min(most, low + step)), rule: 'tyngst', alternative, reason: `${why}: ${field === 'reps' ? 'én rep mer' : 'litt lenger'}.` };
  }
  // Målet er ikke nådd. Dagsformen går foran svaret fra sist.
  if (i.readiness === 'middels') return { kg, amounts: held, rule: 'middels', reason: `Middels dagsform: ${hold}.`, alternative };
  if (feel === 'tungt') return { kg, amounts: held, rule: 'tungt sist', reason: `Tungt sist: ${hold}.`, alternative };
  const more = (n: number) => Math.min(goal.max, n + (field === 'reps' ? 1 : 5));
  if (field !== 'reps') return { kg, amounts: held.map(more), rule: 'én til', reason: `${keep}, 5 ${unit} lenger.`, alternative };
  if (feel !== null) {
    const top = held.some((n) => n >= goal.max), all = held.every((n) => n >= goal.max);
    return { kg, amounts: held.map(more), rule: 'én til', reason: `${feel === 'lett' ? 'Lett' : 'Passe'} sist: ${keep.toLowerCase()}, ${all ? `${goal.max} reps i alle sett` : `én rep mer i alle sett${top ? `, høyst ${goal.max}` : ''}`}.`, alternative };
  }
  // Uten svar: én rep mer i det svakeste settet. Er flere like svake, gjelder det siste.
  const weakest = held.lastIndexOf(Math.min(...held));
  const amounts = held.map((n, s) => (s === weakest ? more(n) : n));
  return { kg, amounts, rule: 'én til', reason: `${keep}. Prøv ${amounts[weakest]} reps i sett ${weakest + 1}.`, alternative };
}

/** Skiver på hver side av en vanlig stang, tyngst først. Null når vekten ikke går opp. */
export function barPlates(target: number, bar = 20, plates = [25, 20, 15, 10, 5, 2.5, 1.25]): number[] | null {
  let left = Math.round((target - bar) * 500);
  if (left < 0) return null;
  const out: number[] = [];
  for (const p of plates) while (left >= p * 1000) { out.push(p); left -= p * 1000; }
  return left === 0 ? out : null;
}
