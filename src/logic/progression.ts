import type { ExerciseType, Phase, Readiness, Reference, SetRow } from '../types';
import { easyStartKg, exerciseFeel, mayIncrease } from './feel';
import { num } from './format';
import { daysBetween } from './week';
import { bandName, bigJump, ceiling, isBand, isBare, isFree, isSplit, lighterKg, roundDown, type Scale, stepWeight } from './weights';

export interface Goal { sets: number; min: number; max: number }

/** Én tidligere økt med øvelsen, på samme sted. */
export interface Past {
  at: number; phase: Phase; goal: Goal;
  /** Bare arbeidssett. Kan være tom når øvelsen ble markert uten at jeg gjorde den. */
  sets: Pick<SetRow, 'type' | 'kg' | 'reps' | 'meters' | 'seconds' | 'feel' | 'rir'>[];
  /** Kort økt eller lett økt. Brukes ikke som grunnlag for neste forslag. */
  reduced?: boolean;
  readiness?: Readiness | null;
  /** Det gjorde vondt i denne økten. */
  pain?: boolean;
  /** Markeringen fra en tidligere økt gjaldt fortsatt da settene ble gjort. */
  marked?: boolean;
  /** Jeg valgte å fortsette eller gå ned ett steg da øvelsen sto stille. */
  chose?: boolean;
  /** Settene ble gjort med rolig tempo på den tyngste vekten. */
  tempo?: boolean;
  /** Programmet sier alltid rolig tempo. */
  slow?: boolean;
}
export interface Input {
  type: ExerciseType; scale: Scale; phase: Phase; goal: Goal; now: number;
  /** Nyeste først. */
  history: Past[];
  /** Når jeg har hatt styrkeøkter, uansett øvelse og sted. Mangler listen, brukes øktene med øvelsen. */
  strength?: number[];
  readiness?: Readiness | null;
  /** Programmet sier alltid rolig tempo. */
  slow?: boolean;
  /** «Gjør vondt» er markert fra før, og markeringen er ikke fjernet. */
  pain?: boolean;
  /** Jeg fjernet markeringen i dag. */
  cleared?: boolean;
  /** Valget mitt i dag når øvelsen står stille. */
  chose?: 'fortsett' | 'ned' | null;
  reference?: Reference;
  /** Øvelsen er ikke gjort på dette senteret. Da foreslås ingen vekt, og den sist brukte er bare en opplysning. */
  other?: { kg: number } | null;
  /** Målet blir stående når det er nådd, også for korte øvelser på tid. */
  steady?: boolean;
  /** Lettere uke: 10 % lavere vekt. */
  easyWeek?: boolean;
  /** Når jeg byttet til stedet. De to første øktene etterpå gir Lett ett vektsteg opp. */
  arrivedAt?: number;
}
export type Rule = 'første' | 'tidligere' | 'vondt' | 'etter vondt' | 'dårlig' | 'lettere uke' | 'etter bytte' | 'pause28' | 'pause14' | 'lenge' | 'tungt' | 'for tungt' | 'nedsatt' | 'rolig' | 'tredje sett'
  | 'tilbake' | 'ned ett steg' | 'øk' | 'tyngst' | 'tempo' | 'variant' | 'behold' | 'tungt sist' | 'middels' | 'én til' | 'hopp' | 'hopp tilbake' | 'hopp venter';
export interface Proposal {
  /** Null når jeg må finne vekten selv, eller øvelsen er uten vekt. */
  kg: number | null;
  /** Vekten i hvert sett, når settene er delt mellom to vekter. Da er `kg` den letteste. */
  kgs?: number[];
  /** Reps, meter eller sekunder for hvert arbeidssett. */
  amounts: number[];
  /** Etter en vektøkning er målet «6 eller flere». */
  orMore?: boolean;
  rule: Rule; reason: string;
  /** Vis en alternativ øvelse først. */
  alternative: boolean;
  /** Øvelsen bør hvile, så alternativet er hovedforslaget. */
  rest?: boolean;
  /** Tre vanlige økter på rad uten fremgang. Jeg velger hva som skal skje. */
  stuck?: boolean;
  /** Senk på 3 sekunder, og hold 1 sekund. */
  tempo?: boolean;
  /** Også rolig tempo er blitt for lett. Foreslå en tyngre variant. */
  variant?: boolean;
}

const MOST_REPS = 20;
/** Så mange økter går det før en mye tyngre vekt prøves igjen. */
const WAIT = 4;
/** Færre reps enn dette med den tyngre vekten betyr at den er for tung ennå. */
const TOO_FEW = 5;
const COUNT = ['null', 'én', 'to', 'tre', 'fire', 'fem'];
/** Målene når tempoet blir roligere på den tyngste vekten. */
const SLOW = { min: 10, max: 15 };
/** Målet for ett sett slik det vises, for eksempel «6 eller flere». */
export const goalText = (p: Pick<Proposal, 'orMore'>, amount: number): string => (p.orMore ? `${amount} eller flere` : `${amount}`);

export const FIELD = { vekt: 'reps', assistert: 'reps', kroppsvekt: 'reps', distanse: 'meters', tid: 'seconds' } as const;

/** Vekten de fleste settene ble gjort med. Er det likt, gjelder den siste. */
function mainKg(sets: Past['sets']): number | null {
  const n = (kg: number | null) => sets.filter((s) => s.kg === kg).length;
  return sets.reduce<number | null>((best, s) => (n(s.kg) >= n(best) ? s.kg : best), sets[0]?.kg ?? null);
}

/** Noen sett ble gjort uten vekt, og noen med. */
const mixedBare = (scale: Scale, sets: Past['sets']): boolean => isBare(scale) && sets.some((s) => s.kg === 0) && sets.some((s) => !!s.kg);
/** Da bygger neste forslag på det tyngste settet jeg fullførte med god kontroll, altså med minst nedre repsgrense. */
function controlledKg(p: Past): number {
  const ok = p.sets.flatMap((s) => (s.kg !== null && (s.reps ?? 0) >= p.goal.min ? [s.kg] : []));
  return Math.max(0, ...ok);
}

/** Etter så mange dager uten øvelsen gjelder regelen også når treningen ellers har hatt korte opphold. */
const LONG_AWAY = 56;

/** Pausen mellom to økter med øvelsen. Uten styrkeøkter gir 14 dager 10 % og 28 dager 20 %. Har jeg trent ellers, gir 28 dager uten øvelsen 10 %. */
export function pauseBetween(from: number, to: number, strength: number[]): { days: number; part: 0 | 10 | 20; own: boolean } {
  const times = [from, ...strength.filter((t) => t > from && t < to).sort((a, b) => a - b), to];
  const longest = Math.max(...times.slice(1).map((t, n) => daysBetween(times[n]!, t)));
  const all = daysBetween(from, to);
  if (longest >= 28) return { days: longest, part: 20, own: false };
  if (all >= LONG_AWAY || (all >= 28 && longest < 14)) return { days: all, part: 10, own: true };
  return { days: longest, part: longest >= 14 ? 10 : 0, own: false };
}

/** Omtrent 30 % færre reps, når det ikke finnes noe lettere. */
export const fewerReps = (n: number): number => Math.min(n, Math.max(5, Math.round(n * 0.7)));

/** Et stort hopp i vekt som er i gang: settene med den tyngre vekten, og settene med den gamle. */
function splitOf(scale: Scale, done: Past, past: Past[]): { low: number; high: number; heavy: Past['sets']; light: Past['sets'] } | null {
  const all = done.sets.flatMap((s) => (s.kg === null ? [] : [s.kg])), high = Math.max(0, ...all), low = high ? stepWeight(scale, high, -1) : 0;
  const at = (p: Past, kg: number) => p.sets.filter((s) => s.kg === kg);
  if (isSplit(scale, done.sets)) return { low, high, heavy: at(done, high), light: at(done, low) };
  // Stoppet jeg etter de tunge settene, er byttet fortsatt i gang.
  if (low >= high || !bigJump(scale, low) || all.length !== done.sets.length || at(done, high).length !== all.length || all.length >= done.goal.sets) return null;
  const before = past.slice(past.indexOf(done) + 1).find((p) => !p.reduced);
  return before && at(before, low).length ? { low, high, heavy: at(done, high), light: at(before, low) } : null;
}

const touched = (p: Past) => !!p.pain || !!p.marked;

/** En vekt som er minst 10 % lettere, for resten av settene når noe gjør vondt nå. Null når det ikke finnes. */
export function easier(type: ExerciseType, scale: Scale, kg: number | null): number | null {
  if (kg === null) return null;
  if (type === 'assistert') return stepWeight(scale, stepWeight(scale, kg, 1), 1);
  const low = roundDown(scale, kg * 0.9);
  return low > 0 && low < kg ? low : isBare(scale) && kg > 0 ? 0 : null;
}

/** Så lenge holdes øvelser på tid uten vekt, før en tyngre variant foreslås. */
const MOST_SECONDS = 45;

/** Vet ikke appen hvilke vekter jeg har, foreslår den bare vekter jeg har brukt før. */
function known(p: Proposal, i: Input): Proposal {
  if (!isFree(i.scale) || p.kg === null || (p.kg === 0 && isBare(i.scale))) return p;
  const used = i.history.flatMap((h) => h.sets.flatMap((s) => (s.kg === null ? [] : [s.kg]))), kg = p.kg;
  if (used.includes(kg)) return p;
  const last = i.history.find((h) => h.sets.length)?.sets.at(-1)?.kg ?? i.reference?.kg ?? null, up = last !== null && kg > last;
  const lower = up ? undefined : used.filter((k) => k < kg).sort((a, b) => b - a)[0];
  if (lower !== undefined) return { ...p, kg: lower };
  const since = last === null ? '' : ` Sist: ${last === 0 ? 'uten vekt' : `${num(last)} kg`}.`;
  return { ...p, kg: null, reason: up ? `Klar for litt tyngre. Velg neste vekt du har.${since}` : `${p.reason} Velg en lettere vekt du har.${since}` };
}

/** Forslaget for i dag. Rolige sett og sett i vanlig tempo har hver sin fremgang, men «Gjør vondt» gjelder begge. */
export function propose(i: Input): Proposal {
  const p = known(decide({ ...i, history: i.history.filter((h) => !!h.slow === !!i.slow || h.pain || h.marked) }), i);
  return i.slow ? { ...p, tempo: true } : p;
}

/** Senker flere regler vekten, gjelder den laveste. «Gjør vondt» stopper alltid økning. */
function decide(i: Input): Proposal {
  const { type, scale, goal } = i;
  const help = type === 'assistert', field = FIELD[type];
  const poor = i.readiness === 'dårlig';
  const sets = poor ? Math.min(2, goal.sets) : goal.sets;
  const fill = (n: number) => Array<number>(sets).fill(n);
  const past = i.history.filter((p) => p.sets.length);
  const done = past.find((p) => !p.reduced) ?? past[0];
  const strength = i.strength ?? i.history.map((p) => p.at);
  const alternative = !!i.pain;
  /** Vondt i de to siste øktene: da skal øvelsen hvile. */
  const twice = !!i.pain && !!i.history[0]?.pain && !!i.history[1]?.pain;
  const restText = 'Gjorde vondt to økter på rad. Velg gjerne noe annet, og spør lege eller fysioterapeut hvis det fortsetter.';
  const hurts = i.pain ? (i.history[0]?.pain ? 'Gjorde vondt sist. ' : 'Markert med «Gjør vondt». ') : '';

  /** Strikk: 1 er lett, 2 er middels og 3 er tung. */
  const band = isBand(scale), weightWord = band ? 'strikk' : 'vekt', named = (k: number) => (k === 0 && isBare(scale) ? 'uten vekt' : band ? `${bandName(k)} strikk` : `${num(k)} kg`);

  if (!done) {
    if (band) return { kg: roundDown(scale, 0), amounts: fill(goal.min), rule: 'første', alternative, rest: twice, reason: twice ? restText : `${hurts}Første gang. Start med den letteste strikken du har, og stopp når du har ${i.phase === 'rolig' ? 'omtrent 4' : '2–3'} reps igjen.` };
    if (i.other) {
      return { kg: null, amounts: fill(goal.min), rule: 'første', alternative, rest: twice, reason: twice ? restText : `${hurts}Nytt senter, og maskinene kan være ulike. Finn ${help ? 'en hjelp' : 'en vekt'} der du har ${i.phase === 'rolig' ? 'omtrent 4' : '2–3'} reps igjen. Sist brukt på et annet senter: ${num(i.other.kg)} kg${help ? ' hjelp' : ''}.` };
    }
    if (i.reference) {
      const kg = roundDown(scale, i.reference.kg * 0.8);
      return { kg, amounts: fill(goal.min), rule: 'tidligere', alternative, rest: twice, reason: twice ? restText : `${hurts}Tidligere ${num(i.reference.kg)} kg${i.reference.unconfirmed ? ' (ubekreftet)' : ''}. Starter minst 20 % lavere etter pausen.` };
    }
    const left = i.phase === 'rolig' ? 'omtrent 4' : '2–3';
    const find = type === 'tid' ? 'Stopp mens du fortsatt har litt krefter igjen.' : type === 'kroppsvekt' ? `Stopp når du har ${left} reps igjen.` : type === 'distanse' ? 'Finn en vekt du bærer trygt hele veien.' : `Finn ${help ? 'en hjelp' : 'en vekt'} der du har ${left} reps igjen.`;
    return { kg: null, amounts: fill(goal.min), rule: 'første', alternative, rest: twice, reason: twice ? restText : `${hurts}Første gang. ${find}` };
  }

  // Øvelsen kan være gjort før strikkene ble lagt inn, eller med en strikk jeg ikke har lenger.
  const split = splitOf(scale, done, past), own = split?.light ?? done.sets;
  const mixed = mixedBare(scale, done.sets);
  const kg = band ? roundDown(scale, mainKg(done.sets) ?? 0) : split?.low ?? (mixed ? controlledKg(done) : mainKg(done.sets));
  const lowest = band && roundDown(scale, 0) === kg;
  /** Er a lettere enn b? For assistert pull-up er mer hjelp lettere. */
  const lighter = (a: number, b: number) => (help ? a > b : a < b);
  const down = (from: number | null, part: 10 | 20): number | null => {
    if (from === null) return null;
    if (!help) return Math.min(from, roundDown(scale, from * (1 - part / 100)));
    return Array.from({ length: part / 5 }).reduce<number>((k) => stepWeight(scale, k, 1), from);
  };
  /** Når noe var for tungt eller gjorde vondt, er «uten vekt» neste steg under den letteste vekten. */
  const lighten = (from: number | null, part: 10 | 20): number | null => (from === null || help ? down(from, part) : lighterKg(scale, from, from * (1 - part / 100)));
  const bare = isBare(scale);
  // Et sett med lettere vekt enn de andre regnes som under målet.
  const got = own.map((s) => (kg !== null && s.kg !== null && lighter(s.kg, kg) ? 0 : s[field] ?? 0));
  // Reps på en lettere vekt sier ikke at jeg klarer like mange på hovedvekten.
  const onMain = Math.min(...own.filter((s) => s.kg === kg).map((s) => s[field] ?? 0));
  const real = own.map((s, n) => (got[n] === 0 ? Math.min(onMain, s[field] ?? 0) : s[field] ?? 0));
  const feel = exerciseFeel(done.sets);
  /** Det jeg faktisk gjorde sist. Sett jeg lot være fordi det gjorde vondt, regnes ikke som svake. */
  const held = Array.from({ length: sets }, (_, n) => real[n] ?? (done.pain ? Math.max(...real) : real.at(-1)!));
  const same = held.map((n) => Math.min(goal.max, Math.max(goal.min, n)));
  // Vekten rundes ned til en jeg kan bruke, så nedgangen kan bli større enn prosenten.
  const less = (next: number | null, part: 10 | 20) => (kg === null ? 'ta det roligere' : band ? (lighter(next!, kg) ? 'lettere strikk' : sets < goal.sets ? 'færre sett' : 'færre reps, for du har ingen lettere strikk') : !lighter(next!, kg) ? bare ? 'ta det roligere' : 'det finnes ingen lettere vekt, så ta det roligere' : bare && next === 0 ? 'uten vekt'
    : help ? `mer hjelp, ${part === 10 ? 'to' : 'fire'} steg` : `lavere vekt, minst ${part} %`);

  /** Jeg er alt i gang med rolig tempo på den tyngste vekten. */
  const slow = !!i.slow || !band && !!done.tempo && field === 'reps' && i.phase === 'styrke' && (kg === null || stepWeight(scale, kg, help ? -1 : 1) === kg);
  // 1. Regler som senker. Den laveste vinner, og står de likt, den første.
  const lower: { kg: number | null; rule: Rule; reason: string }[] = [];
  const lowering = (rule: Rule, why: string, part: 10 | 20, next = down(kg, part)) => lower.push({ kg: next, rule, reason: `${why}: ${less(next, part)}.` });

  // «Gjør vondt»: aldri vekten som gjorde vondt. Etter at markeringen er fjernet, kreves én vanlig økt til på den lavere vekten.
  const first = i.history.findIndex(touched);
  const after = !i.pain && (!!i.cleared || (first >= 0 && first <= i.history.indexOf(done)));
  let rest = twice;
  if (i.pain || after) {
    const chain = first >= 0 && (first === 0 || after) ? i.history.slice(first) : [];
    const end = chain.findIndex((p) => !touched(p));
    const hurt = (end < 0 ? chain : chain.slice(0, end)).find((p) => p.pain);
    const weights = hurt?.sets.flatMap((s) => (s.kg === null ? [] : [s.kg])) ?? [];
    // I et stort hopp var det den tyngre vekten som var ny, så da er den gamle trygg å gå tilbake til.
    const hurtKg = !weights.length ? kg : hurt && isSplit(scale, hurt.sets) ? Math.max(...weights) : mixedBare(scale, hurt?.sets ?? []) ? Math.min(...weights.filter((w) => w > 0)) : weights.reduce((a, b) => (lighter(b, a) ? b : a));
    let next = kg;
    if (hurt) {
      const low = lighten(hurtKg, 10);
      next = kg !== null && low !== null && lighter(kg, low) ? kg : low;
    } else if (!done.marked) next = lighten(kg, 10);
    // Uten noe lettere å tilby er alternativet hovedforslaget.
    const none = hurt !== undefined && (next === null || !lighter(next, hurtKg!) || (next === 0 && !help && !bare));
    const fresh = !!i.history[0]?.pain || !done.marked;
    if (i.pain) {
      if (none && !band) rest = true;
      lower.push({
        kg: none && !band ? (bare && kg === 0 ? 0 : null) : next, rule: 'vondt', reason: twice ? restText
          : band ? (!fresh ? `${hurts}Ingen økning.` : `${hurts.trim().replace(/\.$/, '')}: ${none || !lighter(next!, kg!) ? 'færre reps, for du har ingen lettere strikk' : 'lettere strikk'}.`)
          : none ? `${hurts}Det finnes ikke noe lettere å foreslå, så velg alternativet.`
            : fresh ? `${hurts.trim().replace(/\.$/, '')}: ${help ? 'mer hjelp, to steg' : bare && next === 0 ? 'uten vekt' : 'lavere vekt, minst 10 %'}.` : `${hurts}Ingen økning.`,
      });
    } else lower.push({ kg: none ? kg : next, rule: 'etter vondt', reason: `«Gjør vondt» er fjernet: én økt til på ${help ? 'samme hjelp' : kg === null ? 'samme nivå' : band ? 'samme strikk' : 'den lavere vekten'}.` });
  }
  if (poor) lowering('dårlig', 'Dårlig dagsform, høyst 2 sett', 10);
  if (i.easyWeek) lowering('lettere uke', 'Lettere uke, halvparten av settene', 10);
  const pause = pauseBetween(past[0]!.at, i.now, strength);
  if (pause.own) {
    const next = down(kg, 10);
    lower.push({ kg: next, rule: 'lenge', reason: band && !lighter(next!, kg!) ? 'Lenge siden sist: færre reps i dag, for du har ingen lettere strikk.' : kg === null ? 'Lenge siden sist: ta det litt roligere i dag.' : !lighter(next!, kg) ? 'Lenge siden sist: ta det litt roligere i dag. Det finnes ingen lettere vekt.' : `Lenge siden sist: litt ${help ? 'mer hjelp' : 'lettere'} i dag.` });
  } else if (pause.part) lowering(pause.part === 20 ? 'pause28' : 'pause14', `${pause.days} dager uten styrkeøkt`, pause.part);
  if (done.phase === 'rolig' && feel === 'tungt') lowering('tungt', 'Tungt i rolig start', 10, kg === null ? null : easyStartKg(kg, feel, type, scale));
  // Var noen sett uten vekt, og det var tungt, går forslaget ett steg ned fra det tyngste.
  else if (mixed && feel === 'tungt') lowering('tungt', 'Tungt sist', 10, stepWeight(scale, Math.max(...done.sets.map((s) => s.kg ?? 0)), -1));
  // Sett jeg lot være fordi det gjorde vondt, er ikke under målet.
  const failed = (p: Past) => { const l = p === done ? own : p.sets; return l.filter((s) => (s[field] ?? 0) < p.goal.min).length * 2 >= (p.pain ? Math.max(p.goal.sets, l.length) : l.length); };
  const unit = field === 'meters' ? 'meter' : field === 'seconds' ? 'sekunder' : 'reps';
  const normal = past.filter((p) => !p.reduced && p.phase === 'styrke').slice(0, 2);
  // Med den letteste strikken bygges repsene opp igjen i stedet.
  if (normal[0] === done && !lowest && failed(done)) {
    const under = `under ${done.goal.min} ${unit}`;
    if (feel === 'tungt') lowering('for tungt', `Tungt og ${under}`, 10, lighten(kg, 10));
    else if (normal.length === 2 && failed(normal[1]!) && mainKg(normal[1]!.sets) === kg) lowering('nedsatt', `U${under.slice(1)} to ganger på rad`, 10, lighten(kg, 10));
  }
  if (lower.length) {
    const best = lower.reduce((a, b) => (a.kg !== null && b.kg !== null && lighter(b.kg, a.kg) ? b : a));
    // Lavere vekt gir plass til nedre repsgrense, men «Gjør vondt» gir aldri flere reps.
    const less = band && !lighter(best.kg!, kg!) && (best.rule === 'vondt' ? !!i.history[0]?.pain || !done.marked : ['pause14', 'pause28', 'lenge', 'tungt'].includes(best.rule) || ((best.rule === 'dårlig' || best.rule === 'lettere uke') && goal.sets <= sets));
    const amounts = less ? held.map(fewerReps) : i.pain || after ? held.map((n) => Math.min(goal.max, n)) : best.kg !== null && kg !== null && lighter(best.kg, kg) ? same : held;
    return { kg: best.kg, amounts, rule: best.rule, reason: rest || best.rule === 'vondt' ? lower[0]!.reason : hurts + best.reason, alternative, rest, ...(slow && best.kg === kg ? { tempo: true } : {}) };
  }

  // 2. Rolig start holder igjen, og den første vanlige økten får bare flere sett.
  const back = past[0] !== done && mainKg(past[0]!.sets) !== kg;
  const keep = back ? `Tilbake til ${help ? 'vanlig hjelp' : `vanlig ${weightWord}`}` : help ? 'Samme hjelp' : bare && kg === 0 ? 'Fortsatt uten vekt' : kg === null ? 'Samme mål' : `Samme ${weightWord}`;
  if (i.phase === 'rolig') return { kg, amounts: same, rule: 'rolig', reason: `Rolig start: ${keep.toLowerCase()}.`, alternative };
  if (done.phase === 'rolig') {
    return { kg, amounts: same, rule: 'tredje sett', alternative, reason: `Rolig start er ferdig: ${keep.toLowerCase()}${goal.sets > done.goal.sets ? `, nå med ${goal.sets} sett` : ''}.` };
  }

  // Er neste vekt mye tyngre, byttes ett sett om gangen, så vekten aldri hopper i alle settene samtidig.
  const jump = bigJump(scale, kg), above = jump ? stepWeight(scale, kg!, 1) : 0;
  const light = held.map((n) => Math.min(ceiling(scale, kg, goal.max), Math.max(goal.min, n)));
  /** Forslaget med `count` tunge sett først. `reps` er det jeg klarte i de tunge settene sist. */
  const heavyFirst = (count: number, reps: number[], rule: Rule, reason: string): Proposal => {
    const n = Math.min(count, sets), want = (s: number) => Math.min(goal.max, Math.max(goal.min, reps[s] ?? goal.min));
    return { kg: n === sets ? above : kg, ...(n === sets ? {} : { kgs: Array.from({ length: sets }, (_, s) => (s < n ? above : kg!)) }), amounts: light.map((l, s) => (s < n ? want(s) : l)), orMore: true, rule, reason, alternative };
  };
  const asSets = (n: number) => `${n === 1 ? 'ett sett' : `${COUNT[n] ?? n} sett`} med ${num(above)} kg`;
  if (split) {
    const reps = split.heavy.map((s) => s.reps ?? 0), n = reps.length, again = `${asSets(Math.min(n, sets))} en gang til`;
    if (reps.some((r) => r < Math.min(TOO_FEW, goal.min))) return { kg, amounts: light, rule: 'hopp tilbake', alternative, reason: `${num(above)} kg ble for tungt ennå: tilbake til ${num(kg!)} kg. Prøv igjen tidligst etter ${COUNT[WAIT]} økter.` };
    if (i.readiness === 'middels') return heavyFirst(n, reps, 'middels', `Middels dagsform: ${again}.`);
    if (reps.some((r) => r < goal.min)) return heavyFirst(n, reps, 'hopp', `Ikke ${goal.min} reps ennå: ${again}.`);
    if (feel === 'tungt') return heavyFirst(n, reps, 'hopp', `Tungt sist: ${again}.`);
    return n + 1 >= sets ? heavyFirst(sets, reps, 'øk', `Det gikk bra: nå ${num(above)} kg i alle settene. Ta gjerne flere reps, så lenge du har 2–3 igjen.`)
      : heavyFirst(n + 1, reps, 'hopp', `Det gikk bra: nå ${asSets(n + 1)}. Ta så mange reps som går med 2–3 igjen.`);
  }
  /** Så mange økter det er igjen før den tyngre vekten prøves på nytt. */
  const bad = jump ? past.findIndex((p) => p.sets.some((s) => s.kg !== null && s.kg >= above && (!!p.pain || (s.reps ?? 0) < Math.min(TOO_FEW, goal.min)))) : -1;
  const wait = bad < 0 ? 0 : Math.max(0, WAIT - past.slice(0, bad).filter((p) => !p.reduced).length);
  const FIRST = 'Stort hopp til neste vekt. Prøv den i ett sett først.';

  // 3. Valget jeg tok fordi øvelsen sto stille.
  if (i.chose === 'ned' && kg !== null) return { kg: stepWeight(scale, kg, help ? 1 : -1), amounts: same, rule: 'ned ett steg', alternative, reason: `${band ? 'Lettere strikk' : `Ett steg ${help ? 'mer hjelp' : 'ned'}`} for å bygge opp igjen.` };

  const hold = `${keep.toLowerCase()} og samme ${field === 'reps' ? 'reps' : `antall ${unit}`}`;
  const middling = i.readiness === 'middels';
  const harder = kg === null ? null : stepWeight(scale, kg, help ? -1 : 1);
  // 4. Etter en pause: Lett gir ett steg per økt, til jeg er tilbake på gammel vekt.
  const old = !middling && feel === 'lett' ? weightBeforePause(past, strength, lighter, i.reference) : null;
  if (old !== null && harder !== null && harder !== kg && !lighter(old, harder) && !wait) {
    if (jump) return heavyFirst(1, [], 'hopp', FIRST);
    return { kg: harder, amounts: held, rule: 'tilbake', alternative, ...(past.find((p) => mainKg(p.sets) === harder)?.tempo && stepWeight(scale, harder, help ? -1 : 1) === harder ? { tempo: true } : {}), reason: `Lett etter pausen: ett steg ${help ? 'mindre hjelp' : 'opp'} mot ${named(old)}, samme ${unit}.` };
  }

  // 5. Dobbel progresjon: først flere reps, så mer vekt.
  const slowMax = i.slow ? goal.max : SLOW.max;
  /** Er neste vekt mye tyngre, trengs flere reps før jeg går opp. */
  const most = field === 'reps' ? ceiling(scale, kg, goal.max) : goal.max;
  const top = slow ? slowMax : most;
  const full = got.length >= done.goal.sets && got.every((n) => n >= top);
  const heaviest = harder === kg;
  // De to første øktene etter et bytte av sted: Lett gir ett steg opp, også før øvre grense er nådd.
  const since = i.arrivedAt === undefined ? [] : past.filter((p) => !p.reduced && p.at >= i.arrivedAt!);
  if (!full && !slow && !middling && !i.chose && most === goal.max && feel === 'lett' && since[0] === done && since.length <= 2 && !since.some(touched) && harder !== null && harder !== kg) {
    return { kg: harder, amounts: held, rule: 'etter bytte', alternative, reason: `Lett etter byttet: ett steg ${help ? 'mindre hjelp' : 'opp'}, samme ${unit}.` };
  }
  const next = ((): Proposal => {
    if (full) {
      if (!mayIncrease(got, done.goal.sets, top, feel)) return { kg, amounts: held, rule: 'behold', reason: `Alle settene nådde målet, men det var tungt: ${hold}.`, alternative };
      if (middling) return { kg, amounts: held, rule: 'middels', reason: `Middels dagsform: ${hold}.`, alternative };
      if (slow) return { kg, amounts: held, rule: 'variant', variant: !i.chose, alternative, reason: `${slowMax} rolige reps i alle settene${i.chose ? `: ${hold}` : '. Nå er det på tide med en tyngre variant'}.` };
      if (jump && wait) return { kg, amounts: light, rule: 'hopp venter', alternative, reason: `${num(above)} kg ${past[bad]!.pain ? 'gjorde vondt' : 'ble for tungt'} sist. Hold ${num(kg!)} kg i ${wait === 1 ? 'denne økten' : `${COUNT[wait]} økter til`} før du prøver igjen.` };
      if (jump) return heavyFirst(1, [], 'hopp', FIRST);
      if (!heaviest) {
        return { kg: harder, amounts: fill(goal.min), rule: 'øk', orMore: field === 'reps', alternative, reason: `Alle settene nådde ${most} ${unit}: ${help ? 'mindre hjelp' : band ? 'neste strikk' : bare && kg === 0 ? 'nå med den letteste vekten' : 'mer vekt'}.${field === 'reps' ? ' Ta gjerne flere, så lenge du har omtrent 2 igjen.' : ''}` };
      }
      if (i.steady) return { kg, amounts: same, rule: 'behold', reason: `Målet er nådd: samme antall ${unit}.`, alternative };
      // Tyngste vekt jeg har, eller ingen vekt: flere reps, opp til 20.
      const step = field === 'reps' ? 1 : 5, last = field === 'reps' ? Math.max(MOST_REPS, goal.max) : kg === null ? Math.max(MOST_SECONDS, goal.max) : Infinity;
      const low = Math.min(...real);
      if (band) return low >= last ? { kg, amounts: held, rule: 'behold', reason: `${last} reps i alle settene med den tyngste strikken du har. Ta kortere tak for å gjøre det tyngre.`, alternative }
        : { kg, amounts: fill(Math.min(last, low + 1)), rule: 'tyngst', reason: 'Dette er den tyngste strikken du har: én rep mer. Du kan også ta kortere tak.', alternative };
      const why = help ? 'Du klarer deg uten hjelp' : kg === null ? 'Alle settene nådde målet' : 'Dette er den tyngste vekten du har';
      if (low >= last && field !== 'reps') return { kg, amounts: held, rule: 'variant', variant: !i.chose, alternative, reason: `Alle settene nådde ${last} ${unit}${i.chose ? `: ${hold}` : '. Nå er det på tide med en tyngre variant'}.` };
      return low >= last ? { kg, amounts: fill(SLOW.min), rule: 'tempo', tempo: true, orMore: true, alternative, reason: `Alle settene nådde ${last} reps: nå roligere tempo.` }
        : { kg, amounts: fill(Math.min(last, low + step)), rule: 'tyngst', alternative, reason: `${why}: ${field === 'reps' ? 'én rep mer' : 'litt lenger'}.` };
    }
    // Målet er ikke nådd. Dagsformen går foran svaret fra sist.
    if (middling) return { kg, amounts: held, rule: 'middels', reason: `Middels dagsform: ${hold}.`, alternative };
    if (feel === 'tungt') return { kg, amounts: held, rule: 'tungt sist', reason: `Tungt sist: ${hold}.`, alternative };
    // På den tyngste vekten kan jeg alt ha gjort flere reps enn øvre grense. Da går målet ikke ned igjen.
    const limit = slow ? Math.max(slowMax, ...held) : heaviest && field === 'reps' ? Math.min(MOST_REPS, Math.max(goal.max, ...held)) : most;
    const more = (n: number) => Math.min(limit, n + (field === 'reps' ? 1 : 5));
    if (field !== 'reps') return { kg, amounts: held.map(more), rule: 'én til', reason: `${keep}, 5 ${unit} lenger.`, alternative };
    if (most > goal.max && held.every((n) => n >= goal.max)) return { kg, amounts: held.map(more), rule: 'én til', reason: `Neste vekt er ${num(harder!)} kg, og det er et stort hopp. Bygg opp til ${most} reps først.`, alternative };
    if (feel !== null) {
      const top = held.some((n) => n >= limit), all = held.every((n) => n >= limit);
      return { kg, amounts: held.map(more), rule: 'én til', reason: `${feel === 'lett' ? 'Lett' : 'Passe'} sist: ${keep.toLowerCase()}, ${all ? `${limit} reps i alle sett` : `én rep mer i alle sett${top ? `, høyst ${limit}` : ''}`}.`, alternative };
    }
    // Uten svar: én rep mer i det svakeste settet. Er flere like svake, gjelder det siste.
    const weakest = held.lastIndexOf(Math.min(...held));
    const amounts = held.map((n, s) => (s === weakest ? more(n) : n));
    return { kg, amounts, rule: 'én til', reason: `${keep}. Prøv ${amounts[weakest]} reps i sett ${weakest + 1}.`, alternative };
  })();
  if (slow) next.tempo = true;
  const moving = next.rule === 'øk' || next.rule === 'tempo' || next.rule === 'variant' || next.rule === 'hopp' || next.rule === 'hopp venter';
  return !i.steady && !middling && !i.chose && !moving && !(band && heaviest) && standsStill(past, field) ? { ...next, stuck: true } : next;
}

/** Vekten fra før den siste pausen, så lenge jeg ikke er tilbake på den. Gjelder ikke når noe har gjort vondt. */
function weightBeforePause(past: Past[], strength: number[], lighter: (a: number, b: number) => boolean, reference?: Reference): number | null {
  for (let n = 0; n < past.length; n++) {
    const newer = past[n]!, older = past[n + 1];
    if (touched(newer)) return null;
    if (older && !pauseBetween(older.at, newer.at, strength).part) continue;
    const before = past.slice(n + 1).find((p) => !p.reduced) ?? older;
    if (before && touched(before)) return null;
    const old = before ? mainKg(before.sets) : reference?.kg ?? null;
    const reached = past.slice(0, n + 1).some((p) => { const k = mainKg(p.sets); return k !== null && old !== null && !lighter(k, old); });
    return old === null || reached ? null : old;
  }
  return null;
}

/** Tre vanlige økter på rad med samme vekt og ingen flere reps. Dårlige og middels dager hoppes over, og et valg starter tellingen på nytt. */
export function standsStill(past: Past[], field: 'reps' | 'meters' | 'seconds'): boolean {
  const run: Past[] = [];
  for (const p of past) {
    if (p.reduced || p.readiness === 'dårlig' || p.readiness === 'middels') continue;
    if (p.phase !== 'styrke' || touched(p)) return false;
    // Avsluttet jeg før alle settene var gjort, sier ikke økten noe om fremgangen.
    if (p.sets.length < p.goal.sets && !p.chose) continue;
    run.push(p);
    if (run.length === 3) break;
    if (p.chose) return false;
  }
  if (run.length < 3 || run.some((p) => mainKg(p.sets) !== mainKg(run[0]!.sets) || !!p.tempo !== !!run[0]!.tempo)) return false;
  // Byttes vekten ett sett om gangen, blir det færre reps i alt uten at øvelsen står stille.
  if (run.some((p) => (p.sets[0]?.kg ?? 0) > (p.sets.at(-1)?.kg ?? 0) * 1.2)) return false;
  const total = (p: Past) => p.sets.reduce((sum, s) => sum + (s[field] ?? 0), 0);
  return run.slice(0, 2).every((p) => total(p) <= total(run[2]!));
}

/** En vekt som gjorde vondt. */
export interface Hurt { kg: number; at: number }

/** Samme dato tre måneder tidligere. Finnes ikke datoen, brukes den siste i måneden. */
export function threeMonthsBefore(now: number): number {
  const d = new Date(now), day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() - 3);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d.setHours(0, 0, 0, 0);
}

/**
 * Vekten har gjort vondt de siste tre månedene. Er vekten i dag tyngre enn den, gjelder det bare til jeg har klart den uten vondt.
 * Det er bare en beskjed, og sperrer ingenting.
 */
export function painNote(i: { type: ExerciseType; kg: number | null; hurt: Hurt[]; past: Past[]; now: number }): (Hurt & { heavier: boolean }) | null {
  const { kg } = i;
  if (kg === null) return null;
  const heavier = (a: number, b: number) => (i.type === 'assistert' ? a < b : a > b);
  const recent = i.hurt.filter((h) => h.at >= threeMonthsBefore(i.now)).sort((a, b) => b.at - a.at);
  const same = recent.find((h) => h.kg === kg);
  if (same) return { ...same, heavier: false };
  const passed = (h: Hurt) => i.past.some((p) => p.at > h.at && !p.pain && p.sets.some((s) => s.kg !== null && !heavier(h.kg, s.kg)));
  const below = recent.find((h) => heavier(kg, h.kg) && !passed(h));
  return below ? { ...below, heavier: true } : null;
}
