import { FIRST_GYM, accessError, gyms, removeAccess } from '../logic/access';
import { dateKey } from '../logic/week';
import type { Access } from '../types';
import { db } from './db';

/** Det jeg fyller ut. `gym` er null når appen må spørre om det er samme senter. */
export interface AccessForm { from: string; to: string; name: string; gym: string | null }
export const NEW_GYM = 'nytt';
export const emptyAccess: AccessForm = { from: '', to: '', name: '', gym: null };
export const formOf = (a: Access): AccessForm => ({ from: a.from ?? '', to: a.to ?? '', name: a.name, gym: a.gym });
const datesOf = (f: AccessForm) => ({ from: f.from || null, to: f.to || null });

/** Senterne jeg kan ha vært på før. Tom når det ikke er noe å sammenligne med. */
export async function knownGyms(except?: string): Promise<{ gym: string; name: string }[]> {
  const list = (await db.locations.get('senter'))?.access ?? [], others = list.filter((a) => a.id !== except);
  const known = gyms(list).filter((g) => others.some((a) => a.gym === g.gym));
  // Øktene fra før den første tilgangen hører til det første senteret.
  const before = !except && !list.length && !!(await db.sessions.filter((s) => s.locationId === 'senter' && s.status === 'fullført').first());
  return before ? [{ gym: FIRST_GYM, name: '' }] : known;
}

/** Hva som mangler før tilgangen kan lagres. */
export function formError(list: Access[] | undefined, f: AccessForm, known: unknown[], id?: string): string | null {
  return accessError(list, datesOf(f), id) ?? (known.length && f.gym === null ? 'Velg om det er samme senter eller et annet.' : null);
}

/** Legger til eller endrer en tilgang. Datoene kontrolleres på nytt mot det som ligger lagret. */
export async function saveAccess(f: AccessForm, id?: string): Promise<void> {
  await db.transaction('rw', db.locations, async () => {
    const list = (await db.locations.get('senter'))?.access ?? [], now = Date.now();
    const wrong = accessError(list, datesOf(f), id);
    if (wrong) throw new Error(wrong);
    const gym = f.gym === NEW_GYM ? crypto.randomUUID() : f.gym ?? list.find((a) => a.id === id)?.gym ?? FIRST_GYM;
    const dates = datesOf(f), name = f.name.trim();
    // En tilgang som alt er over når den legges inn, skal ikke gi spørsmål om sluttdatoen.
    const next = id ? list.map((a): Access => {
      if (a.id !== id) return a;
      const { imported: _imported, startAnswered, endAnswered, endAsked, ...rest } = a;
      return { ...rest, ...dates, name, gym, ...(a.from === dates.from && startAnswered ? { startAnswered } : {}), ...(a.to === dates.to ? { ...(endAnswered ? { endAnswered } : {}), ...(endAsked ? { endAsked } : {}) } : {}) };
    }) : [...list, { id: crypto.randomUUID(), ...dates, name, gym, ...(dates.to && dates.to < dateKey(now) ? { endAnswered: true } : {}) }];
    await db.locations.update('senter', { access: next, updatedAt: now });
  });
}

export async function deleteAccess(id: string): Promise<void> {
  await db.transaction('rw', db.locations, db.sessions, async () => {
    const times = (await db.sessions.filter((s) => s.locationId === 'senter').toArray()).map((s) => s.startedAt);
    await db.locations.where('id').equals('senter').modify((l) => { l.access = removeAccess(l.access ?? [], id, times, Date.now()); l.updatedAt = Date.now(); });
  });
}

export const patchAccess = (id: string, patch: Partial<Pick<Access, 'startAnswered' | 'endAnswered' | 'endAsked' | 'warnAnswered'>>) => db.locations.where('id').equals('senter').modify((l) => { l.access = l.access?.map((a) => (a.id === id ? { ...a, ...patch } : a)); });
/** Jeg har byttet hit etter sluttdatoen, så spørsmålet om den er besvart. */
export const endedAnswered = (list: Access[] | undefined, now: number): Access[] | undefined => list?.map((a) => (a.to && a.to <= dateKey(now) ? { ...a, endAnswered: true } : a));
