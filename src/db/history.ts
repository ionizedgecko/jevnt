import type { Exercise, Prior, Session } from '../types';
import { db } from './db';

/** Alt som trengs for å vise én øvelse i en økt: forrige gang, notat og smertemarkering. Bare avsluttede økter er med. */
export async function exerciseHistory(session: Pick<Session, 'id' | 'locationId'>, exercise: Pick<Exercise, 'id' | 'type'>, before = Infinity): Promise<Prior> {
  const anywhere = exercise.type === 'kroppsvekt';
  const own = (await db.sessionExercises.where('exerciseId').equals(exercise.id).toArray()).filter((e) => e.sessionId !== session.id);
  const sessions = new Map((await db.sessions.bulkGet([...new Set(own.map((e) => e.sessionId))]))
    .flatMap((s) => (s?.status === 'fullført' && s.startedAt < before ? [[s.id, s] as const] : [])));
  const prior = await db.sets.where('[exerciseId+completedAt]').between([exercise.id, 0], [exercise.id, Infinity]).reverse()
    .filter((s) => sessions.has(s.sessionId) && s.type === 'arbeid' && (anywhere || s.locationId === session.locationId)).first();
  const last = prior
    ? (await db.sets.where('sessionExerciseId').equals(prior.sessionExerciseId).sortBy('order')).filter((s) => s.type === 'arbeid') : [];
  const earlier = own.filter((e) => sessions.has(e.sessionId)).sort((a, b) => sessions.get(b.sessionId)!.startedAt - sessions.get(a.sessionId)!.startedAt);
  return { last, lastAt: prior?.completedAt ?? null, note: earlier.find((e) => e.note)?.note ?? '', pain: earlier[0]?.pain ?? null };
}
