import type { ExerciseType, SetRow } from '../types';
import { easier, fewerReps, type Proposal } from './progression';
import { isBand, roundDown, type Scale, stepWeight } from './weights';

export interface Values { kg: number | null; reps: number | null; meters: number | null; seconds: number | null }

export interface SuggestInput {
  type: ExerciseType; scale: Scale;
  proposal: Pick<Proposal, 'kg' | 'amounts' | 'kgs'>;
  /** Hvilket arbeidssett det er, fra 0. */
  index: number;
  /** Arbeidssett gjort før dette i økten. */
  current: Pick<SetRow, 'kg' | 'completedAt'>[];
  /** Når jeg markerte «Gjør vondt» i denne økten. */
  painAt?: number;
}

/** Ett sett: vekten jeg nettopp brukte, ellers forslaget. Har noe gjort vondt i dag, blir resten av settene lettere. */
export function suggestSet(i: SuggestInput): Values {
  const weighted = i.type === 'vekt' || i.type === 'assistert' || i.type === 'distanse' || isBand(i.scale);
  // Er settene delt mellom to vekter, følges planen, men aldri tyngre enn det jeg nettopp valgte.
  const split = i.proposal.kgs, plan = split ? split[i.index] ?? split.at(-1)! : null, used = i.current.at(-1)?.kg ?? null;
  let kg = plan === null ? used ?? i.proposal.kg : used === null ? plan : Math.min(plan, used), fewer = false;
  if (i.painAt !== undefined && kg !== null) {
    const help = i.type === 'assistert';
    const before = i.current.flatMap((s) => (s.kg !== null && s.completedAt <= i.painAt! ? [s.kg] : []));
    const low = easier(i.type, i.scale, before.length ? (help ? Math.max(...before) : Math.min(...before)) : i.proposal.kg);
    // Har jeg ingen lettere strikk, blir det færre reps i stedet.
    if (low === null && isBand(i.scale)) fewer = true;
    else kg = low === null ? null : help ? Math.max(kg, low) : Math.min(kg, low);
  }
  const planned = i.proposal.amounts[i.index] ?? i.proposal.amounts.at(-1) ?? 1, amount = fewer ? fewerReps(planned) : planned;
  return {
    kg: weighted ? kg : null,
    reps: i.type === 'distanse' || i.type === 'tid' ? null : amount,
    meters: i.type === 'distanse' ? amount : null,
    seconds: i.type === 'tid' ? amount : null,
  };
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
export function lightMode(position: number, equipment: string, home: boolean, short = false): 'full' | 'ett' | 'ingen' {
  if (equipment === 'bære' || equipment === 'kropp' || equipment === 'strikk') return 'ingen';
  if (short) return 'ett';
  if (home) return position < 2 ? 'ett' : 'ingen';
  return position < 2 ? 'full' : 'ett';
}
/** Antall lette sett for hver måte å varme opp på. */
export const LIGHT = { full: 2, ett: 1, ingen: 0 } as const;
