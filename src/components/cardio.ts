import type { Cardio, CardioStep, CardioType, Joint } from '../types';
import { cardioState, easyLevel, type CardioPast } from '../logic/cardio';
import { num } from '../logic/format';

export const CARDIO_CHOICE: Record<CardioType, { name: string; text: string }> = {
  rolig: { name: 'Rolig', text: 'Du kan snakke i hele setninger' },
  kort: { name: 'Kort etter styrken', text: '10–15 min rolig' },
  intervaller: { name: 'Lette intervaller', text: '6 × 1 min raskere, 2 min rolig mellom. 31 min i alt' },
  '4x4': { name: '4 × 4', text: '4 × 4 min anstrengende, 3 min rolig mellom. 40 min i alt' },
  fri: { name: 'Fri økt', text: 'Klokken teller oppover til du stopper' },
};

/** Ordene ved tallene 1–10. */
export const EFFORT = ['Nesten hvile', 'Veldig lett', 'Kan snakke lett', 'Hele setninger', 'Litt andpusten', 'Korte setninger', 'Bare noen ord', 'Enkeltord', 'Nesten alt', 'Alt jeg har'];

/** «Raskere», «Rolig» og så videre. */
export const stepName = (s: CardioStep, type: CardioType): string =>
  ({ varm: 'Rolig oppvarming', jobb: type === '4x4' ? 'Anstrengende' : 'Raskere', pause: 'Rolig', rolig: 'Rolig tempo', ned: 'Rolig avslutning' })[s.kind];
export const stepHelp = (s: CardioStep, type: CardioType): string =>
  s.kind !== 'jobb' ? 'Du skal kunne snakke i hele setninger.' : type === '4x4' ? 'Tungt, men jevnt. Du får bare sagt noen ord.' : 'Litt raskere enn rolig. Du får sagt korte setninger.';

export const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
export const jointList = (joints: Joint[]): string => (joints.length > 1 ? `${joints.slice(0, -1).join(', ')} og ${joints.at(-1)}` : joints[0] ?? '');

/** «12 av 20 minutter», eller «12 minutter» når klokken teller oppover. */
export function progressText(c: Cardio, now: number): string {
  const s = cardioState(c, now), done = Math.floor(s.elapsed / 60_000);
  return s.left === null ? `${done} ${done === 1 ? 'minutt' : 'minutter'}` : `${done} av ${Math.round(c.steps.reduce((n, x) => n + x.sec, 0) / 60)} minutter`;
}

/** Fakta på én linje: «Sykkel, 20 min, 6,5 km». */
export function cardioFacts(c: Cardio): string {
  return [cap(c.activity), c.rounds !== null && `${c.rounds} ${c.rounds === 1 ? 'runde' : 'runder'}`, c.km !== null && `${num(c.km)} km`, c.resistance !== null && `motstand ${num(c.resistance)}`, c.pulse !== null && `puls ${c.pulse}`].filter(Boolean).join(', ');
}

/** Hva svarene betyr for neste rolige økt. */
export function nextEasyText(past: CardioPast[]): string {
  const { minutes, streak } = easyLevel(past), last = past.at(-1);
  const next = `Neste rolige økt: ${minutes} minutter.`;
  if (last?.worse?.length) return `${next} Appen foreslår en annen aktivitet enn ${last.activity}.`;
  return minutes < 45 && streak === 1 ? `${next} Én lett økt til gir 5 minutter mer.` : next;
}
