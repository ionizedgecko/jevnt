import { BACKUP_VERSION, makeBackup, parseBackup, type Backup, type Tables } from '../logic/backup';
import { withAccess } from '../logic/access';
import { isStrength } from '../logic/plan';
import { dateKey } from '../logic/week';
import type { Location, Session } from '../types';
import { db, row } from './db';
import { ensureSeed } from './seed';

/** Automatiske kopier og forkastede økter er midlertidige, og blir ikke med i kopien. */
const dataTables = () => db.tables.filter((t) => t.name !== 'snapshots' && t.name !== 'discarded');

/** Uten bilder utelates hele tabellen. Da vet gjenopprettingen at bildene på telefonen skal bli stående. */
export async function exportBackup(images = true): Promise<{ text: string; filename: string; sessions: number }> {
  const tables: Tables = {};
  await db.transaction('r', dataTables(), async () => {
    for (const t of dataTables()) if (images || t.name !== 'customImages') tables[t.name] = await t.toArray();
  });
  const sessions = tables.sessions!.filter((s) => { const x = s as unknown as Session; return x.status === 'fullført' && isStrength(x); }).length;
  return { text: JSON.stringify(makeBackup(tables, new Date())), filename: `jevnt-kopi-${dateKey(Date.now())}.json`, sessions };
}

export async function markBackedUp(sessions: number): Promise<void> {
  await db.settings.update('app', { sessionsAtBackup: sessions, lastBackupAt: Date.now(), updatedAt: Date.now() });
}

/** Erstatter alt med innholdet i kopien. Alt skjer i én transaksjon: feiler noe, endres ingenting. */
export async function restoreBackup(backup: Backup): Promise<void> {
  const checked = parseBackup(JSON.stringify(backup));
  if (checked.version !== BACKUP_VERSION) throw new Error('Kopien har et ukjent format.');
  const before = await exportBackup();
  await db.transaction('rw', db.tables, async () => {
    // Bare den nyeste automatiske kopien beholdes.
    await db.discarded.clear();
    await db.snapshots.clear();
    await db.snapshots.add({ ...row(), json: before.text });
    for (const t of dataTables()) {
      // Kopier uten bilder, også alle fra før bildene fantes, lar bildene på telefonen være i fred.
      if (t.name === 'customImages' && !checked.tables.customImages) continue;
      // Kopier fra før «Spør Claude» sier ingenting om spørsmålene, så de blir også stående.
      if (t.name === 'questions' && !checked.tables.questions) continue;
      await t.clear();
      const rows = checked.tables[t.name] ?? [];
      // Kopier fra før tilgangene har bare en sluttdato.
      await t.bulkAdd(t.name === 'locations' ? (rows as unknown as Location[]).map(withAccess) : rows);
    }
  });
  await ensureSeed();
}
