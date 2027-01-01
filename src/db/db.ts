import Dexie, { type Table } from 'dexie';
import { withAccess } from '../logic/access';
import { feelFromReps } from '../logic/feel';
import type {
  CustomImage, Discarded, Exercise, Location, Program, Question, Row, RoutineStep, Session, SessionExercise, SetRow, Settings, Snapshot,
  TemplateExercise, TrainingBlock, WorkoutTemplate,
} from '../types';

/**
 * Endres tabellene, skal det legges til en ny `version(n)` med `upgrade` som bevarer gamle data.
 * En versjon som er tatt i bruk, skal aldri endres.
 */
class TrainingDb extends Dexie {
  settings!: Table<Settings, string>;
  exercises!: Table<Exercise, string>;
  programs!: Table<Program, string>;
  workoutTemplates!: Table<WorkoutTemplate, string>;
  templateExercises!: Table<TemplateExercise, string>;
  sessions!: Table<Session, string>;
  sessionExercises!: Table<SessionExercise, string>;
  routineSteps!: Table<RoutineStep, string>;
  sets!: Table<SetRow, string>;
  locations!: Table<Location, string>;
  trainingBlocks!: Table<TrainingBlock, string>;
  snapshots!: Table<Snapshot, string>;
  discarded!: Table<Discarded, string>;
  customImages!: Table<CustomImage, string>;
  questions!: Table<Question, string>;

  constructor() {
    super('jevnt');
    this.version(1).stores({
      settings: 'id',
      exercises: 'id, name',
      programs: 'id, locationId',
      workoutTemplates: 'id, programId',
      templateExercises: 'id, workoutId',
      sessions: 'id, status, startedAt',
      sessionExercises: 'id, sessionId, exerciseId',
      routineSteps: 'id, sessionId',
      sets: 'id, sessionId, sessionExerciseId, [exerciseId+completedAt]',
      locations: 'id',
      trainingBlocks: 'id, start',
      snapshots: 'id, createdAt',
    });
    // Versjon 2: svaret på hvordan settet kjentes. Det gamle tallet blir stående urørt.
    this.version(2).stores({}).upgrade((tx) => tx.table<SetRow>('sets').toCollection().modify((s) => {
      if (s.feel === undefined) s.feel = feelFromReps(s.rir);
    }));
    // Versjon 3: en ny, tom tabell. Ingen gamle rader endres.
    this.version(3).stores({ discarded: 'id' });
    // Versjon 4: egne bilder. Også bare en ny, tom tabell.
    this.version(4).stores({ customImages: 'id, exerciseId' });
    // Versjon 5: spørsmål til Claude. Også bare en ny, tom tabell.
    this.version(5).stores({ questions: 'id, createdAt' });
    // Versjon 6: sluttdatoen for senteret blir den første tilgangen i listen. Datoen blir også stående der den var.
    this.version(6).stores({}).upgrade((tx) => tx.table<Location>('locations').toCollection().modify((l, ref) => { ref.value = withAccess(l); }));
  }
}

export const db = new TrainingDb();

export function row(id: string = crypto.randomUUID()): Row {
  const now = Date.now();
  return { id, createdAt: now, updatedAt: now };
}
