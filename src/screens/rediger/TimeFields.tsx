import { dateKey } from '../../logic/week';

export interface When { date: string; time: string; minutes: string }

const clockOf = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const whenOf = (start: number, end: number | null): When => ({ date: dateKey(start), time: clockOf(start), minutes: end === null ? '' : String(Math.round((end - start) / 60_000)) });

/** Tidspunktene, eller en forklaring når noe mangler eller er frem i tid. */
export function readWhen(w: When, now: number): { start: number; end: number | null } | { error: string } {
  const start = new Date(`${w.date}T${w.time}`).getTime();
  if (!w.date || !w.time || Number.isNaN(start)) return { error: 'Fyll inn dato og klokkeslett.' };
  if (start > now) return { error: 'Tidspunktet er frem i tid.' };
  const minutes = w.minutes.trim() === '' ? null : Number(w.minutes);
  if (minutes !== null && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 600)) return { error: 'Varigheten må være 1–600 minutter, eller tom.' };
  return { start, end: minutes === null ? null : start + minutes * 60_000 };
}

export function TimeFields({ value, onChange, required }: { value: When; onChange: (w: When) => void; required?: boolean }) {
  const set = (key: keyof When) => (e: { currentTarget: HTMLInputElement }) => onChange({ ...value, [key]: e.currentTarget.value });
  return (
    <div class="fields">
      <label class="note">Dato<input type="date" value={value.date} max={dateKey(Date.now())} onInput={set('date')} /></label>
      <label class="note">Startet kl.<input type="time" value={value.time} onInput={set('time')} /></label>
      <label class="note">{required ? 'Minutter' : 'Minutter, valgfritt'}<input type="number" inputMode="numeric" min="1" max="600" value={value.minutes} onInput={set('minutes')} /></label>
    </div>
  );
}
