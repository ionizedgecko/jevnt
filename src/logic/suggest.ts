import type { ExerciseType, Reference, SetRow } from '../types';
import { num } from './format';
import { roundDown, type Scale, stepWeight } from './weights';

export interface Values { kg: number | null; reps: number | null; meters: number | null; seconds: number | null }
type Prior = Pick<SetRow, 'kg' | 'reps' | 'meters' | 'seconds' | 'type'>;

export interface SuggestInput {
  type: ExerciseType;
  goal: { min: number; max: number };
  /** Hvilket arbeidssett det er, fra 0. */
  index: number;
  /** Arbeidssett gjort i denne økten. */
  current: Prior[];
  /** Arbeidssett fra forrige økt med øvelsen på dette stedet. */
  last: Prior[];
  reference?: Reference;
  scale: Scale;
}

/** Tidligere vekt brukes med 20 % reduksjon, siden den er fra før en pause. */
export function fromReference(ref: Reference, scale: Scale): number {
  return roundDown(scale, ref.kg * 0.8);
}

/** Fase 1: samme som sist. Reglene for økning kommer i fase 2. */
export function suggestSet(i: SuggestInput): Values {
  const prev = i.current.at(-1);
  const last = i.last[i.index] ?? i.last.at(-1);
  const amount = (key: 'reps' | 'meters' | 'seconds') => last?.[key] ?? i.goal.min;
  const weighted = i.type === 'vekt' || i.type === 'assistert' || i.type === 'distanse';
  const kg = prev?.kg ?? last?.kg ?? (i.reference ? fromReference(i.reference, i.scale) : null);
  return {
    kg: weighted ? kg : null,
    reps: i.type === 'distanse' || i.type === 'tid' ? null : amount('reps'),
    meters: i.type === 'distanse' ? amount('meters') : null,
    seconds: i.type === 'tid' ? amount('seconds') : null,
  };
}

/** Kort begrunnelse for forslaget. */
export function reason(i: Pick<SuggestInput, 'type' | 'last' | 'reference' | 'scale'>, easy: boolean): string {
  if (i.last.length) return 'Samme som sist. Juster hvis det føles feil.';
  if (i.reference) {
    const r = i.reference;
    return `Tidligere ${num(r.kg)} kg${r.unconfirmed ? ' (ubekreftet)' : ''}, ${r.text}. Starter 20 % lavere etter pausen.`;
  }
  const left = easy ? 'omtrent 4' : '2–3';
  if (i.type === 'assistert') return `Første gang: finn en hjelp der du har ${left} reps igjen.`;
  if (i.type === 'vekt') return `Første gang: finn en vekt der du har ${left} reps igjen.`;
  if (i.type === 'distanse') return 'Første gang: finn en vekt du bærer trygt hele veien.';
  return `Stopp når du har ${left} reps igjen.`;
}

export interface LightSet { kg: number; reps: number }

/** Lette sett før en øvelse. `full` gjelder de to første øvelsene på treningssenteret. */
export function lightSets(kg: number | null, type: ExerciseType, scale: Scale, mode: 'full' | 'ett' | 'ingen'): LightSet[] {
  if (kg === null || kg <= 0 || mode === 'ingen') return [];
  if (type === 'assistert') return [{ kg: stepWeight(scale, stepWeight(scale, kg, 1), 1), reps: 6 }];
  if (type !== 'vekt') return [];
  const plan = mode === 'full' ? [{ part: 0.5, reps: 8 }, { part: 0.75, reps: 4 }] : [{ part: 0.6, reps: 6 }];
  const sets = plan.map((p) => ({ kg: roundDown(scale, kg * p.part), reps: p.reps }));
  return sets.filter((s, i) => s.kg > 0 && s.kg < kg && s.kg !== sets[i - 1]?.kg);
}

/** Hvor mange lette sett som passer for øvelsens plass i økten. */
export function lightMode(position: number, equipment: string, home: boolean): 'full' | 'ett' | 'ingen' {
  if (equipment === 'bære' || equipment === 'kropp') return 'ingen';
  if (home) return position < 2 ? 'ett' : 'ingen';
  return position < 2 ? 'full' : 'ett';
}
