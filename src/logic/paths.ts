import { EXERCISES } from '../data/exercises';
import { MOST_PATHS, type Path, PATHS, pathOf, type PathStep } from '../data/paths';
import type { Location, PathId, PathState, Readiness, Stage, Targets, TemplateExercise } from '../types';
import { canDo } from './gear';
import { needsBar } from './place';
import { partOf } from './joints';
import type { Proposal } from './progression';

type Loc = Parameters<typeof canDo>[1];
const KNOWN = new Map(EXERCISES.map((e) => [e.id, e]));
/** Så mange økter går det før appen spør igjen etter «Ikke ennå». */
const WAIT = 4;
/** Oppvarmingen som viker for balansen, kortes aldri under dette. */
export const WARM_MIN_SEC = 180;

export const stepAt = (p: Path, key: string | null | undefined): PathStep | undefined => p.steps.find((s) => s.key === key);
const order = (p: Path, key: string) => p.steps.findIndex((s) => s.key === key);
export const active = (list: PathState[] | undefined): PathState[] => (list ?? []).filter((s) => !s.ended);

const barless = (loc: Loc): boolean => loc.id === 'senter' && !!loc.noBar;
/** Trinnene som kan gjøres på stedet. Trinn i kondisjon går overalt. */
export function stepsHere(p: Path, loc: Loc): PathStep[] {
  return p.steps.filter((s) => s.exerciseId === null || (canDo(s.exerciseId, loc) && (!s.noBar || barless(loc))));
}
/** Trinnene som vises. De ekstra med mindre hjelp er bare med når senteret ikke har stang. */
export const shownSteps = (p: Path, locs: Loc[], step?: string): PathStep[] => p.steps.filter((s) => !s.noBar || s.key === step || locs.some(barless));
/** Går rett over på neste trinn, uten å prøve det i ett sett først. */
export const goesStraight = (p: Path, to: PathStep): boolean => !!p.cardio || to.load === 'mer' || !!to.noBar;
/** Trinnet og målet når senteret får eller mister stangen. `here` er stedene der veien er med. */
export function settleBar(s: PathState, here: Loc[]): PathState {
  const p = pathOf(s.id), can = (k: string | null | undefined) => here.some((l) => stepsHere(p, l).some((x) => x.key === k));
  if (s.id !== 'pullup' || !here.length) return s;
  const back = (k: string) => (stepAt(p, k)?.noBar && !here.some(barless) ? 'assistert-pullup' : k);
  let out = s;
  if (s.tryAt != null && !can(s.next)) out = { ...out, tryAt: null, next: null };
  if (back(s.step) !== s.step) out = { ...out, step: back(s.step) };
  else if (!can(s.step) && here.some(barless) && needsBar(stepAt(p, s.step)?.exerciseId ?? '')) out = { ...out, step: 'assistert-10', tryAt: null, next: null, laterAt: null };
  return back(s.goal) !== s.goal ? { ...out, goal: 'pullup' } : out;
}
/** Neste trinn på stedet, opp til målet. Øvelser jeg ikke vil ha, hoppes over. */
export function nextStep(p: Path, s: Pick<PathState, 'step' | 'goal'>, loc: Loc, avoid: string[] = []): PathStep | undefined {
  const at = order(p, s.step), goal = order(p, s.goal);
  return stepsHere(p, loc).find((x) => order(p, x.key) > at && order(p, x.key) <= goal && !(x.exerciseId && avoid.includes(x.exerciseId)));
}
export function stepBelow(p: Path, key: string, loc: Loc, avoid: string[] = []): PathStep | undefined {
  return stepsHere(p, loc).findLast((x) => order(p, x.key) < order(p, key) && !(x.exerciseId && avoid.includes(x.exerciseId)));
}

/** Hvorfor veien ikke kan velges nå. Null når den kan. */
export function blocked(id: PathId, list: PathState[] | undefined): string | null {
  const on = active(list).filter((s) => s.id !== id), same = on.find((s) => pathOf(s.id).part === pathOf(id).part);
  if (same) return `Går ikke sammen med «${pathOf(same.id).name}», som bruker samme del av kroppen.`;
  return on.length >= MOST_PATHS ? `Du følger alt ${MOST_PATHS} veier. Avslutt en av dem først.` : null;
}

/** Én økt sett fra veien. `amount` er reps, sekunder, meter eller minutter. */
export interface PathDay {
  at: number;
  /** Settene på trinnet jeg er på, og på trinnet jeg prøver. */
  now: PathSet[]; next: PathSet[];
  /** Så mange sett programmet sa på trinnet jeg er på. */
  planned: number;
  tungt?: boolean; vondt?: boolean;
  /** Rolig start eller lettere uke. */
  rolig?: boolean;
  /** Kort økt. Den teller verken for eller mot. */
  kort?: boolean;
  form?: Readiness | null;
}
export interface PathSet { amount: number; kg: number | null }
export interface PathRun {
  /** Økter på rad der målet er nådd. */
  run: number;
  /** Første gang trinnet ble klart. */
  reachedAt: number | null;
  up: boolean; down: 'vondt' | 'tungt' | null;
  /** Sett på neste trinn i neste økt. 0 når jeg ikke prøver noe. */
  tries: number;
  /** Alle settene er på neste trinn, og det gikk bra. */
  done: boolean;
  /** Det ble for tungt, så alle settene går tilbake til trinnet jeg er på. */
  back: 'vondt' | 'tungt' | null;
}

/** Regner ut hvor jeg er, fra øktene. Eldste først. Lagrer ingenting. */
export function replay(step: PathStep, next: PathStep | null | undefined, s: Pick<PathState, 'at' | 'startedAt' | 'tryAt' | 'laterAt' | 'kg'>, days: PathDay[]): PathRun {
  const out: PathRun = { run: 0, reachedAt: null, up: false, down: null, tries: 0, done: false, back: null };
  const trying = s.tryAt != null && !!next, need = step.once ? 1 : 2;
  let best: number | null = null;
  for (const d of days.filter((x) => x.at >= s.at && !(trying && x.at >= s.tryAt!))) {
    if (!d.now.length && !d.vondt) continue;
    out.down = null;
    if (d.vondt) { out.run = 0; if (d.at >= s.startedAt) out.down = 'vondt'; continue; }
    if (d.tungt && d.now.some((x) => x.amount < step.targets.min)) { out.run = 0; if (d.at >= s.startedAt) out.down = 'tungt'; continue; }
    if (d.rolig) { out.run = 0; continue; }
    if (d.kort || d.form === 'dårlig') continue;
    const all = (f: (x: PathSet) => boolean) => d.now.length >= d.planned && d.now.every(f);
    const kg = d.now.length ? Math.min(...d.now.map((x) => x.kg ?? 0)) : 0, full = all((x) => x.amount >= step.goal);
    // Med vekt går repsene ned når vekten går opp. Da teller også en tyngre vekt innenfor repsene.
    const hit = step.once ? d.now.some((x) => x.amount >= step.goal)
      : !d.tungt && (step.help !== undefined ? all((x) => x.amount >= step.goal && x.kg !== null && x.kg <= step.help!)
        : step.load === 'mer' ? full && kg >= (s.kg ?? 0)
          : step.load ? full || (best !== null && kg > best && all((x) => x.amount >= step.targets.min)) : full);
    out.run = hit ? out.run + 1 : 0;
    if (hit) best = Math.max(best ?? 0, kg);
    if (out.run >= need) out.reachedAt ??= d.at;
  }
  const waited = s.laterAt == null || days.filter((d) => d.at >= s.laterAt! && d.now.length).length >= WAIT;
  out.up = out.run >= need && waited;
  const last = days.at(-1);
  if (s.laterAt != null && (!last || last.at < s.laterAt)) out.down = null;
  if (!trying) return out;
  out.up = false; out.down = null; out.tries = 1;
  const planned = next!.targets.sets, least = next!.targets.min;
  for (const d of days.filter((x) => x.at >= s.tryAt!)) {
    if (!d.next.length || d.kort) continue;
    if (d.vondt || d.tungt || d.next.some((x) => x.amount * 2 < least)) return { ...out, tries: 0, back: d.vondt ? 'vondt' : 'tungt' };
    if (d.rolig || (d.form && d.form !== 'god') || d.next.length < out.tries || d.next.some((x) => x.amount < least)) continue;
    if (out.tries >= planned) return { ...out, done: true };
    out.tries++;
  }
  return out;
}

const plain = ({ sets, min, max, restSec, easySets, easyMin, easyMax }: Targets): Targets => ({ sets, min, max, restSec, easySets, easyMin, easyMax });
/** Hører raden til veien? Har jeg byttet øvelsen selv etterpå, gjør den ikke det. */
export const onPath = (r: Pick<TemplateExercise, 'path' | 'exerciseId'>, id: PathId): boolean => r.path === id && pathOf(id).steps.some((s) => s.exerciseId === r.exerciseId);

/** Raden slik den skal være på trinnet. Går ikke trinnet på stedet, blir den stående. */
export function rowAt<T extends TemplateExercise>(r: T, s: Pick<PathState, 'id' | 'step'>, loc: Loc): T {
  const p = pathOf(s.id), step = stepAt(p, s.step);
  if (!step?.exerciseId || !onPath(r, s.id)) return r;
  // Push-ups i rolig tempo ligger alltid ett trinn under, med sine egne mål.
  if (r.slow) { const low = p.steps[Math.max(0, p.steps.indexOf(step) - 1)]!.exerciseId!; return low === r.exerciseId ? r : { ...r, exerciseId: low }; }
  if (!stepsHere(p, loc).includes(step)) {
    // Veien er på et trinn med stang et annet sted. Her fortsetter assistert pull-up.
    const low = barless(loc) && needsBar(r.exerciseId) ? stepBelow(p, step.key, loc) : undefined;
    return low ? { ...r, ...plain(low.targets), exerciseId: low.exerciseId! } : r;
  }
  if (r.exerciseId === step.exerciseId && (p.keep || (r.min === step.targets.min && r.max === step.targets.max))) return r;
  return { ...r, ...plain(step.targets), ...(p.id === 'pushup' ? { sets: Math.max(r.sets, step.targets.sets) } : {}), exerciseId: step.exerciseId };
}
/** Raden når jeg begynner på veien. Det som sto der, huskes. */
export function joinRow<T extends TemplateExercise>(r: T, s: Pick<PathState, 'id' | 'step'>, loc: Loc): T {
  const p = pathOf(s.id), step = stepAt(p, s.step)!;
  const was = r.was ?? { exerciseId: r.exerciseId, ...plain(r), ...(r.slow ? { slow: true } : {}) };
  if (p.steps.some((x) => x.exerciseId === r.exerciseId) && p.keep) return rowAt({ ...r, path: s.id, was }, s, loc);
  const { slow: _slow, ...rest } = r;
  return { ...rest, ...plain(step.targets), exerciseId: step.exerciseId!, path: s.id, was } as T;
}
/** Raden når veien avsluttes. Push-up- og pull-up-trinn blir stående som vanlige øvelser. */
export function leaveRow<T extends TemplateExercise>(r: T): T {
  const { path, was, ...rest } = r;
  if (!path) return r;
  const p = pathOf(path), steps = p.steps.map((s) => s.exerciseId);
  // Har jeg byttet øvelsen selv, er det den som gjelder.
  if (!was || !steps.includes(r.exerciseId) || (p.keep && steps.includes(was.exerciseId))) return rest as unknown as T;
  return { ...rest, ...was } as unknown as T;
}

/** Plassen i økten trinnet kan ta, og hva som står der nå. */
export interface Spot { workoutId: string; row: TemplateExercise }
export function spotsIn(p: Path, step: PathStep, rows: TemplateExercise[], others: PathId[] = []): Spot[] {
  const inPath = (id: string) => p.steps.some((s) => s.exerciseId === id);
  const workouts = [...new Set(rows.map((r) => r.workoutId))];
  const spots = workouts.flatMap((w): Spot[] => {
    const mine = rows.filter((r) => r.workoutId === w && !r.afterEasy && !(r.path && others.includes(r.path) && onPath(r, r.path)));
    const have = mine.filter((r) => inPath(r.exerciseId)), here = p.spots[w];
    const own = have.find((r) => r.exerciseId === step.exerciseId) ?? have.findLast(() => !!p.keep);
    if (own) return [{ workoutId: w, row: own }];
    if (!here) return [];
    const free = mine.filter((r) => !r.slow && !(p.id !== 'pullup' && PATHS.some((x) => x.keep && x.steps.some((s) => s.exerciseId === r.exerciseId))));
    const row = here.map((id) => free.find((r) => r.exerciseId === id)).find((r) => r) ?? free.findLast((r) => p.muscles.includes(KNOWN.get(r.exerciseId)?.primary ?? 'biceps'));
    return row ? [{ workoutId: w, row }] : [];
  });
  // Nedtrekk og assistert pull-up står i hver sin økt. Bare den som er nærmest trinnet, følger veien.
  if (p.id !== 'pullup' || spots.length < 2) return spots;
  const own = spots.filter((s) => inPath(s.row.exerciseId));
  return [own.find((s) => s.row.exerciseId === step.exerciseId) ?? own.reduce<Spot | undefined>((a, b) => (!a || p.steps.findIndex((x) => x.exerciseId === b.row.exerciseId) > p.steps.findIndex((x) => x.exerciseId === a.row.exerciseId) ? b : a), undefined) ?? spots.at(-1)!];
}

/** Trinnet programmet alt er på, for push-ups og pull-ups. Det høyeste gjelder. */
export const stepInProgram = (p: Path, rows: Pick<TemplateExercise, 'exerciseId' | 'slow'>[]): PathStep | undefined => (p.keep ? p.steps.findLast((s) => !s.noBar && rows.some((r) => r.exerciseId === s.exerciseId && !r.slow)) : undefined);

/** Legger trinnene inn i øvelsene for økten. Prøver jeg neste trinn, tar det de første settene, så økten ikke blir lengre. */
export function expand(items: TemplateExercise[], states: PathState[] | undefined, tries: Partial<Record<PathId, number>>, off: boolean): TemplateExercise[] {
  return items.flatMap((r): TemplateExercise[] => {
    const s = r.path && !r.slow ? active(states).find((x) => x.id === r.path) : undefined, p = s && pathOf(s.id), step = p && stepAt(p, s!.step);
    if (!s || !p || !step || r.exerciseId !== step.exerciseId) return [r];
    const now: TemplateExercise = { ...r, on: { id: s.id, step: step.key } }, next = s.tryAt != null ? stepAt(p, s.next) : undefined, n = Math.min(tries[s.id] ?? 0, next?.targets.sets ?? 0, r.sets);
    if (off || !next?.exerciseId || !n) return [now];
    if (next.exerciseId === step.exerciseId) return [{ ...now, on: { ...now.on!, next: next.key, tries: n } }];
    const first: TemplateExercise = { ...r, ...plain(next.targets), restSec: r.restSec, id: `${r.id}-neste`, exerciseId: next.exerciseId, sets: n, easySets: n, on: { id: s.id, step: next.key, trying: true } };
    return r.sets > n ? [first, { ...now, sets: r.sets - n, easySets: Math.max(1, r.easySets - n) }] : [first];
  });
}

/** Tar med trinnet i en økt med færre øvelser. Det går foran en øvelse for samme del av kroppen, ellers legges ett trinn til. */
export function keepSteps(picked: TemplateExercise[], all: TemplateExercise[], states: PathState[] | undefined): TemplateExercise[] {
  const mine = all.filter((r) => active(states).some((s) => onPath(r, s.id)) && !picked.some((x) => x.id === r.id)), out = [...picked];
  let added = false;
  for (const r of mine) {
    const part = partOf(r.exerciseId), i = part ? out.findIndex((x) => partOf(x.exerciseId) === part && !x.path) : -1;
    if (i >= 0) out[i] = r;
    else if (!added) { out.push(r); added = true; }
  }
  return out;
}

const HELD = new Set(['øk', 'tyngst', 'tempo', 'variant', 'hopp', 'hopp venter', 'behold']);
/** Forslaget for en øvelse på en vei. Trinnet bestemmer hvor langt det går, så appen foreslår verken tempo, variant eller mer enn målet. */
export function forStep(p: Proposal, on: Stage | undefined, lastKg: number | null): Proposal {
  const path = on && pathOf(on.id), step = path && stepAt(path, on.step);
  if (!on || !path || !step) return p;
  const { tempo: _tempo, variant: _variant, stuck: _stuck, ...rest } = p;
  if (step.load) return p.rule === 'tempo' || p.rule === 'variant' ? { ...rest, amounts: p.amounts.map(() => step.targets.max) } : rest;
  const full = HELD.has(p.rule), cap = Math.max(step.goal, step.targets.max);
  const out: Proposal = { ...rest, amounts: p.amounts.map((n) => (full && p.rule !== 'behold' ? cap : Math.min(cap, n))) };
  if (full && p.rule !== 'behold') {
    delete out.orMore; delete out.kgs;
    if (step.hold && lastKg !== null) out.kg = lastKg;
    out.rule = 'behold'; out.reason = `Du når målet på trinnet: ${step.goalText}.`;
  }
  if (on.trying) return { ...out, orMore: true, ...(p.rule === 'første' ? { reason: 'Ta det rolig, og stopp mens du fortsatt har litt igjen.' } : {}) };
  const next = on.next ? stepAt(path, on.next) : undefined;
  if (!next || !['behold', 'én til', 'tungt sist'].includes(out.rule)) return out;
  // Samme øvelse på begge trinnene: de første settene går litt lenger.
  const more = Math.min(next.goal, step.goal + (path.id === 'poser' ? 5 : 5));
  return { ...out, amounts: out.amounts.map((n, i) => (i < (on.tries ?? 0) ? Math.max(n, more) : n)), reason: `Nytt trinn i ${on.tries === 1 ? 'det første settet' : `de ${on.tries === 2 ? 'to' : on.tries} første settene`}: litt ${path.id === 'poser' ? 'lenger' : 'lengre'} enn før.` };
}

const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const setsText = (n: number) => (n === 1 ? 'ett sett' : n === 2 ? 'to sett' : n === 3 ? 'tre sett' : `${n} sett`);
/** Linjene etter økten. Aldri noe om hva som ikke gikk. */
export function notesFor(p: Path, step: PathStep, next: PathStep | undefined, before: PathRun, after: PathRun, known: boolean): string[] {
  const out: string[] = [];
  if (after.reachedAt !== null && !known) out.push(`Du klarte ${step.did}.`);
  if (next && after.done) out.push(`${cap(next.name)}: nå gjelder det alle settene.`);
  else if (next && after.back) out.push(`Neste gang er alle settene ${step.exerciseId === next.exerciseId ? step.goalText.replace(/^\d+ × /, '') : step.name} igjen. Du kan prøve ${next.name} på nytt senere.`);
  else if (next && after.tries > before.tries && before.tries > 0) out.push(`Det gikk bra. Neste gang blir det ${setsText(after.tries)} på det nye trinnet.`);
  void p;
  return out;
}

/** Balansen i oppvarmingen: sekunder per runde, og hvor mye oppvarmingen før kortes. */
export function balanceRounds(b: { step: string; next?: string; tries?: number }): PathStep[] {
  const p = pathOf('balanse'), now = stepAt(p, b.step), next = stepAt(p, b.next);
  return now ? Array.from({ length: now.targets.sets }, (_, i) => (next && i < (b.tries ?? 0) ? next : now)) : [];
}
/** «Trinn 2 av 6» slik det telles på stedet. */
export function stepNumber(p: Path, key: string, loc: Loc | Location): string {
  const here = stepsHere(p, loc), list = here.some((s) => s.key === key) ? here : shownSteps(p, [loc], key);
  return `Trinn ${list.findIndex((s) => s.key === key) + 1} av ${list.length}`;
}
