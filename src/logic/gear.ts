import { EXERCISES } from '../data/exercises';
import { LADDERS } from '../data/ladders';
import type { Answers, Equipment, TemplateExercise } from '../types';
import { LAST, muchOn, NEVER, sameKind, samePart } from './joints';
import { equipmentAt, hasGear } from './place';
import { type Here, options, targetsAs } from './setup';

type Row = Pick<TemplateExercise, 'id' | 'workoutId' | 'exerciseId'>;
type Loc = Here['loc'];
/** Ett valg: øvelsen i programmet, radene det gjelder, og hva som kan stå der i stedet. Det beste forslaget først. */
export interface GearChange { key: string; from: string; rows: string[]; workouts: string[]; to: string[]; kind: 'mangler' | 'mulig' }

const KNOWN = new Map(EXERCISES.map((e) => [e.id, e]));
const MOST = 4;
/** Nytt utstyr foreslås bare når det er minst like godt egnet som det jeg bruker nå. */
const RANK: Partial<Record<Equipment, number>> = { kettlebell: 1, strikk: 2, kropp: 3 };
const rank = (id: string) => RANK[KNOWN.get(id)!.equipment] ?? 0;
const isPush = (id: string) => LADDERS.push.steps.some((s) => s.id === id);

/** Har stedet alt øvelsen trenger? Egne øvelser appen ikke kjenner, røres ikke. */
export function canDo(id: string, loc: Loc): boolean {
  const e = KNOWN.get(id);
  return !e || (equipmentAt(loc).includes(e.equipment) && hasGear(id, loc));
}

/** Øvelsene i programmet som mangler utstyr. */
export const missingGear = (rows: Row[], loc: Loc): string[] => [...new Set(rows.map((r) => r.exerciseId).filter((id) => !canDo(id, loc)))];

/**
 * Hva en endring i utstyret betyr for programmet. Endrer ingenting selv.
 * Først øvelsene som ikke lenger kan gjøres, så de som kan byttes med noe nytt utstyr gir.
 */
export function gearChanges(rows: Row[], before: Loc, after: Loc, answers: Pick<Answers, 'joints' | 'avoid'> = {}): GearChange[] {
  const here: Here = { id: after.id, answers, loc: after }, { joints = [], avoid = [] } = answers;
  const plan = new Map<string, { id: string; exerciseId: string }[]>();
  for (const r of rows) plan.set(r.workoutId, [...(plan.get(r.workoutId) ?? []), { id: r.id, exerciseId: r.exerciseId }]);
  const inPlan = (id: string) => [...plan].filter(([, l]) => l.some((r) => r.exerciseId === id)).map(([w]) => w);
  const lineup = (w: string) => plan.get(w)!.map((r) => r.exerciseId);
  const out: GearChange[] = [];
  const add = (from: string, workouts: string[], to: string[], kind: GearChange['kind']) => {
    const mine = rows.filter((r) => r.exerciseId === from && workouts.includes(r.workoutId)).map((r) => r.id);
    out.push({ key: `${from}-${workouts.join('-')}`, from, rows: mine, workouts, to: to.slice(0, MOST), kind });
    // De neste forslagene regner med det første valget, så samme øvelse ikke foreslås to ganger i en økt.
    if (to[0] && kind === 'mangler') for (const w of workouts) for (const r of plan.get(w)!) if (mine.includes(r.id)) r.exerciseId = to[0];
  };
  for (const from of missingGear(rows, after)) {
    const lists = inPlan(from).map((w) => ({ w, to: options(from, lineup(w), here).filter((c) => canDo(c, after)) }));
    const shared = lists[0]!.to.filter((c) => lists.every((l) => l.to.includes(c)));
    if (shared.length || lists.length === 1) add(from, lists.map((l) => l.w), shared, 'mangler');
    else for (const l of lists) add(from, [l.w], l.to, 'mangler');
  }
  const gained = EXERCISES.filter((e) => canDo(e.id, after) && !canDo(e.id, before) && !LAST.has(e.id) && !NEVER.has(e.id) && !avoid.includes(e.id));
  for (const from of new Set(rows.map((r) => r.exerciseId))) {
    const e = KNOWN.get(from);
    if (!e || !canDo(from, after) || isPush(from)) continue;
    const workouts = [...new Set(rows.filter((r) => r.exerciseId === from).map((r) => r.workoutId))];
    const to = gained.filter((c) => samePart(c.id, from) && sameKind(c.id, from) && rank(c.id) <= rank(from) && (e.alternatives.includes(c.id) || c.alternatives.includes(from)) && muchOn(c.id, joints).length <= muchOn(from, joints).length && workouts.every((w) => !lineup(w).includes(c.id)))
      .sort((a, b) => rank(a.id) - rank(b.id)).map((c) => c.id);
    if (to.length) add(from, workouts, to, 'mulig');
  }
  return out;
}

/** Radene etter valgene mine. `picks` er fra nøkkelen til den nye øvelsen. To like øvelser i samme økt lages aldri. */
export function withPicks(rows: TemplateExercise[], changes: GearChange[], picks: Record<string, string>): TemplateExercise[] {
  const to = new Map(changes.flatMap((c) => (picks[c.key] ? c.rows.map((id) => [id, picks[c.key]!] as const) : [])));
  const next = rows.map((r) => { const id = to.get(r.id); if (!id) return r; const { slow: _slow, ...rest } = r; return { ...rest, ...targetsAs(id, r), exerciseId: id } as TemplateExercise; });
  return next.map((r, n) => (to.has(r.id) && next.some((x, m) => m !== n && x.workoutId === r.workoutId && x.exerciseId === r.exerciseId && (m < n || !to.has(x.id))) ? rows[n]! : r));
}
/** Er øvelsen alt valgt for en annen i samme økt? */
export const takenBy = (changes: GearChange[], picks: Record<string, string>, c: GearChange, id: string): boolean =>
  changes.some((o) => o.key !== c.key && picks[o.key] === id && o.workouts.some((w) => c.workouts.includes(w)));
