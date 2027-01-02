import { cardioAdvice, cardioSteps, hasCardio, pastCardio, pauseClock, strengthOn } from '../logic/cardio';
import { readinessOf } from '../logic/form';
import { bareAt } from '../logic/place';
import { phaseOf } from '../logic/plan';
import type { Cardio, CardioType, Session } from '../types';
import { db, row } from './db';
import { pathsNow, syncPaths } from './paths';
import { currentLocationId } from './queries';
import { activeSession, formToday, patchSession } from './sessions';

export const CARDIO_NAME: Record<CardioType, string> = { rolig: 'Rolig kondisjon', kort: 'Kort kondisjon', intervaller: 'Lette intervaller', '4x4': '4 × 4', fri: 'Fri kondisjon' };

export const newCardio = (type: CardioType, activity: string, minutes: number): Cardio => ({
  type, activity, steps: cardioSteps(type, minutes), clock: { elapsed: 0, since: null }, minutes: null, rounds: null, km: null, resistance: null, pulse: null, effort: null, worse: null,
});

/** Alt valgskjermen trenger. */
export async function cardioView() {
  const settings = (await db.settings.get('app'))!;
  const sessions = await db.sessions.toArray();
  const loc = (await db.locations.get(currentLocationId(settings)))!;
  const readiness = readinessOf(formToday(settings));
  return {
    loc, readiness, paths: (await pathsNow()).filter((p) => p.path.cardio), active: sessions.some((s) => s.status === 'aktiv'),
    advice: cardioAdvice({ past: pastCardio(sessions), phase: phaseOf(sessions, settings), readiness, strengthToday: strengthOn(sessions, Date.now()), home: loc.id !== 'senter', bare: bareAt(loc.id) || loc.has?.sykkel === false }),
  };
}

const base = (locationId: string, name: string, startedAt: number): Session => ({
  ...row(), kind: 'kondisjon', locationId, workoutId: null, name, startedAt, endedAt: null, status: 'aktiv', phase: 'styrke',
  bonus: false, short: false, light: false, blockId: null, rating: null, note: '', currentIndex: 0, restEndsAt: null,
});

/** Starter en kondisjonsøkt. Klokken står til jeg trykker Start. Finnes det en uferdig økt, brukes den. */
export async function startCardio(locationId: string, type: CardioType, activity: string, minutes: number, stairs?: string): Promise<void> {
  await db.transaction('rw', db.sessions, async () => {
    if (await activeSession()) return;
    await db.sessions.add({ ...base(locationId, CARDIO_NAME[type], Date.now()), cardio: { ...newCardio(type, activity, minutes), ...(stairs ? { stairs: { step: stairs, ok: null } } : {}) } });
  });
}

/** Kondisjon jeg gjorde tidligere, som utkast. */
export async function createCardioDraft(locationId: string, startedAt: number, endedAt: number | null): Promise<string> {
  const minutes = endedAt === null ? null : Math.round((endedAt - startedAt) / 60_000);
  const s: Session = { ...base(locationId, CARDIO_NAME.rolig, startedAt), status: 'utkast', late: true, endedAt, cardio: { ...newCardio('rolig', 'sykkel', 20), steps: [], minutes } };
  await db.sessions.add(s);
  return s.id;
}

/** Leser den nyeste versjonen før endringen, så to raske trykk aldri overskriver hverandre. */
async function change(id: string, make: (c: Cardio, s: Session) => Partial<Session> | null): Promise<void> {
  await db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(id);
    const patch = s?.cardio ? make(s.cardio, s) : null;
    if (patch) await patchSession(id, patch);
  });
}

/** Endrer klokken eller stegene mens økten pågår. */
export const updateClock = (id: string, make: (c: Cardio) => Partial<Pick<Cardio, 'steps' | 'clock'>>) =>
  change(id, (c, s) => (s.status === 'aktiv' ? { cardio: { ...c, ...make(c) }, restEndsAt: null } : null));

/** Svarene etter økten. Rettes økten senere, merkes den som endret. */
export const patchCardio = async (id: string, patch: Partial<Cardio>, edited = false) => { await fill(id, patch, edited); await syncPaths(id); };
const fill = (id: string, patch: Partial<Cardio>, edited: boolean) => change(id, (c, s) => ({
  cardio: { ...c, ...patch, ...(patch.type && patch.type !== c.type ? { rounds: null } : {}) },
  ...(patch.type && s.kind === 'kondisjon' ? { name: CARDIO_NAME[patch.type] } : {}),
  ...(edited && s.status === 'fullført' ? { editedAt: Date.now() } : {}),
}));

/** «Legg til kondisjon» etter styrken. Dette er alltid en rolig, kort økt. */
export async function addCardio(id: string, activity: string, minutes: number): Promise<void> {
  await db.transaction('rw', db.sessions, async () => {
    const s = await db.sessions.get(id);
    if (s?.status === 'aktiv' && !s.cardio) await patchSession(id, { cardio: newCardio('kort', activity, minutes), part: 'kondisjon', restEndsAt: null });
  });
}

/** Når jeg går videre fra kondisjonen, stopper klokken. Er nesten ingenting gjort, fjernes den fra økten. */
export const leaveCardio = (id: string) => change(id, (c, s) => {
  if (s.status !== 'aktiv') return null;
  const now = Date.now();
  return { cardio: hasCardio(c, now) ? { ...c, clock: pauseClock(c, now) } : null };
});
