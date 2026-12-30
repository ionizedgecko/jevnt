export const BACKUP_FORMAT = 'jevnt-sikkerhetskopi';
export const BACKUP_VERSION = 1;

export type Tables = Record<string, { id: string }[]>;
export interface Backup { format: typeof BACKUP_FORMAT; version: number; exportedAt: string; tables: Tables }

const obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export function makeBackup(tables: Tables, now: Date): Backup {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), tables };
}

/** Felt som må finnes for at appen skal kunne vise dataene. */
const REQUIRED: Record<string, string[]> = {
  settings: ['locationId', 'weeklyGoal', 'seedVersion'], locations: ['programId', 'nextIndex', 'steps', 'references'],
  exercises: ['name', 'type', 'equipment', 'alternatives'], programs: ['locationId'],
  workoutTemplates: ['programId', 'routines', 'order'], templateExercises: ['workoutId', 'exerciseId', 'order'],
  sessions: ['startedAt', 'status', 'locationId', 'phase'], sessionExercises: ['sessionId', 'exerciseId', 'order', 'targets', 'plannedSets'],
  routineSteps: ['sessionId', 'part', 'status'], sets: ['sessionId', 'sessionExerciseId', 'exerciseId', 'order', 'type', 'completedAt'],
  trainingBlocks: ['start', 'length'],
};

/** Kontrollerer hele filen før noe endres. Kaster en forklaring på norsk når noe er feil. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error('Filen er skadet eller er ikke en sikkerhetskopi.'); }
  if (!obj(data) || data.format !== BACKUP_FORMAT) throw new Error('Dette er ikke en sikkerhetskopi fra Jevnt.');
  if (typeof data.version !== 'number' || data.version > BACKUP_VERSION) throw new Error('Kopien er laget av en nyere versjon av appen. Oppdater appen først.');
  if (!obj(data.tables)) throw new Error('Sikkerhetskopien mangler data.');
  for (const [name, fields] of Object.entries(REQUIRED)) {
    const rows = data.tables[name];
    if (!Array.isArray(rows)) throw new Error(`Sikkerhetskopien er ufullstendig (${name} mangler).`);
    const ids = new Set<unknown>();
    for (const r of rows) {
      if (!obj(r) || typeof r.id !== 'string' || fields.some((f) => r[f] === undefined)) throw new Error(`Sikkerhetskopien har en ugyldig rad i ${name}.`);
      if (ids.has(r.id)) throw new Error(`Sikkerhetskopien har samme rad to ganger i ${name}.`);
      ids.add(r.id);
    }
  }
  const t = data.tables as Tables;
  if (!t.settings!.some((s) => s.id === 'app') || !t.locations!.length || !t.programs!.length) throw new Error('Sikkerhetskopien mangler innstillinger, steder eller programmer.');
  const has = (table: string) => new Set(t[table]!.map((r) => r.id));
  const sessions = has('sessions'), exercises = has('exercises');
  for (const s of [...t.sets!, ...t.sessionExercises!] as unknown as { sessionId: string; exerciseId: string }[]) {
    if (!sessions.has(s.sessionId) || !exercises.has(s.exerciseId)) throw new Error('Sikkerhetskopien henger ikke sammen: et sett mangler økten eller øvelsen sin.');
  }
  if (t.customImages !== undefined) {
    const ok = (r: unknown) => obj(r) && typeof r.id === 'string' && typeof r.exerciseId === 'string' && (r.slot === 0 || r.slot === 1)
      && typeof r.data === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(r.data);
    if (!Array.isArray(t.customImages) || !t.customImages.every(ok) || new Set(t.customImages.map((r) => r.id)).size !== t.customImages.length) throw new Error('Sikkerhetskopien har et ugyldig bilde.');
  }
  if (t.questions !== undefined) {
    const ok = (r: unknown) => obj(r) && typeof r.id === 'string' && typeof r.question === 'string' && typeof r.prompt === 'string' && typeof r.createdAt === 'number';
    if (!Array.isArray(t.questions) || !t.questions.every(ok) || new Set(t.questions.map((r) => r.id)).size !== t.questions.length) throw new Error('Sikkerhetskopien har et ugyldig spørsmål.');
  }
  return data as unknown as Backup;
}

export function describeBackup(b: Backup): { sessions: number; sets: number; images: number | null; exportedAt: string } {
  return { sessions: b.tables.sessions!.length, sets: b.tables.sets!.length, images: b.tables.customImages?.length ?? null, exportedAt: b.exportedAt };
}
