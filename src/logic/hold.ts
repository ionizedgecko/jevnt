import type { HoldRun } from '../types';

/** Sekunder til å komme på plass før klokken teller. */
export const READY_SEC = 5;
export const READY_CHOICES = [3, 5, 10];
/** Sekunder til å bytte side. */
export const SIDE_SEC = 10;
/** Planke holdes aldri lenger enn dette. */
export const PLANK_MAX = 60;
/** Har appen vært borte lenger enn dette når en side er ferdig, venter den andre til jeg trykker start. */
const LATE_MS = 3000;

/** Når klokken stopper av seg selv. */
export const holdCap = (exerciseId: string, goal: number): number => (exerciseId.includes('planke') ? PLANK_MAX : Math.max(120, goal * 2));

export function startHold(o: { ex: string; exerciseId: string; slot: number; goal: number; sides: boolean }, now: number, ready = READY_SEC): HoldRun {
  const cap = holdCap(o.exerciseId, o.goal);
  return { ...o, goal: Math.min(Math.max(1, o.goal), cap), cap, side: 0, stage: 'klar', at: now + ready * 1000, wait: ready };
}

/** Hele sekunder klokken har gått. Regnes alltid fra starten, så den er riktig etter at appen har vært i bakgrunnen. */
export const heldSec = (r: HoldRun, now: number): number => (r.stage === 'aktiv' && r.at !== null ? Math.max(0, Math.min(r.sides ? r.goal : r.cap, Math.floor((now - r.at) / 1000))) : 0);
/** Sekunder til klokken starter. Null når den venter på meg. */
export const readySec = (r: HoldRun, now: number): number | null => (r.stage === 'klar' && r.at !== null ? Math.max(0, Math.ceil((r.at - now) / 1000)) : null);

const finish = (r: HoldRun, sec: number): HoldRun => ({ ...r, stage: 'ferdig', at: null, sec });
/** Siden er ferdig. Tiden som lagres er per side, så den korteste gjelder. */
function endSide(r: HoldRun, sec: number, from: number, late = false): HoldRun | null {
  if (r.sides && r.side === 0) return sec ? { ...r, side: 1, stage: 'klar', first: sec, at: late ? null : from + SIDE_SEC * 1000, wait: SIDE_SEC } : null;
  const both = r.side === 1 ? (sec ? Math.min(r.first!, sec) : r.first!) : sec;
  return both ? finish(r, both) : null;
}

export interface HoldChange { run: HoldRun | null; signal?: 'start' | 'mål' }
/** Det klokken fører til akkurat nå. Null når ingenting skal skje. */
export function tickHold(r: HoldRun, now: number): HoldChange | null {
  if (r.at === null || r.stage === 'ferdig') return null;
  if (r.stage === 'klar') return now < r.at ? null : { run: { ...r, stage: 'aktiv' }, ...(now - r.at < LATE_MS ? { signal: 'start' as const } : {}) };
  const goalAt = r.at + r.goal * 1000, endAt = r.sides ? goalAt : r.at + r.cap * 1000, fresh = (t: number) => now - t < LATE_MS;
  if (now >= endAt) return { run: endSide(r, r.sides ? r.goal : r.cap, endAt, !fresh(endAt)), ...(fresh(endAt) ? { signal: 'mål' as const } : {}) };
  return now >= goalAt && !r.reached ? { run: { ...r, reached: true }, ...(fresh(goalAt) ? { signal: 'mål' as const } : {}) } : null;
}

/** Jeg stopper selv. Null betyr at ingenting ble målt. */
export function stopHold(r: HoldRun, now: number): HoldRun | null {
  if (r.stage === 'klar') return r.side === 1 ? finish(r, r.first!) : null;
  return endSide(r, heldSec(r, now), now);
}
/** Starter den andre siden når klokken venter på meg. */
export const resumeHold = (r: HoldRun, now: number): HoldRun => ({ ...r, at: now + SIDE_SEC * 1000 });
