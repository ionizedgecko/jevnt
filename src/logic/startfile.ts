import type { Barbell, Dumbbells, Plate, Reference, RoutinePart } from '../types';

export interface StartLocation {
  endDate?: string; barbell?: Barbell; dumbbells?: Dumbbells; references?: Record<string, Reference>;
  /** Egne tekster for oppvarming, kondisjon eller tøying på stedet. */
  routines?: Partial<Record<RoutinePart, string[]>>;
}
export interface StartFile { format: 'jevnt-startfil'; version: 1; locations: Record<string, StartLocation> }

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const obj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const plates = (x: unknown): x is Plate[] => Array.isArray(x) && x.every((p) => obj(p) && isNum(p.kg) && isNum(p.count));

/** Kontrollerer startfilen. Kaster en forklaring på norsk når noe er feil. */
export function parseStartFile(text: string, knownExercises: Set<string>): StartFile {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error('Filen er ikke gyldig JSON.'); }
  if (!obj(data) || data.format !== 'jevnt-startfil') throw new Error('Dette er ikke en startfil for Jevnt.');
  if (data.version !== 1) throw new Error('Startfilen er laget for en annen versjon av appen.');
  if (!obj(data.locations)) throw new Error('Startfilen mangler steder.');
  for (const [id, l] of Object.entries(data.locations)) {
    if (id !== 'senter' && id !== 'hjemme') throw new Error(`Ukjent sted: ${id}.`);
    if (!obj(l)) throw new Error(`Feil i stedet ${id}.`);
    if (l.endDate !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(l.endDate))) throw new Error('Sluttdatoen er ugyldig.');
    const b = l.barbell;
    if (b !== undefined && !(obj(b) && isNum(b.bar) && isNum(b.collars) && plates(b.plates))) throw new Error('Feil i vektstangen.');
    const d = l.dumbbells;
    if (d !== undefined && !(obj(d) && isNum(d.handle) && plates(d.plates) && typeof d.singleConfirmed === 'boolean' && isNum(d.singleUnconfirmedMax))) throw new Error('Feil i manualene.');
    if (l.routines !== undefined) {
      const ok = obj(l.routines) && Object.entries(l.routines).every(([part, items]) => ['oppvarming', 'kondisjon', 'toying'].includes(part) && Array.isArray(items) && items.every((i) => typeof i === 'string'));
      if (!ok) throw new Error('Feil i oppvarmingen eller tøyingen.');
    }
    if (l.references !== undefined) {
      if (!obj(l.references)) throw new Error('Feil i de tidligere vektene.');
      for (const [ex, r] of Object.entries(l.references)) {
        if (!knownExercises.has(ex)) throw new Error(`Ukjent øvelse: ${ex}.`);
        if (!obj(r) || !isNum(r.kg) || typeof r.text !== 'string') throw new Error(`Feil i tidligere vekt for ${ex}.`);
      }
    }
  }
  return data as unknown as StartFile;
}
