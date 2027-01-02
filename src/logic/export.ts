import type { Cardio, Exercise, Location, Session, SessionExercise, SetRow } from '../types';
import { byGym } from './access';
import { feelOf } from './feel';
import { num } from './format';
import { kgUnit, loadText, recordName, recordValue } from './names';
import { isStrength } from './plan';
import { type Point, pointsFor } from './progress';
import { CARDIO } from './prompt';
import { type Best, bestsOf, type NewRecord, recordsIn } from './records';
import { liftedKg, minutesBetween } from './summary';
import { dateKey } from './week';

/** Det som er av til jeg slår det på. */
export type Private = 'vondt' | 'dagsform' | 'notater';
export const PRIVATE: Private[] = ['dagsform', 'vondt', 'notater'];
export type Span = '4 uker' | '3 måneder' | 'i år' | 'alt' | 'egen';

export interface ExportData { sessions: Session[]; exs: SessionExercise[]; sets: SetRow[]; exercises: Exercise[]; places: Pick<Location, 'id' | 'name' | 'access'>[] }

/** Første og siste millisekund i valgt tid. Null når datoene mangler eller står i feil rekkefølge. */
export function spanOf(span: Span, now: number, own: { from: string; to: string } = { from: '', to: '' }): { from: number; to: number } | null {
  const start = (days: number) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - days); return d.getTime(); };
  if (span === 'alt') return { from: 0, to: now };
  if (span === '4 uker') return { from: start(27), to: now };
  if (span === 'i år') return { from: new Date(new Date(now).getFullYear(), 0, 1).getTime(), to: now };
  if (span === '3 måneder') { const d = new Date(start(0)); d.setMonth(d.getMonth() - 3); return { from: d.getTime(), to: now }; }
  const from = new Date(`${own.from}T00:00`).getTime(), to = new Date(`${own.to}T23:59:59.999`).getTime();
  return Number.isNaN(from) || Number.isNaN(to) || from > to ? null : { from, to };
}

export interface Line { ex: SessionExercise; exercise: Exercise; sets: SetRow[]; work: SetRow[] }
export interface Entry { session: Session; place: string; minutes: number | null; lines: Line[]; work: number; kg: number; remarks: string[] }
export interface RecordRow { at: number; session: Session; exercise: Exercise; record: NewRecord }
export interface Development { exercise: Exercise; times: number; first: SetRow; last: SetRow }
/** Den viktigste rekorden: tyngste vekt eller minst hjelp, ellers flest reps, lengste tid eller avstand. `first` når øvelsen bare er gjort én gang. */
export interface TopRecord { exercise: Exercise; best: Best; first: boolean }
export interface Collected { top: TopRecord[]; entries: Entry[]; records: RecordRow[]; development: Development[] }

const LIGHT = 'lett økt';
/** Alle fullførte økter i valgt tid, eldste først. Rekordene sammenlignes med hele historikken, også det som er eldre. */
export function collect(d: ExportData, range: { from: number; to: number }): Collected {
  const byId = new Map(d.exercises.map((e) => [e.id, e])), placeName = new Map(d.places.map((p) => [p.id, p.name]));
  const all = new Map(d.sessions.map((s) => [s.id, s]));
  const group = <T,>(rows: T[], key: (r: T) => string) => { const m = new Map<string, T[]>(); for (const r of rows) { const k = key(r), list = m.get(k); if (list) list.push(r); else m.set(k, [r]); } return m; };
  const exsOf = group(d.exs, (e) => e.sessionId), setsOf = group(d.sets, (s) => s.sessionExerciseId), setsBy = group(d.sets, (s) => s.exerciseId);
  const entries = d.sessions.filter((s) => s.status === 'fullført' && s.startedAt >= range.from && s.startedAt <= range.to).sort((a, b) => a.startedAt - b.startedAt).map((session): Entry => {
    const lines = (exsOf.get(session.id) ?? []).sort((a, b) => a.order - b.order).flatMap((ex): Line[] => {
      const exercise = byId.get(ex.exerciseId), sets = (setsOf.get(ex.id) ?? []).sort((a, b) => a.order - b.order);
      return exercise ? [{ ex, exercise, sets, work: sets.filter((s) => s.type === 'arbeid') }] : [];
    });
    return {
      session, place: placeName.get(session.locationId) ?? '', minutes: session.endedAt === null ? null : minutesBetween(session.startedAt, session.endedAt), lines,
      work: lines.reduce((n, l) => n + l.work.length, 0), kg: lines.reduce((n, l) => n + l.sets.reduce((k, s) => k + liftedKg(s, l.exercise), 0), 0),
      remarks: [session.kind === 'tøying' && 'bare tøying', isStrength(session) && session.phase === 'rolig' && 'rolig start', session.short && 'kort', session.picked ? 'valgte øvelser' : session.size && `${session.size} økt`, session.long && 'lang', session.bonus && 'bonus', session.easyWeek && 'lettere uke', session.uncounted && 'teller ikke'].filter((x) => x !== false && x !== undefined) as string[],
    };
  });
  const chosen = new Set(entries.map((e) => e.session.id)), access = d.places.find((p) => p.id === 'senter')?.access;
  const lastIn = (g: Point[]) => g.findLast((p) => chosen.has(p.sessionId))!.at;
  const top: TopRecord[] = [], records: RecordRow[] = [], development: Development[] = [];
  for (const exercise of d.exercises) {
    // Maskiner og kabler sammenlignes bare innen samme senter. Det beste tallet er fra senteret jeg brukte sist.
    const groups = byGym(exercise.equipment, pointsFor(exercise, setsBy.get(exercise.id) ?? [], all), access);
    for (const { points } of groups) for (const p of points.filter((x) => chosen.has(x.sessionId))) for (const record of recordsIn(exercise, points, p.sessionId).records) records.push({ at: p.at, session: all.get(p.sessionId)!, exercise, record });
    const points = groups.map((g) => g.points).filter((g) => g.some((p) => chosen.has(p.sessionId))).sort((a, b) => lastIn(b) - lastIn(a))[0], mine = points?.filter((p) => chosen.has(p.sessionId)) ?? [];
    if (!points) continue;
    const known = points.filter((p) => p.at <= range.to), best = bestsOf(exercise, known)[0];
    if (best) top.push({ exercise, best, first: known.length === 1 });
    development.push({ exercise, times: mine.length, first: topSet(exercise, mine[0]!), last: topSet(exercise, mine.at(-1)!) });
  }
  return { top: top.sort((a, b) => a.exercise.name.localeCompare(b.exercise.name, 'nb')), entries, records: records.sort((a, b) => a.at - b.at), development: development.sort((a, b) => b.times - a.times || a.exercise.name.localeCompare(b.exercise.name, 'nb')) };
}

/** Det beste settet: tyngst, eller med minst hjelp, og så flest reps, sekunder eller meter. */
function topSet(e: Exercise, p: Point): SetRow {
  const sign = e.type === 'assistert' ? -1 : 1, amount = (s: SetRow) => s.reps ?? s.seconds ?? s.meters ?? 0;
  return p.sets.reduce((a, b) => { const d = sign * ((b.kg ?? 0) - (a.kg ?? 0)); return d > 0 || (d === 0 && amount(b) > amount(a)) ? b : a; });
}

type Cell = string | number | null | undefined;
/** Tekst som begynner som en formel, får en apostrof foran, så Excel aldri regner den ut. Linjeskift blir mellomrom. */
function cell(c: Cell): string {
  if (c === null || c === undefined) return '';
  if (typeof c === 'number') return Number.isFinite(c) ? num(c) : '';
  const t = c.replace(/\s+/g, ' ').trim(), safe = /^[=+\-@]/.test(t) ? `'${t}` : t;
  return /[;"]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
const dateCell = (t: number) => dateKey(t).split('-').reverse().join('.');
const timeCell = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const SET_TYPE: Record<SetRow['type'], string> = { arbeid: 'Arbeidssett', oppvarming: 'Oppvarmingssett', dropp: 'Dropsett' };
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

const BASE = ['Type', 'Dato', 'Klokkeslett', 'Økt', 'Sted', 'Merknad', 'Øvelse', 'Settnummer', 'Settype', 'Vekt', 'Vektenhet', 'Reps', 'Meter', 'Sekunder', 'Per side', 'Kjentes',
  'Varighet (min)', 'Arbeidssett', 'Løftet vekt (kg)', 'Vurdering (1–5)', 'Kondisjonstype', 'Aktivitet', 'Runder', 'Distanse (km)', 'Motstand', 'Puls', 'Anstrengelse (1–10)', 'Rekord', 'Rekordverdi', 'Rekordenhet', 'Forrige verdi'] as const;
const EXTRA = { dagsform: ['Energi', 'Ledd', 'Lett økt'], vondt: ['Gjorde vondt', 'Vonde ledd', 'Hovent eller verre'], notater: ['Notat'] } as const satisfies Record<Private, readonly string[]>;
type Column = typeof BASE[number] | typeof EXTRA[Private][number];

/**
 * Én fil for norsk Excel: semikolon mellom kolonnene, komma som desimaltegn, og et merke først som gjør at æ, ø og å leses riktig.
 * Hver rad er en økt, et sett, en kondisjonsøkt eller en rekord. Kolonnen «Type» sier hvilken.
 */
export function toCsv(c: Collected, include: ReadonlySet<Private>): string {
  const columns: Column[] = [...BASE, ...PRIVATE.filter((p) => include.has(p)).flatMap((p): Column[] => [...EXTRA[p]])];
  const rows: Partial<Record<Column, Cell>>[] = [];
  const base = (e: Entry) => ({ Dato: dateCell(e.session.startedAt), Klokkeslett: timeCell(e.session.startedAt), Økt: e.session.name, Sted: e.place, Merknad: e.remarks.join(', ') });
  const val = (r: RecordRow, n: number): Cell => (r.exercise.equipment === 'strikk' ? recordValue(r.exercise, r.record, n) : n);
  const recordsOf = new Map<string, RecordRow[]>();
  for (const r of c.records) recordsOf.set(r.session.id, [...(recordsOf.get(r.session.id) ?? []), r]);
  for (const e of c.entries) {
    const { session: s } = e, f = s.form;
    const form: Partial<Record<Column, Cell>> = { Energi: f?.energy, Ledd: f?.body, 'Lett økt': s.light ? 'ja' : null, 'Vonde ledd': f?.joints.join(', '), 'Hovent eller verre': f?.swollen ? 'ja' : null };
    if (s.kind !== 'kondisjon') rows.push({ Type: 'Økt', ...base(e), 'Varighet (min)': e.minutes, Arbeidssett: e.work || null, 'Løftet vekt (kg)': e.kg || null, 'Vurdering (1–5)': s.rating, ...form, Notat: s.note });
    for (const l of e.lines) {
      const hurt = l.ex.pain ? l.ex.pain.joint ?? 'ja' : null;
      l.sets.forEach((x, n) => rows.push({
        Type: 'Sett', ...base(e), Øvelse: l.exercise.name, Settnummer: n + 1, Settype: SET_TYPE[x.type], Vekt: l.exercise.equipment === 'strikk' ? null : x.kg, Vektenhet: x.kg === null ? null : l.exercise.equipment === 'strikk' ? loadText(l.exercise, x.kg) : kgUnit(l.exercise), Reps: x.reps, Meter: x.meters, Sekunder: x.seconds,
        'Per side': l.exercise.perSide ? 'ja' : null, Kjentes: cap(feelOf(x) ?? ''), 'Løftet vekt (kg)': liftedKg(x, l.exercise) || null,
        // Vondt og notat gjelder hele øvelsen, så de står bare på det første settet.
        'Gjorde vondt': n === 0 ? hurt : null, Notat: n === 0 ? l.ex.note : null,
      }));
      // En øvelse uten sett vises bare når jeg har valgt å ta med det som forklarer den.
      if (!l.sets.length && ((include.has('vondt') && hurt) || (include.has('notater') && l.ex.note.trim()))) rows.push({ Type: 'Øvelse uten sett', ...base(e), Øvelse: l.exercise.name, 'Gjorde vondt': hurt, Notat: l.ex.note });
    }
    if (s.cardio) rows.push(cardioRow(s.cardio, base(e), s.kind === 'kondisjon' ? { ...form, 'Vurdering (1–5)': s.rating, Notat: s.note } : {}));
    for (const r of recordsOf.get(s.id) ?? []) {
      const { label, unit } = recordName(r.exercise, r.record);
      rows.push({ Type: 'Rekord', ...base(e), Øvelse: r.exercise.name, Rekord: label, Rekordverdi: val(r, r.record.value), Rekordenhet: unit, 'Forrige verdi': val(r, r.record.previous) });
    }
  }
  return `\uFEFF${[columns.map(cell).join(';'), ...rows.map((r) => columns.map((k) => cell(r[k])).join(';'))].join('\r\n')}\r\n`;
}

const cardioRow = (c: Cardio, base: object, more: object): Partial<Record<Column, Cell>> => ({
  ...base, ...more, Type: 'Kondisjon', 'Varighet (min)': c.minutes, Kondisjonstype: cap(CARDIO[c.type]), Aktivitet: cap(c.activity), Runder: c.rounds, 'Distanse (km)': c.km, Motstand: c.resistance, Puls: c.pulse, 'Anstrengelse (1–10)': c.effort,
  ...(c.worse?.length ? { 'Gjorde vondt': `verre etterpå: ${c.worse.join(', ')}` } : {}),
});

/** Merknadene i rapporten. «Lett økt» følger av dagsformen og vises bare når den er med. */
export const remarksOf = (e: Entry, include: ReadonlySet<Private>): string[] => [...e.remarks, ...(include.has('dagsform') && e.session.light ? [LIGHT] : [])];

export interface Totals { strength: number; work: number; kg: number; minutes: number; cardio: number; cardioMinutes: number; stretch: number }
export function totalsOf(c: Collected): Totals {
  const sum = (f: (e: Entry) => number) => c.entries.reduce((n, e) => n + f(e), 0);
  return {
    strength: sum((e) => Number(isStrength(e.session))), work: sum((e) => e.work), kg: Math.round(sum((e) => e.kg)), minutes: sum((e) => (e.session.kind === 'kondisjon' ? 0 : e.minutes ?? 0)),
    cardio: sum((e) => Number(!!e.session.cardio)), cardioMinutes: sum((e) => e.session.cardio?.minutes ?? 0), stretch: sum((e) => Number(e.session.kind === 'tøying')),
  };
}
