import type { Cardio, CardioClock, CardioStep, CardioType, Joint, Phase, Readiness, Session } from '../types';
import { isStrength } from './plan';
import { dateKey, weekStart } from './week';

export const CARDIO_TYPES: CardioType[] = ['rolig', 'kort', 'intervaller', '4x4', 'fri'];
export const ACTIVITIES = ['sykkel', 'ellipsemaskin', 'romaskin', 'gange', 'trapper', 'løping', 'svømming'];
/** Det som vanligvis finnes hjemme. Alt kan velges likevel. */
const AT_HOME = ['sykkel', 'gange'];
const BARE = ['gange', 'løping'];

const EASY_START = 20, EASY_STEP = 5, EASY_MAX = 45;
const INTERVALS = { intervaller: { rounds: 6, work: 60, rest: 120 }, '4x4': { rounds: 4, work: 240, rest: 180 } };
const WARM = 600, COOL = 300;
/** Så mange lette intervalløkter må til før 4 × 4 foreslås. */
export const NEEDED = 4;

/** Stegene på klokken. Fri økt har ingen, og teller oppover. */
export function cardioSteps(type: CardioType, minutes: number): CardioStep[] {
  if (type === 'fri') return [];
  if (type === 'rolig' || type === 'kort') return [{ kind: 'rolig', sec: minutes * 60 }];
  const { rounds, work, rest } = INTERVALS[type];
  // Etter siste runde går det rett over i den rolige avslutningen.
  return [{ kind: 'varm', sec: WARM }, ...Array.from({ length: rounds }, (_, i): CardioStep[] => [{ kind: 'jobb', sec: work }, ...(i < rounds - 1 ? [{ kind: 'pause' as const, sec: rest }] : [])]).flat(), { kind: 'ned', sec: COOL }];
}

const sum = (steps: CardioStep[]) => steps.reduce((n, s) => n + s.sec, 0);
export const plannedMinutes = (steps: CardioStep[]): number => Math.round(sum(steps) / 60);

export interface CardioState {
  /** Millisekunder i gang, uten pauser. Stopper når siste steg er ferdig. */
  elapsed: number;
  index: number; step: CardioStep | null; next: CardioStep | null;
  /** Millisekunder igjen av steget. Null når klokken teller oppover. */
  left: number | null;
  done: boolean; running: boolean;
  /** Runden jeg er i eller nettopp har gjort, og hvor mange det er. */
  round: number; rounds: number;
}

/** Hvor jeg er akkurat nå. Regnes ut fra tiden, så klokken er riktig også etter at appen har vært lukket. */
export function cardioState(c: Pick<Cardio, 'steps' | 'clock'>, now: number): CardioState {
  const raw = c.clock.elapsed + (c.clock.since === null ? 0 : Math.max(0, now - c.clock.since));
  const rounds = c.steps.filter((s) => s.kind === 'jobb').length;
  if (!c.steps.length) return { elapsed: raw, index: 0, step: null, next: null, left: null, done: false, running: c.clock.since !== null, round: 0, rounds: 0 };
  let end = 0;
  for (const [index, step] of c.steps.entries()) {
    end += step.sec * 1000;
    if (raw < end) {
      return { elapsed: raw, index, step, next: c.steps[index + 1] ?? null, left: end - raw, done: false, running: c.clock.since !== null, round: c.steps.slice(0, index + 1).filter((s) => s.kind === 'jobb').length, rounds };
    }
  }
  return { elapsed: end, index: c.steps.length - 1, step: null, next: null, left: 0, done: true, running: false, round: rounds, rounds };
}

export const startClock = (c: CardioClock, now: number): CardioClock => (c.since === null ? { ...c, since: now } : c);
export function pauseClock(c: Pick<Cardio, 'steps' | 'clock'>, now: number): CardioClock {
  return { elapsed: cardioState(c, now).elapsed, since: null };
}

const MIN_LEFT = 5;
/** Lengre eller kortere tid på steget jeg er i. Det stopper på 5 sekunder igjen, og gjøres aldri lengre av å trykke minus. */
export function adjustStep(c: Pick<Cardio, 'steps' | 'clock'>, now: number, seconds: number): CardioStep[] {
  const s = cardioState(c, now);
  if (!s.step || s.left === null) return c.steps;
  const left = s.left / 1000;
  const change = seconds < 0 ? Math.max(seconds, Math.min(0, MIN_LEFT - left)) : seconds;
  return c.steps.map((x, i) => (i === s.index ? { ...x, sec: x.sec + change } : x));
}
/** Avslutter steget jeg er i, så neste starter nå. */
export function skipStep(c: Pick<Cardio, 'steps' | 'clock'>, now: number): CardioStep[] {
  const s = cardioState(c, now);
  return s.step && s.left !== null ? c.steps.map((x, i) => (i === s.index ? { ...x, sec: x.sec - s.left! / 1000 } : x)) : c.steps;
}

/** Runder der jeg gjorde minst tre fjerdedeler av tiden. Null når økten ikke har runder. */
export function roundsDone(c: Pick<Cardio, 'type' | 'steps' | 'clock'>, now: number): number | null {
  if (c.type !== 'intervaller' && c.type !== '4x4') return null;
  const { elapsed } = cardioState(c, now), need = INTERVALS[c.type].work * 750;
  let start = 0, n = 0;
  for (const s of c.steps) {
    const end = start + s.sec * 1000;
    if (s.kind === 'jobb' && Math.min(end, elapsed) - start >= need) n++;
    start = end;
  }
  return n;
}

/** Kortere enn dette er et feiltrykk, ikke en økt. En etasje med trapper tar mindre, så der holder det at klokken er startet. */
const REAL_MS = 30_000;
export const hasCardio = (c: Pick<Cardio, 'steps' | 'clock' | 'stairs'>, now: number): boolean => cardioState(c, now).elapsed >= (c.stairs ? 1 : REAL_MS);

/** Stopper klokken for godt og skriver ned tiden og rundene. */
export function closeCardio(c: Cardio, now: number): Cardio {
  const clock = pauseClock(c, now);
  return { ...c, clock, minutes: Math.min(600, Math.max(1, Math.round(clock.elapsed / 60_000))), rounds: roundsDone(c, now) };
}

export interface CardioPast { at: number; type: CardioType; activity: string; minutes: number | null; rounds: number | null; effort: number | null; worse: Joint[] | null }
/** Alle fullførte kondisjonsøkter, også de som ble gjort i en styrkeøkt. Eldste først. */
export function pastCardio(sessions: Pick<Session, 'startedAt' | 'status' | 'cardio'>[]): CardioPast[] {
  return sessions.flatMap((s) => (s.status === 'fullført' && s.cardio ? [{ at: s.startedAt, ...pick(s.cardio) }] : [])).sort((a, b) => a.at - b.at);
}
const pick = ({ type, activity, minutes, rounds, effort, worse }: Cardio) => ({ type, activity, minutes, rounds, effort, worse });

/** Tiden for neste rolige økt, og hvor mange lette økter jeg har på rad mot neste økning. */
export function easyLevel(past: CardioPast[]): { minutes: number; streak: number } {
  let minutes = EASY_START, streak = 0;
  for (const p of past) {
    if (p.type !== 'rolig') continue;
    // Uten svar vet ikke appen om økten var lett, så rekken starter på nytt.
    if (p.effort === null || p.effort > 4 || !p.worse || p.worse.length) { streak = 0; continue; }
    // En kortere økt enn forslaget gir verken økning eller brudd.
    if ((p.minutes ?? 0) < minutes) continue;
    if (++streak === 2) { minutes = Math.min(EASY_MAX, minutes + EASY_STEP); streak = 0; }
  }
  return { minutes, streak };
}

/** Lette intervalløkter som teller mot 4 × 4. */
export function goodIntervals(past: CardioPast[]): number {
  return past.filter((p) => p.type === 'intervaller' && (p.rounds === null || p.rounds >= INTERVALS.intervaller.rounds) && p.effort !== null && p.effort <= 7 && p.worse?.length === 0).length;
}

export interface CardioInput { past: CardioPast[]; phase: Phase; readiness: Readiness | null; strengthToday: boolean; home: boolean; /** Ingen apparater. */ bare?: boolean }
export interface CardioAdvice {
  suggested: CardioType;
  /** Hvorfor økten ikke kan velges nå. */
  locked: Partial<Record<CardioType, string>>;
  minutes: { rolig: number; kort: number };
  activity: string;
  /** Leddene som ble verre sist, og aktiviteten det skjedde med. */
  avoid: { activity: string; joints: Joint[] } | null;
}

export function cardioAdvice({ past, phase, readiness, strengthToday, home, bare }: CardioInput): CardioAdvice {
  const good = goodIntervals(past);
  const both = phase === 'rolig' ? 'Åpnes når rolig start er ferdig' : readiness === 'dårlig' || readiness === 'middels' ? 'Bare rolig når dagsformen ikke er god' : strengthToday ? 'Ikke samme dag som styrke' : null;
  const four = both ?? (good < NEEDED ? `Åpnes etter ${NEEDED} lette intervalløkter uten verre ledd. Du har ${good}.` : null);
  // Trapper gås bare fra «Trinn for trinn», og foreslås ikke som en vanlig økt.
  const last = past.filter((p) => p.activity !== 'trapper').at(-1);
  const avoid = last?.worse?.length ? { activity: last.activity, joints: last.worse } : null;
  const choices = bare ? BARE : home ? AT_HOME : ACTIVITIES;
  return {
    suggested: strengthToday && readiness !== 'dårlig' ? 'kort' : 'rolig',
    locked: { ...(both ? { intervaller: both } : {}), ...(four ? { '4x4': four } : {}) },
    minutes: readiness === 'dårlig' ? { rolig: 10, kort: 10 } : { rolig: easyLevel(past).minutes, kort: 10 },
    activity: avoid ? choices.find((a) => a !== avoid.activity)! : last && !(bare && ACTIVITIES.includes(last.activity) && !BARE.includes(last.activity)) ? last.activity : choices[0]!,
    avoid,
  };
}

export const strengthOn = (sessions: Pick<Session, 'startedAt' | 'status' | 'kind'>[], day: number): boolean =>
  sessions.some((s) => isStrength(s) && s.status !== 'utkast' && dateKey(s.startedAt) === dateKey(day));

/** Minutter per uke, eldste først. Uka jeg er i, er den siste. */
export function weekMinutes(entries: { at: number; minutes: number }[], now: number, weeks: number): { week: number; minutes: number }[] {
  const out: { week: number; minutes: number }[] = [];
  let week = weekStart(now);
  for (let i = 0; i < weeks; i++) {
    out.unshift({ week, minutes: 0 });
    week = weekStart(week - 3 * 86_400_000);
  }
  for (const e of entries) { const w = out.find((x) => x.week === weekStart(e.at)); if (w) w.minutes += e.minutes; }
  return out;
}
