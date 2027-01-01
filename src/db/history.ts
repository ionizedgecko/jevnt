import { FIRST_GYM, gymAt, isMachine } from '../logic/access';
import { type Hurt, type Past, threeMonthsBefore } from '../logic/progression';
import { readinessOf } from '../logic/form';
import { sameEverywhere } from '../logic/place';
import { goalFor, isStrength } from '../logic/plan';
import type { Exercise, Joint, Prior, Session, SessionExercise, SetRow } from '../types';
import { db } from './db';


/** Så mange økter bakover trengs for vektforslaget. */
const LOOK_BACK = 12;
type Mark = { joint: Joint | null };

/** Markeringen som gjelder etter økten: ny i økten, eller fra før og ikke fjernet. */
const markAfter = (e: SessionExercise | undefined): Mark | null => e?.pain ?? (e?.marked && !e.clearedAt ? e.marked : null);

/** Alt som trengs for å vise én øvelse i en økt: forrige gang, notat, smertemarkering og grunnlaget for forslaget. Bare avsluttede økter er med. */
export async function exerciseHistory(session: Pick<Session, 'id' | 'locationId'>, exercise: Pick<Exercise, 'id' | 'type' | 'equipment'>, before = Infinity): Promise<Required<Omit<Prior, 'arrivedAt'>> & Pick<Prior, 'arrivedAt'>> {
  const anywhere = sameEverywhere(exercise);
  const own = (await db.sessionExercises.where('exerciseId').equals(exercise.id).toArray()).filter((e) => e.sessionId !== session.id);
  const sessions = new Map((await db.sessions.bulkGet([...new Set(own.map((e) => e.sessionId))]))
    .flatMap((s) => (s?.status === 'fullført' && s.startedAt < before ? [[s.id, s] as const] : [])));
  const at = (e: SessionExercise) => sessions.get(e.sessionId)!.startedAt;
  const earlier = own.filter((e) => sessions.has(e.sessionId)).sort((a, b) => at(b) - at(a) || b.order - a.order);

  const loc = await db.locations.get(session.locationId);
  // Maskiner og kabler er ulike fra senter til senter, så der teller bare øktene på samme senter.
  const machine = session.locationId === 'senter' && isMachine(exercise.equipment) && !!loc?.access;
  const gym = machine ? gymAt(loc!.access, Math.min(before, Date.now())) : FIRST_GYM;
  const place = earlier.filter((e) => anywhere || sessions.get(e.sessionId)!.locationId === session.locationId);
  const here = machine ? place.filter((e) => gymAt(loc!.access, at(e)) === gym) : place;
  const rows: { e: SessionExercise; sets: SetRow[] }[] = [];
  // Øvelser som ble hoppet over, har ingen sett. Da hentes neste bunke.
  for (let n = 0; n < here.length && rows.filter((r) => r.sets.length).length < LOOK_BACK; n += LOOK_BACK) {
    const part = here.slice(n, n + LOOK_BACK);
    const sets = await db.sets.where('sessionExerciseId').anyOf(part.map((e) => e.id)).toArray();
    rows.push(...part.map((e) => ({ e, sets: sets.filter((s) => s.sessionExerciseId === e.id && s.type === 'arbeid').sort((a, b) => a.order - b.order) })));
  }
  const past = rows.filter((r) => r.sets.length || r.e.pain).map(({ e, sets }): Past => {
    const s = sessions.get(e.sessionId)!;
    return {
      at: s.startedAt, phase: s.phase, goal: goalFor(e.targets, s.phase), reduced: s.short || s.light || !!s.easyWeek, readiness: readinessOf(s.form), pain: !!e.pain,
      marked: !!e.marked && !(e.clearedAt && sets.every((x) => x.completedAt >= e.clearedAt!)), chose: !!e.chose, tempo: !!e.tempo, slow: !!e.targets.slow,
      sets: sets.map(({ type, kg, reps, meters, seconds, feel, rir }) => ({ type, kg, reps, meters, seconds, rir, ...(feel === undefined ? {} : { feel }) })),
    };
  });
  const oldest = past.at(-1)?.at;
  const strength = oldest === undefined ? [] : (await db.sessions.where('startedAt').aboveOrEqual(oldest).toArray())
    .filter((s) => s.id !== session.id && s.status === 'fullført' && isStrength(s) && s.startedAt < before).map((s) => s.startedAt);
  // Alle øktene de siste tre månedene, også dem som ligger lenger tilbake enn vektforslaget trenger.
  const limit = threeMonthsBefore(Math.min(before, Date.now()));
  const sore = anywhere ? [] : here.filter((e) => e.pain && at(e) >= limit);
  const soreSets = sore.length ? await db.sets.where('sessionExerciseId').anyOf(sore.map((e) => e.id)).toArray() : [];
  const hurt = sore.flatMap((e): Hurt[] => {
    // Settene etter markeringen var lettere, og er ikke vekten som gjorde vondt.
    const kgs = soreSets.flatMap((s) => (s.sessionExerciseId === e.id && s.type === 'arbeid' && s.kg !== null && s.completedAt <= (e.pain!.at ?? Infinity) ? [s.kg] : []));
    return kgs.length ? [{ kg: exercise.type === 'assistert' ? Math.min(...kgs) : Math.max(...kgs), at: at(e) }] : [];
  });
  const last = rows.find((r) => r.sets.length)?.sets ?? [], foreign = gym !== FIRST_GYM;
  let other: Prior['other'] = null;
  if (machine && !last.length && (foreign || !loc!.references[exercise.id])) {
    const before = place.filter((e) => !here.includes(e)).map((e) => e.id);
    const kgs = (await db.sets.where('sessionExerciseId').anyOf(before).toArray()).filter((s) => s.type === 'arbeid' && s.kg !== null).sort((a, b) => b.completedAt - a.completedAt);
    const kg = kgs[0]?.kg ?? (foreign ? loc!.references[exercise.id]?.kg : undefined);
    if (kg != null) other = { kg };
  }
  return { last, lastAt: last.at(-1)?.completedAt ?? null, note: earlier.find((e) => e.note)?.note ?? '', pain: markAfter(earlier[0]), past, strength, hurt, other, foreign, arrivedAt: loc?.arrivedAt };
}
