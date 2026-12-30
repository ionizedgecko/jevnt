import type { Location } from '../types';
import { dateKey, daysBetween } from './week';

export const WARN_DAYS = 14;
type Loc = Pick<Location, 'id' | 'endDate' | 'endAnswered' | 'endAsked'>;
export type EndState = { kind: 'varsel' | 'spør'; date: string; days: number;
  /** Hele spørsmålet vises bare den første dagen. Etterpå er det én rolig linje. */
  full: boolean };

const noon = (date: string) => new Date(`${date}T12:00:00`).getTime();

/** Varsel fra 14 dager før sluttdatoen, og spørsmål fra datoen til jeg har svart. Appen bytter aldri selv. */
export function endState(loc: Loc, usual: string, now: number): EndState | null {
  if (!loc.endDate || loc.id !== usual || loc.endAnswered === loc.endDate) return null;
  const days = daysBetween(now, noon(loc.endDate));
  if (days > WARN_DAYS) return null;
  return days > 0 ? { kind: 'varsel', date: loc.endDate, days, full: false } : { kind: 'spør', date: loc.endDate, days, full: !loc.endAsked || loc.endAsked === dateKey(now) };
}

/** «30. juni», med år når det ikke er i år. */
export function dateText(date: string, now: number): string {
  const d = new Date(noon(date));
  return d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', ...(d.getFullYear() === new Date(now).getFullYear() ? {} : { year: 'numeric' }) });
}

/** Stedet appen foreslår å bytte til: hjemme når det finnes, ellers det første andre stedet. */
export function moveTo<T extends { id: string }>(places: T[], from: string): T | undefined {
  return places.find((p) => p.id === 'hjemme' && p.id !== from) ?? places.find((p) => p.id !== from);
}
