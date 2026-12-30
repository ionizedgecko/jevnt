import type { Step } from '../data/ladders';
import type { Equipment, Exercise, Targets, TemplateExercise } from '../types';
import { exerciseFeel } from './feel';
import type { Past } from './progression';

/** Trinnene som kan gjøres på stedet. */
export function stepsAt(steps: Step[], exercises: Map<string, Pick<Exercise, 'equipment'>>, available: Equipment[]): Step[] {
  return steps.filter((s) => { const e = exercises.get(s.id); return !!e && available.includes(e.equipment) && !(s.bar && available.includes('assistert')); });
}

/** Klar for neste trinn: alle settene med minst 10 reps, eller øverste mål når det er lavere, to økter på rad uten at det var tungt eller vondt. */
export function ladderReady(past: Past[], step: Pick<Step, 'targets'>, timed: boolean): boolean {
  const last = past.filter((p) => !p.reduced).slice(0, 2), top = timed ? step.targets.max : Math.min(10, step.targets.max);
  return last.length === 2 && last.every((p) => {
    const feel = exerciseFeel(p.sets);
    return !p.pain && !p.marked && p.sets.length >= p.goal.sets && p.sets.every((s) => ((timed ? s.seconds : s.reps) ?? 0) >= top) && (timed || feel === 'passe' || feel === 'lett');
  });
}

const targetsOf = ({ sets, min, max, restSec, easySets, easyMin, easyMax, slow }: Targets): Targets => ({ sets, min, max, restSec, easySets, easyMin, easyMax, ...(slow ? { slow } : {}) });

type Row = Pick<TemplateExercise, 'id' | 'workoutId' | 'exerciseId' | 'order'> & Targets;
/** Én stige i ett program. `slow` er rader som alltid gjøres i rolig tempo, ett trinn under resten. */
export interface Swap { row: Row; to: string; targets: Targets }
export interface LadderPlan { swaps: Swap[]; add: { workoutId: string; order: number; to: string; targets: Targets } | null }

/**
 * Hva som endres i programmet når jeg velger et trinn. Finnes et trinn fra stigen, byttes det.
 * Ellers legges det nye inn i økten `after` sier, eller erstatter `instead`.
 */
export function ladderPlan(rows: Row[], steps: Step[], to: string, o: { after: Record<string, string>; instead?: string }): LadderPlan {
  const step = steps.find((s) => s.id === to)!, inLadder = new Set(steps.map((s) => s.id));
  const below = steps[Math.max(0, steps.indexOf(step) - 1)]!.id;
  const change = (row: Row): Swap => (row.slow ? { row, to: below, targets: targetsOf(row) } : { row, to, targets: { ...step.targets, ...(row.exerciseId !== o.instead ? { sets: Math.max(row.sets, step.targets.sets) } : {}) } });
  const goal = (r: Row) => (r.slow ? below : to);
  const present = rows.filter((r) => inLadder.has(r.exerciseId));
  if (present.length) {
    // Samme øvelse skal ikke stå to ganger i én økt.
    const seen = new Set(present.filter((r) => r.exerciseId === goal(r)).map((r) => r.workoutId));
    return { add: null, swaps: present.filter((r) => { if (r.exerciseId === goal(r) || seen.has(r.workoutId)) return false; seen.add(r.workoutId); return true; }).map(change) };
  }
  for (const [workoutId, after] of Object.entries(o.after)) {
    const mine = rows.filter((r) => r.workoutId === workoutId);
    if (mine.length) return { swaps: [], add: { workoutId, order: (mine.find((r) => r.exerciseId === after)?.order ?? mine.length - 1) + 1, to, targets: step.targets } };
  }
  const old = o.instead === undefined ? undefined : rows.find((r) => r.exerciseId === o.instead);
  return { add: null, swaps: old ? [change(old)] : [] };
}
