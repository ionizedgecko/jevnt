import { EXERCISES } from '../data/exercises';
import { LADDERS } from '../data/ladders';
import { PROGRAMS } from '../data/programs';
import { importedAccess } from '../logic/access';
import { ladderPlan } from '../logic/ladder';
import { NOTHING } from '../logic/kit';
import { parseStartFile } from '../logic/startfile';
import type { Location } from '../types';
import { db, row } from './db';

/** Økes når innebygde øvelser endres. */
const SEED_VERSION = 8;

/** Et sted slik det er i en ny installasjon: uten utstyr hjemme og uten vekter. */
export const location = (id: string, name: string): Location => ({
  ...row(id), name, programId: id, nextIndex: 0, endDate: null, barbell: null, dumbbells: null, steps: id === 'senter' ? { pallof: 2.5 } : {}, references: {},
  // En ny installasjon starter uten utstyr. Steder som finnes fra før, røres ikke.
  ...(id === 'hjemme' ? { has: NOTHING } : {}),
});

/** Push-up-trinnet jeg er på: først der jeg vanligvis trener, ellers det høyeste i et annet program. */
export async function pushStep(usual: string | undefined): Promise<string | undefined> {
  const workouts = await db.workoutTemplates.toArray(), rows = await db.templateExercises.toArray();
  const usualProgram = usual && (await db.locations.get(usual))?.programId, first = new Set(workouts.filter((w) => w.programId === usualProgram).map((w) => w.id));
  const best = (list: typeof rows) => LADDERS.push.steps.findLast((s) => list.some((r) => r.exerciseId === s.id && !r.slow))?.id;
  return best(rows.filter((r) => first.has(r.workoutId))) ?? best(rows);
}

/** Legger inn startinnhold som mangler. Overskriver aldri programmer, steder eller økter. */
export async function ensureSeed(): Promise<void> {
  const current = await db.settings.get('app');
  if (current && current.seedVersion >= SEED_VERSION) return;
  await db.transaction('rw', [db.settings, db.exercises, db.programs, db.workoutTemplates, db.templateExercises, db.locations, db.trainingBlocks], async () => {
    // Bare nye og endrede øvelser skrives. Resten står urørt.
    const known = new Map((await db.exercises.toArray()).map((e) => [e.id, e]));
    await db.exercises.bulkPut(EXERCISES.flatMap((e) => {
      const old = known.get(e.id);
      if (!old) return [{ ...e, ...row(e.id) }];
      const { createdAt, updatedAt: _updatedAt, ...rest } = old;
      return Object.entries(e).every(([key, value]) => JSON.stringify(rest[key as keyof typeof rest]) === JSON.stringify(value)) ? [] : [{ ...old, ...e, createdAt, updatedAt: Date.now() }];
    }));
    const mine = await pushStep(current?.locationId);
    for (const p of PROGRAMS) {
      if (await db.programs.get(p.id)) continue;
      await db.programs.add({ ...row(p.id), name: p.name, locationId: p.locationId });
      await db.workoutTemplates.bulkAdd(p.workouts.map((w, order) => ({ ...row(w.id), programId: p.id, name: w.name, short: w.short, routines: w.routines, order })));
      await db.templateExercises.bulkAdd(p.workouts.flatMap((w) => w.items.map((i, order) => ({ ...row(`${w.id}-${order}`), workoutId: w.id, order, ...i }))));
      // Trinnet er felles for alle steder, så et nytt program starter der jeg er.
      if (mine && p.id === 'uten') {
        const rows = await db.templateExercises.where('workoutId').anyOf(p.workouts.map((w) => w.id)).toArray();
        for (const s of ladderPlan(rows, LADDERS.push.steps, mine, { after: {} }).swaps) await db.templateExercises.update(s.row.id, { exerciseId: s.to, ...(s.row.slow ? {} : { max: s.targets.max }) });
      }
    }
    if (!(await db.locations.get('senter'))) await db.locations.add(location('senter', 'Treningssenter'));
    if (!(await db.locations.get('hjemme'))) await db.locations.add(location('hjemme', 'Hjemme'));
    if (!(await db.locations.get('uten'))) await db.locations.add(location('uten', 'Uten utstyr'));
    if (!(await db.trainingBlocks.count())) await db.trainingBlocks.add({ ...row(), start: Date.now(), end: null, focus: 'grunnstyrke', length: 16 });
    if (current) await db.settings.update('app', { seedVersion: SEED_VERSION, updatedAt: Date.now() });
    else {
      await db.settings.add({
        ...row('app'), locationId: 'senter', today: null, weeklyGoal: 2, size: 'liten', easySessions: 4, sound: true, vibration: true, theme: 'mørk', setup: 'ny',
        sessionsAtBackup: 0, lastBackupAt: null, seedVersion: SEED_VERSION,
      });
    }
  });
}

/** Leser den private startfilen. Endrer bare utstyr, tidligere vekter og sluttdato. */
export async function importStartFile(text: string): Promise<string> {
  const file = parseStartFile(text, new Set(await db.exercises.toCollection().primaryKeys()));
  let refs = 0;
  await db.transaction('rw', db.locations, db.workoutTemplates, async () => {
    for (const [id, { routines, ...l }] of Object.entries(file.locations)) {
      refs += Object.keys(l.references ?? {}).length;
      const { endDate, ...rest } = l;
      // En sluttdato jeg har endret i appen, går foran den i startfilen.
      const old = await db.locations.get(id), edited = old?.endEdited;
      // Startfilen har eget utstyr. Da gjelder det, og resten er ikke besvart.
      const blank = id === 'hjemme' && (l.barbell || l.dumbbells) && !old?.kitSeen && Object.values(old?.has ?? {}).every((x) => !x);
      await db.locations.update(id, { ...rest, ...(blank ? { has: undefined } : {}), ...(endDate === undefined || edited ? {} : { endDate }), ...(id === 'senter' && endDate !== undefined && !edited ? { access: importedAccess(old?.access, endDate) } : {}), updatedAt: Date.now() });
      const loc = await db.locations.get(id);
      if (routines && loc) {
        await db.workoutTemplates.where('programId').equals(loc.programId).modify((w) => {
          w.routines = w.routines.map((r) => ({ ...r, items: routines[r.part] ?? r.items }));
          w.updatedAt = Date.now();
        });
      }
    }
  });
  return `Startfilen er lest: utstyr og ${refs} tidligere vekter er lagt inn.`;
}
