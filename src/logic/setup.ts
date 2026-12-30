import { EXERCISES } from '../data/exercises';
import { extraOf } from '../data/extras';
import { GUIDES } from '../data/guides';
import { BODY_TIPS, JOINT_LOAD, JOINT_TIPS } from '../data/joints';
import { LADDERS, PULL_AFTER } from '../data/ladders';
import type { Move } from '../data/moves';
import type { Answers, Exercise, FocusArea, HomeGear, Joint, Location, Phase, RoutinePart, Targets } from '../types';
import { estimateMinutes } from './estimate';
import { equipmentAt, hasGear } from './place';
import { goalFor } from './plan';
import { planFor, secondsOf, stepsOf } from './routine';
import { LIGHT, lightMode } from './suggest';

/** Et sted slik det er før forslaget: øktene, og listene for oppvarming og tøying. */
export interface BaseWorkout { id: string; name: string; items: ({ exerciseId: string } & Targets)[]; routines: { part: RoutinePart; moves: Move[] }[] }
export interface BasePlace { id: string; workouts: BaseWorkout[]; /** Runder med tøying som standard. */ rounds: number; stretch?: { sec?: number; rounds?: number } }
export interface PlanRow { key: string; exerciseId: string; targets: Targets; /** Øvelsen som sto der før. */ from: string; why?: string; focus?: boolean; afterEasy?: boolean }
export interface PlanWorkout { id: string; name: string; rows: PlanRow[]; /** Det som er tatt ut eller kortet ned. */ out: string[]; /** Deler av kroppen som ikke er med. */ missing: string[]; spin: boolean; stretch: Stretch }
export type Stretch = { sec?: number; rounds?: number } | null;
export interface PlacePlan { id: string; workouts: PlanWorkout[] }
export interface Proposal { places: PlacePlan[]; main: string; days: number; start: 'rolig' | 'vanlig'; cardio: number; notes: string[] }

const KNOWN = new Map(EXERCISES.map((e) => [e.id, e]));
const ex = (id: string) => KNOWN.get(id)!;
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const and = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} og ${l.at(-1)}`);

export type Part = 'Knebøy eller beinpress' | 'Hofteøvelse' | 'Press' | 'Trekk';
const PART: Partial<Record<Exercise['primary'], Part>> = { 'forside lår': 'Knebøy eller beinpress', 'bakside lår': 'Hofteøvelse', sete: 'Hofteøvelse', bryst: 'Press', rygg: 'Trekk' };
export const partOf = (id: string): Part | null => PART[ex(id).primary] ?? null;

/** Bare en del av bevegelsen, eller trinn som er for lette eller for tunge. Foreslås bare når alt annet er valgt bort. */
const LAST = new Set(['larcurl', 'beinspark', 'hofte-ut-maskin', 'beinloft-side', 'puteklem', 'heng', 'skulderblad-heng', 'senkefase', 'pullup', 'pushup', 'pushup-lav-benk', 'steg-opp', 'skulderbladtrekk']);
/** Foreslås aldri i stedet for en annen. */
const NEVER = new Set(['utrotasjon-kabel', 'utrotasjon-side', 'omvendt-flyes', 'ett-bein', 'handklem']);
/** Omtrent hvor krevende øvelsen er, fra 1 til 5. Brukes når to øvelser belaster leddene like mye. */
const LEVEL: Record<string, number> = { 'pushup-vegg': 1, puteklem: 1, 'pushup-hoy-benk': 2, 'pushup-lav-benk': 4, pushup: 5, 'kneboy-stol': 2, 'glute-bridge-gulv': 1, 'glute-bridge-ett-bein': 2, 'hoftehinge-ett-bein': 2, 'kabel-pull-through': 2, 'beinloft-side': 1, 'hofte-ut-maskin': 2, larcurl: 2, beinspark: 2, skulderbladtrekk: 1, 'handkle-roing': 2, 'strikk-roing': 2, 'dead-bug': 2, pallof: 2, 'sideplanke-kne': 2, 'tahev-sittende': 1, tahev: 2, sidehev: 2, heng: 3, pullup: 5, senkefase: 4 };
const level = (id: string) => LEVEL[id] ?? 3;
const isPush = (id: string) => LADDERS.push.steps.some((s) => s.id === id), isPull = (id: string) => LADDERS.pull.steps.some((s) => s.id === id);

/** Samlet belastning på leddene: 1 for litt og 2 for mye. */
export const loadOn = (id: string, joints: Joint[]): number => joints.reduce((n, j) => n + ({ litt: 1, mye: 2, ingen: 0 }[JOINT_LOAD[id]?.[j] ?? 'ingen']), 0);
export const jointsHit = (id: string, joints: Joint[]): Joint[] => joints.filter((j) => JOINT_LOAD[id]?.[j]);

const NAMES: Record<Joint, RegExp> = { kne: /kn[æe]/i, hofte: /hofte/i, ankel: /ankl/i, fot: /føtter/i, rygg: /rygg/i, nakke: /nakke/i, skulder: /skuldre/i, albue: /albue/i, håndledd: /håndledd|hender/i, fingre: /fingre|hender/i };
/** Hva som kan tilpasses for leddene. Bruker rådet i forklaringen til øvelsen når det finnes. */
export function careTips(id: string, joints: Joint[]): { joint: Joint; grade: 'litt' | 'mye'; tip: string }[] {
  const said = [...(GUIDES[id]?.joints ?? '').matchAll(/([A-ZÆØÅ][a-zæøå ]*): (.*?)(?= [A-ZÆØÅ][a-zæøå ]*: |$)/g)];
  return jointsHit(id, joints).map((joint) => ({ joint, grade: JOINT_LOAD[id]![joint]!, tip: said.find((m) => NAMES[joint].test(m[1]!))?.[2] ?? (ex(id).equipment === 'kropp' ? BODY_TIPS[joint] : undefined) ?? JOINT_TIPS[joint] }));
}

const EXTRA: Record<FocusArea, string[]> = {
  bein: ['larcurl', 'beinspark', 'steg-opp', 'kneboy-stol'], sete: ['hofte-ut-maskin', 'beinloft-side', 'glute-bridge-gulv'], rygg: ['roing-bryststotte', 'enarms-roing', 'skulderbladtrekk'],
  bryst: ['skra-brystpress', 'floor-press', 'pushup-knestaende', 'pushup-hoy-benk'], skuldre: ['sidehev', 'omvendt-flyes', 'utrotasjon-side'], mage: ['pallof', 'dead-bug', 'sideplanke-kne'],
};
const AREA: Record<FocusArea, Exercise['primary'][]> = { bein: ['forside lår', 'bakside lår'], sete: ['sete'], rygg: ['rygg'], bryst: ['bryst'], skuldre: ['skuldre'], mage: ['mage'] };

/** Målene når en øvelse kommer inn på plassen til en annen. */
export function targetsAs(id: string, t: Targets): Targets {
  const e = ex(id), sets = t.sets, easySets = Math.min(t.sets, t.easySets), make = (min: number, max: number, restSec: number): Targets => ({ sets, min, max, restSec, easySets, easyMin: min, easyMax: max });
  const step = [...LADDERS.push.steps, ...LADDERS.pull.steps.slice(2)].find((s) => s.id === id)?.targets, extra = extraOf(id);
  if (step) return { ...make(step.min, step.max, step.restSec), ...(t.slow ? { slow: true } : {}) };
  if (extra && !partOf(id)) return make(extra.min, extra.max, extra.restSec);
  if (e.type === 'tid') return make(15, 30, 45);
  if (e.type === 'distanse') return make(20, 30, 75);
  if (e.type === 'kroppsvekt') return make(8, 15, 60);
  // Fra reps til reps med vekt beholdes målet. Ellers brukes et vanlig, moderat mål.
  return t.min >= 5 && t.max <= 15 && !t.slow ? { ...t, easySets } : make(8, 12, 90);
}

export interface Here { id: string; answers: Pick<Answers, 'joints' | 'avoid'>; loc: Pick<Location, 'id'> & Partial<Pick<Location, 'has' | 'dumbbells' | 'band'>> }
/** Øvelser som kan stå i stedet, den beste først: minst belastning, så nærmest i vanskelighet. */
export function options(id: string, inWorkout: string[], h: Here, o: { all?: boolean; other?: string[] } = {}): string[] {
  const { joints = [], avoid = [] } = h.answers, part = partOf(id), others = inWorkout.filter((x) => x !== id), gear = equipmentAt(h.loc);
  const fits = (c: string) => c !== id && !NEVER.has(c) && !others.includes(c) && !avoid.includes(c) && gear.includes(ex(c).equipment) && hasGear(c, h.loc)
    && !(isPush(c) && others.some(isPush)) && (part ? partOf(c) === part : ex(c).primary === ex(id).primary);
  const found = EXERCISES.map((e) => e.id).filter(fits), first = found.filter((c) => !LAST.has(c));
  const place = (c: string) => { const n = ex(id).alternatives.indexOf(c); return n < 0 ? 99 : n; };
  const score = (c: string) => [loadOn(c, joints), Math.abs(level(c) - level(id)), Number(!!o.other?.includes(c)), Number(ex(c).primary !== ex(id).primary), place(c)];
  const sort = (l: string[]) => l.sort((a, b) => { const x = score(a), y = score(b), i = x.findIndex((n, k) => n !== y[k]); return i < 0 ? 0 : x[i]! - y[i]!; });
  return o.all ? [...sort(first), ...sort(found.filter((c) => LAST.has(c)))] : first.length ? sort(first) : sort(found);
}

const routineMinutes = (moves: Move[], stretch: { sec?: number; rounds?: number } | undefined, rounds: number, switchSec?: number) => Math.round(secondsOf(stepsOf(planFor(moves, stretch?.rounds ?? rounds, stretch?.sec)), switchSec) / 60);
/** Runder og sekunder for tøyingen. Null lar det jeg har fra før, stå. */
export function stretchFor(size: Answers['stretch'], rounds: number): Stretch {
  if (!size) return null;
  return size === 'vanlig' ? {} : size === 'lang' ? { rounds: rounds + 1 } : rounds > 1 ? { rounds: 1 } : { sec: 20 };
}
/** Anslått tid for økten, med oppvarming og tøying. */
export function minutesOf(w: PlanWorkout, base: BasePlace, phase: Phase, switchSec?: number): number {
  const b = base.workouts.find((x) => x.id === w.id)!, rows = w.rows.filter((r) => phase === 'styrke' || !r.afterEasy);
  return estimateMinutes(rows.map((r, n) => ({ targets: r.targets, perSide: ex(r.exerciseId).perSide, lightSets: LIGHT[lightMode(n, ex(r.exerciseId).equipment, base.id !== 'senter')], ...(ex(r.exerciseId).type === 'tid' && extraOf(r.exerciseId) ? { setSec: goalFor(r.targets, phase).max * 2 + 15 } : {}) })),
    b.routines.filter((r) => r.part !== 'kondisjon' || w.spin).map((r) => ({ part: r.part, minutes: routineMinutes(r.moves, r.part === 'toying' ? w.stretch ?? base.stretch : undefined, base.rounds, switchSec) })), phase).total;
}

/** Delene av kroppen økten skulle hatt med, men som mangler. */
export function missingParts(w: Pick<PlanWorkout, 'rows'>, base: BaseWorkout): Part[] {
  const has = new Set(w.rows.map((r) => partOf(r.exerciseId)));
  return [...new Set(base.items.map((i) => partOf(i.exerciseId)))].filter((p): p is Part => !!p && !has.has(p));
}

export const missingText = (p: Part, avoid: string[]): string => `${p} er ikke med. ${avoid.some((id) => partOf(id) === p) ? 'Du har valgt bort øvelsene som passer her' : 'Utstyret til den mangler'}, så denne delen av kroppen trenes ikke i økten.`;

/** Delene som mangler etter at jeg selv har endret forslaget. */
const missingNow = (w: PlanWorkout, base: BasePlace, avoid: string[], gone: Part | null): string[] => missingParts(w, base.workouts.find((x) => x.id === w.id)!).map((p) => w.missing.find((t) => t.startsWith(p)) ?? (p === gone ? `${p} er ikke med. Du har tatt den ut, så denne delen av kroppen trenes ikke i økten.` : missingText(p, avoid)));
/** Jeg bytter en øvelse i forslaget. */
export function swapRow(w: PlanWorkout, row: PlanRow, to: string, base: BasePlace, avoid: string[]): PlanWorkout {
  const back = to === row.from, next: PlanRow = { ...row, exerciseId: to, targets: targetsAs(to, row.targets), why: back ? undefined : `Du har valgt den i stedet for ${low(ex(row.exerciseId).name)}.` };
  const out = { ...w, rows: w.rows.map((r) => (r === row ? next : r)) };
  return { ...out, missing: missingNow(out, base, avoid, partOf(row.exerciseId)) };
}
/** Jeg tar ut en øvelse fra forslaget. */
export function removeRow(w: PlanWorkout, row: PlanRow, base: BasePlace, avoid: string[]): PlanWorkout {
  const out = { ...w, rows: w.rows.filter((r) => r !== row), out: [...w.out, `${ex(row.exerciseId).name}: du har tatt den ut.`] };
  return { ...out, missing: missingNow(out, base, avoid, partOf(row.exerciseId)) };
}

export interface Known { /** Push-up-trinnet jeg er på. */ push?: string; pull?: string; places: string[]; main: string; days: number; locations: Here['loc'][]; switchSec?: number }

/** Spørsmålene i rekkefølge. Utstyr spørres det bare om når svaret betyr noe. */
export const STEPS = ['sted', 'dager', 'start', 'ledd', 'mal', 'fokus', 'tid', 'erfaring', 'utstyr', 'toying', 'kondisjon'] as const;
export type Step = (typeof STEPS)[number];
export function stepsFor(a: Answers): Step[] {
  return STEPS.filter((s, n) => n < 4 || (a.mode === 'tilpasset' && (s !== 'utstyr' || !!a.places?.some((p) => p === 'hjemme' || p === 'uten'))));
}
/** Bare svarene som gjelder nå. Det jeg svarte før jeg ombestemte meg, tas ikke med. */
export function cleanAnswers(a: Answers): Answers {
  const { mode, places, main, days, start, joints, avoid, goal, focus, time, experience, gear, stretch, cardio } = a, asked = stepsFor(a);
  const all: Answers = { mode, places: places?.length ? places : undefined, main: places && main && places.includes(main) ? main : places?.[0], days, start, joints: joints?.length ? joints : undefined, avoid: avoid?.length ? avoid : undefined,
    ...(mode === 'tilpasset' ? { goal, focus, time, experience, stretch, cardio, gear: asked.includes('utstyr') ? gear : undefined } : {}) };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined)) as unknown as Answers;
}

/** Hjemme uten vekter er det samme som «Uten utstyr». */
export function placesFor(a: Answers, known: Pick<Known, 'main'>): { ids: string[]; main: string; bare: boolean } {
  const bare = !!a.gear && !a.gear.includes('stang') && !a.gear.includes('manualer'), as = (id: string) => (id === 'hjemme' && bare ? 'uten' : id);
  const chosen = a.places?.length ? a.places : [known.main], main = as(a.main && chosen.includes(a.main) ? a.main : chosen[0]!);
  return { ids: [main, ...new Set(chosen.map(as).filter((id) => id !== main))], main, bare: bare && chosen.includes('hjemme') };
}
/** Hva svarene sier om utstyret. Uten svar beholdes det som står der. */
export function placeWith(a: Answers, loc: Here['loc']): Here['loc'] {
  if (!a.gear) return loc;
  const on = (g: HomeGear) => a.gear!.includes(g);
  if (loc.id === 'uten') return { ...loc, band: on('strikk') };
  return loc.id === 'hjemme' ? { ...loc, has: Object.fromEntries((['stang', 'manualer', 'strikk', 'pullupstang', 'tredemølle', 'sykkel'] as const).map((g) => [g, on(g)])) } : loc;
}

const NAME: Record<string, string> = { senter: 'Treningssenter', hjemme: 'Hjemme', uten: 'Uten utstyr' };

/** Lager forslaget. Starter alltid med standardøktene for stedet, og endrer ingenting i databasen. */
export function propose(a: Answers, bases: BasePlace[], known: Known): Proposal {
  const { ids, main, bare } = placesFor(a, known), days = a.days ?? known.days, start = a.start ?? 'rolig', cardio = a.cardio ? { ingen: 0, litt: 1, mer: 2 }[a.cardio] : a.goal === 'kondisjon' ? 2 : 0;
  const push = a.experience === 'ny' && !known.push ? 'pushup-hoy-benk' : known.push, notes: string[] = [];
  if (!a.places?.length) notes.push(`Sted er ikke valgt: ${NAME[main]}.`);
  if (!a.days) notes.push(`Dager er ikke valgt: ${days} i uka.`);
  if (bare) notes.push('Du har verken stang eller manualer hjemme, så programmet uten utstyr brukes.');
  if (days === 1) notes.push('Én dag: økt A den ene uka og økt B den neste.');
  if (days === 4) notes.push('Fire dager: 2 sett per øvelse, så uka ikke blir for tung. Tren gjerne høyst to dager på rad.');
  if (cardio) notes.push(`Kondisjon: ${cardio === 1 ? 'én egen, rolig økt' : 'to egne, rolige økter'} på 20 minutter i uka. De teller ikke som styrkeøkter.`);
  const places = ids.flatMap((id) => { const base = bases.find((b) => b.id === id); return base ? [placePlan(a, base, placeWith(a, known.locations.find((l) => l.id === id) ?? { id }), { ...known, push, days, cardio })] : []; });
  return { places, main, days, start, cardio, notes };
}

function placePlan(a: Answers, base: BasePlace, loc: Here['loc'], k: Known & { cardio: number }): PlacePlan {
  const joints = a.joints ?? [], avoid = a.avoid ?? [], here: Here = { id: base.id, answers: { joints, avoid }, loc }, gear = equipmentAt(loc), used: string[] = [];
  const workouts = base.workouts.map((b): PlanWorkout => {
    const out: string[] = [], w: PlanWorkout = { id: b.id, name: b.name, out, missing: [], spin: b.routines.some((r) => r.part === 'kondisjon' && r.moves.length > 0) && loc.has?.sykkel !== false && a.cardio !== 'ingen', stretch: stretchFor(a.stretch ?? (a.goal === 'bevegelighet' ? 'lang' : undefined), base.rounds),
      rows: b.items.map(({ exerciseId, ...targets }, n) => ({ key: `${b.id}-${n}`, exerciseId, from: exerciseId, targets: { ...targets } })) };
    const ids = () => w.rows.map((r) => r.exerciseId), drop = (r: PlanRow) => { w.rows = w.rows.filter((x) => x !== r); };
    const swap = (r: PlanRow, to: string, why: string) => { r.targets = targetsAs(to, r.targets); r.exerciseId = to; r.why = `I stedet for ${low(ex(r.from).name)}: ${why}`; };
    /** Den første øvelsen for hver del av kroppen er hovedøvelsen. Resten er tilleggsøvelser. */
    const isMain = (r: PlanRow) => { const p = partOf(r.exerciseId); return !!p && w.rows.find((x) => partOf(x.exerciseId) === p) === r; };

    // Trinnet mot push-ups er felles for alle steder. Øvelsen i rolig tempo ligger ett trinn under.
    const steps = LADDERS.push.steps.map((s) => s.id), at = k.push ? steps.indexOf(k.push) : -1;
    if (at >= 0) for (const r of w.rows) if (isPush(r.exerciseId)) { const to = steps[Math.max(0, r.targets.slow ? at - 1 : at)]!; if (to !== r.exerciseId) { r.exerciseId = to; r.from = to; } }
    if (loc.band && gear.length === 1) for (const r of w.rows) if (r.exerciseId === 'handkle-roing' && !avoid.includes('strikk-roing')) swap(r, 'strikk-roing', 'du har strikk.');

    for (const r of [...w.rows]) {
      const no = avoid.includes(r.exerciseId), lacks = !gear.includes(ex(r.exerciseId).equipment) || !hasGear(r.exerciseId, loc);
      if (!no && !lacks) continue;
      const to = options(r.exerciseId, ids(), here, { other: used })[0], why = no ? 'du har valgt den bort' : 'utstyret mangler';
      if (to) swap(r, to, `${why}.`);
      else { out.push(`${ex(r.from).name}: ${why}, og ingen annen øvelse passer.`); drop(r); }
    }
    if (a.goal === 'armer') {
      const step = k.push ?? 'pushup-knestaende', r = w.rows.find((x) => x.exerciseId === 'manualpress');
      if (r && !w.rows.some((x) => isPush(x.exerciseId)) && !avoid.includes(step)) swap(r, step, 'målet er push-ups.');
      const after = PULL_AFTER[b.id], to = k.pull ?? 'heng';
      if (after && hasGear(to, loc) && !avoid.includes(to) && !w.rows.some((x) => isPull(x.exerciseId))) {
        const i = w.rows.findIndex((x) => x.from === after), t = LADDERS.pull.steps.find((s) => s.id === to)!.targets;
        w.rows.splice(i < 0 ? w.rows.length : i + 1, 0, { key: `${b.id}-trinn`, exerciseId: to, from: to, targets: { ...t }, why: 'Første trinn mot pull-ups. Stangen må sitte fast og tåle kroppsvekten din.' });
      }
    }
    for (const r of [...w.rows]) {
      const now = loadOn(r.exerciseId, joints);
      if (!now) continue;
      const hit = jointsHit(r.exerciseId, joints), to = options(r.exerciseId, ids(), here, { other: used })[0];
      if (to && loadOn(to, joints) < now) swap(r, to, `belaster ${and(hit)} mindre.`);
      else if (!isMain(r)) { out.push(`${ex(r.from).name}: belaster ${and(hit)}. Den er en tilleggsøvelse, og ingen annen for samme del av kroppen belaster mindre.`); drop(r); }
    }
    // En tilleggsøvelse som fortsatt belaster leddet litt etter byttet, kan stå. Rådet vises i forslaget.
    if (a.focus) {
      const f = EXTRA[a.focus].filter((id) => gear.includes(ex(id).equipment) && hasGear(id, loc) && !ids().includes(id) && !avoid.includes(id) && !(isPush(id) && ids().some(isPush)) && !jointsHit(id, joints).some((j) => JOINT_LOAD[id]![j] === 'mye')).sort((x, y) => loadOn(x, joints) - loadOn(y, joints))[0];
      if (f) w.rows.push({ key: `${b.id}-fokus`, exerciseId: f, from: f, targets: targetsAs(f, { sets: 2, min: 10, max: 15, restSec: 60, easySets: 2, easyMin: 10, easyMax: 15 }), focus: true, afterEasy: true, why: `Ekstra fokus på ${a.focus}. Kommer etter rolig start.` });
      else {
        const r = w.rows.find((x) => AREA[a.focus!].includes(ex(x.exerciseId).primary));
        if (r) { r.targets = { ...r.targets, sets: r.targets.sets + 1 }; r.focus = true; r.why = `${r.why ? `${r.why} ` : ''}Ett sett ekstra, for fokus på ${a.focus}.`; }
        else out.push(`Fokus på ${a.focus}: ingen øvelse passer sammen med de andre svarene.`);
      }
    }
    if (k.days === 4) for (const r of w.rows) r.targets = { ...r.targets, sets: Math.min(2, r.targets.sets) };

    const limit = a.time;
    if (limit) {
      const over = () => minutesOf(w, base, 'styrke', k.switchSec) > limit + 3, why = `økten skal vare omtrent ${limit} minutter`;
      if (over() && w.spin) { w.spin = false; out.push(`Spinning: ${why}.`); }
      const keep = (r: PlanRow) => a.goal === 'armer' && isPull(r.exerciseId);
      while (over()) {
        const small = w.rows.filter((r) => !r.focus && !isMain(r)), r = small.filter((x) => !keep(x)).at(-1) ?? small.at(-1);
        if (!r) break;
        drop(r); out.push(`${ex(r.from).name}: ${why}.`);
      }
      const short = stretchFor('kort', base.rounds)!;
      if (over() && JSON.stringify(w.stretch) !== JSON.stringify(short)) { w.stretch = short; out.push('Tøyingen er kortet ned.'); }
      if (over()) { const r = w.rows.find((x) => x.afterEasy); if (r) { drop(r); out.push(`${ex(r.exerciseId).name}: fokusøvelsen fikk ikke plass.`); } }
      if (over() && w.rows.some((r) => r.targets.sets > 2)) { for (const r of w.rows) r.targets = { ...r.targets, sets: Math.min(2, r.targets.sets) }; out.push('2 sett i stedet for 3, for å holde tiden.'); }
      if (over()) out.push('Kortere blir ikke økten uten å ta ut en hovedøvelse. Bruk «Bare 20 min» på travle dager.');
    }
    w.missing = missingParts(w, b).map((p) => missingText(p, avoid));
    used.push(...ids());
    return w;
  });
  // Tøyingen gjelder hele stedet, så den korteste brukes i begge øktene.
  const cut = workouts.find((w) => w.out.includes('Tøyingen er kortet ned.'))?.stretch;
  if (cut) for (const w of workouts) if (!w.out.includes('Tøyingen er kortet ned.')) { w.stretch = cut; w.out.push('Tøyingen er kortet ned.'); }
  return { id: base.id, workouts };
}
