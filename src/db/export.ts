import type { ExportData } from '../logic/export';
import { db } from './db';
import { withTrueNames } from './sessions';

/** Alt eksporten kan bygge på. Hva som blir med i filen, bestemmes av valgene på skjermen. */
export async function exportData(): Promise<ExportData> {
  const [sessions, exs, sets, exercises, places] = await Promise.all([db.sessions.toArray(), db.sessionExercises.toArray(), db.sets.toArray(), db.exercises.toArray(), db.locations.toArray()]);
  return { sessions: await withTrueNames(sessions), exs, sets, exercises, places };
}
