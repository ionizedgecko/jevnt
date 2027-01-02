import type { Settings } from '../types';

let ctx: AudioContext | undefined;

/** Må kalles fra et trykk, ellers får ikke nettleseren lov til å spille lyd. */
export function unlockAudio(): void {
  ctx ??= new AudioContext();
  if (ctx.state !== 'running') void ctx.resume().catch(() => { /* Prøves igjen ved neste trykk. */ });
}

/** «bytte» er ett signal: bytt side, eller klokken starter. «ferdig» er to: øvelsen, pausen eller målet er ferdig. */
export type Signal = 'bytte' | 'ferdig';
/** Ett signal varer omtrent ett sekund. */
const LENGTH = 1, GAP = 0.35;
const COUNT: Record<Signal, number> = { bytte: 1, ferdig: 2 };

export type VibrationResult = 'av' | 'støttes ikke' | 'godtatt' | 'avvist';

/** «godtatt» betyr at nettleseren tok imot forsøket. Telefonen kan likevel la være å vibrere, for eksempel på lydløs. */
function vibrate(kind: Signal): VibrationResult {
  if (typeof navigator.vibrate !== 'function') return 'støttes ikke';
  const one = LENGTH * 900;
  return navigator.vibrate(COUNT[kind] === 1 ? [one] : [one, GAP * 1000 + 100, one]) ? 'godtatt' : 'avvist';
}

/** De samme signalene brukes for hvile, planke, oppvarming, tøying og kondisjon. */
export function signal(s: Pick<Settings, 'sound' | 'vibration' | 'volume'>, kind: Signal): VibrationResult {
  const result = s.vibration ? vibrate(kind) : 'av';
  if (s.sound && ctx) {
    const c = ctx, play = () => { for (let n = 0; n < COUNT[kind]; n++) beep(c, n * (LENGTH + GAP), s.volume === 'høy' ? 0.9 : 0.35); };
    if (c.state === 'running') play(); else void c.resume().then(play, () => { /* Nettleseren tillater ikke lyd nå. */ });
  }
  return result;
}

/** En skarp tone som veksler mellom to høyder. Den ligger over det meste av musikken, så den høres godt. */
function beep(c: AudioContext, wait: number, volume: number): void {
  const osc = c.createOscillator(), gain = c.createGain(), t = c.currentTime + wait + 0.02;
  osc.type = 'square';
  for (let n = 0; n < 8; n++) osc.frequency.setValueAtTime(n % 2 ? 2600 : 2000, t + n * (LENGTH / 8));
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  gain.gain.setValueAtTime(volume, t + LENGTH - 0.05);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + LENGTH);
  osc.connect(gain).connect(c.destination);
  osc.start(t);
  osc.stop(t + LENGTH);
}
