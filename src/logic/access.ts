import type { Access, Equipment } from '../types';
import { type EndState, WARN_DAYS, dateText } from './move';
import { dateKey, daysBetween } from './week';

/** Senteret alt fra før tilgangene fantes, hører til. */
export const FIRST_GYM = 'senter-1';
type Dates = Pick<Access, 'from' | 'to'>;

const noon = (date: string) => new Date(`${date}T12:00:00`).getTime();
/** Datoene «ÅÅÅÅ-MM-DD» kan sammenlignes som tekst. Begge dagene er med. */
const starts = (a: Dates) => a.from ?? '0000-00-00', ends = (a: Dates) => a.to ?? '9999-99-99';
const covers = (a: Dates, day: string) => starts(a) <= day && day <= ends(a);
const live = (list: Access[] | undefined) => (list ?? []).filter((a) => !a.deleted);
const newest = (a: Access, b: Access) => starts(b).localeCompare(starts(a));

/** Tilgangene som vises, nyeste først. */
export const accessList = (list: Access[] | undefined): Access[] => live(list).sort(newest);

export type AccessStatus = 'nå' | 'kommer' | 'utløpt';
export function accessStatus(a: Dates, now: number): AccessStatus {
  const day = dateKey(now);
  return covers(a, day) ? 'nå' : starts(a) > day ? 'kommer' : 'utløpt';
}
export const currentAccess = (list: Access[] | undefined, now: number): Access | undefined => live(list).find((a) => covers(a, dateKey(now)));

const RANK: Record<AccessStatus, number> = { nå: 0, kommer: 1, utløpt: 2 };
/** Rekkefølgen på tilgangssiden: den som gjelder nå, så de som kommer (den nærmeste først), så de tidligere (den siste først). */
export const accessOrder = (list: Access[] | undefined, now: number): Access[] => accessList(list).sort((a, b) => {
  const x = accessStatus(a, now), y = accessStatus(b, now);
  return RANK[x] - RANK[y] || (x === 'kommer' ? newest(b, a) : newest(a, b));
});

/** «1. mars 2031 til 30. juni 2031», «Fra 1. mars 2031, uten sluttdato» eller «Frem til 30. juni 2031». */
export function accessText(a: Dates): string {
  if (!a.from) return a.to ? `Frem til ${dateText(a.to)}` : 'Uten sluttdato';
  return a.to ? `${dateText(a.from)} til ${dateText(a.to)}` : `Fra ${dateText(a.from)}, uten sluttdato`;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const real = (d: string) => DATE.test(d) && !Number.isNaN(noon(d)) && dateKey(noon(d)) === d;

/** Hva som er galt med datoene, eller null når tilgangen kan lagres. `id` er tilgangen som endres. */
export function accessError(list: Access[] | undefined, next: Dates, id?: string): string | null {
  const before = live(list).find((a) => a.id === id);
  // Bare den som fantes før tilgangene kom, kan mangle fra-dato.
  if (next.from === null ? !before || before.from !== null : !real(next.from)) return 'Velg en fra-dato.';
  if (next.to !== null && !real(next.to)) return 'Til-datoen er ikke gyldig.';
  if (ends(next) < starts(next)) return 'Til-datoen må være samme dag som fra-datoen eller senere.';
  const hit = live(list).find((a) => a.id !== id && starts(a) <= ends(next) && starts(next) <= ends(a));
  if (!hit) return null;
  if (hit.to === null && starts(hit) < starts(next)) return 'En tilgang du har fra før, har ingen sluttdato. Sett en sluttdato på den først.';
  return `Datoene overlapper med en tilgang du har fra før: ${accessText(hit)}. Endre datoene, så de ikke går over i hverandre.`;
}

/** Varselet før slutt og spørsmålet etterpå. Ingenting når en ny tilgang tar over med en gang. */
export function accessEnd(list: Access[] | undefined, now: number): (EndState & { access: Access }) | null {
  const day = dateKey(now), a = accessList(list).find((x) => starts(x) <= day);
  if (!a?.to || a.endAnswered) return null;
  const days = daysBetween(now, noon(a.to));
  if (days > WARN_DAYS) return null;
  if (live(list).some((x) => x.id !== a.id && x.from && x.from > a.to! && daysBetween(noon(a.to!), noon(x.from)) <= 1)) return null;
  if (days > 0 && a.warnAnswered === a.to) return null;
  return days > 0 ? { kind: 'varsel', date: a.to, days, full: false, access: a }
    : { kind: 'spør', date: a.to, days, full: !a.endAsked || a.endAsked === day, access: a };
}

/** Tilgangen som har startet mens jeg trener et annet sted. `arrivedAt` er når jeg sist byttet sted for godt. */
export function accessStart(list: Access[] | undefined, arrivedAt: number | undefined, now: number): Access | null {
  const a = currentAccess(list, now);
  if (!a?.from || a.startAnswered) return null;
  // Har jeg byttet bort etter at tilgangen startet, har jeg alt valgt.
  return arrivedAt !== undefined && dateKey(arrivedAt) >= a.from ? null : a;
}

/** Senteret jeg trente på en dag. Uten tilgang den dagen, for eksempel med dagskort, gjelder det siste. */
export function gymAt(list: Access[] | undefined, at: number): string {
  const day = dateKey(at), all = [...(list ?? [])].sort(newest), started = all.filter((a) => starts(a) <= day);
  const pick = started.find((a) => !a.deleted && covers(a, day)) ?? started.find((a) => covers(a, day)) ?? started.find((a) => !a.deleted) ?? started[0];
  return pick?.gym ?? FIRST_GYM;
}

/** Maskiner og kabler er ulike fra senter til senter. Assistert pull-up er også en maskin. */
export const isMachine = (equipment: Equipment): boolean => equipment === 'maskin' || equipment === 'kabel' || equipment === 'assistert';

/** Senterne jeg kan velge mellom når jeg legger til en tilgang, sist brukte først. */
export function gyms(list: Access[] | undefined): { gym: string; name: string }[] {
  const all = [...(list ?? [])].sort(newest), ids = [...new Set(all.map((a) => a.gym))];
  const order = [...ids].reverse();
  return ids.map((gym) => ({ gym, name: all.find((a) => a.gym === gym && a.name)?.name || (ids.length > 1 ? `Senter ${order.indexOf(gym) + 1}` : '') }));
}

/** Slettes en tilgang med økter i, beholdes datoene skjult, så øktene fortsatt hører til riktig senter. */
export function removeAccess(list: Access[], id: string, sessionTimes: number[], now: number): Access[] {
  const day = dateKey(now);
  return list.flatMap((a) => {
    if (a.id !== id) return [a];
    if (!sessionTimes.some((t) => covers(a, dateKey(t)))) return [];
    return [{ ...a, deleted: true, to: ends(a) < day ? a.to : day }];
  });
}

/** Sluttdatoen fra før tilgangene fantes, som første rad i listen. */
export function firstAccess(loc: { endDate: string | null; endAnswered?: string; endAsked?: string; endEdited?: boolean }): Access[] {
  if (!loc.endDate) return [];
  return [{ id: 'forste', from: null, to: loc.endDate, name: '', gym: FIRST_GYM, ...(loc.endEdited ? {} : { imported: true }),
    ...(loc.endAnswered === loc.endDate ? { endAnswered: true } : {}), ...(loc.endAsked ? { endAsked: loc.endAsked } : {}) }];
}

/** Brukes når databasen oppgraderes og når en eldre kopi hentes inn. Rører ingenting når tilgangene alt finnes. */
export function withAccess<T extends { id: string; access?: Access[]; endDate: string | null; endAnswered?: string; endAsked?: string; endEdited?: boolean }>(loc: T): T {
  if (loc.id !== 'senter' || loc.access || !loc.endDate) return loc;
  return { ...loc, access: firstAccess(loc) };
}

/** Sluttdatoen fra startfilen. Har jeg lagt inn eller endret en tilgang selv, gjelder den. */
export function importedAccess(list: Access[] | undefined, endDate: string): Access[] {
  if (list && !(list.length === 1 && list[0]!.imported)) return list;
  return list?.[0]?.to === endDate ? list : firstAccess({ endDate });
}

/** Øktene delt etter senter når øvelsen er i en maskin eller kabel. Senteret jeg brukte sist, står først. */
export function byGym<P extends { at: number }>(equipment: Equipment, points: P[], list: Access[] | undefined): { gym: string; points: P[] }[] {
  if (!isMachine(equipment) || !list || new Set(list.map((a) => a.gym)).size + Number(!list.some((a) => a.gym === FIRST_GYM)) < 2) return points.length ? [{ gym: FIRST_GYM, points }] : [];
  const groups = new Map<string, P[]>();
  for (const p of points) { const gym = gymAt(list, p.at), g = groups.get(gym); if (g) g.push(p); else groups.set(gym, [p]); }
  return [...groups].map(([gym, own]) => ({ gym, points: own })).sort((a, b) => b.points.at(-1)!.at - a.points.at(-1)!.at);
}
