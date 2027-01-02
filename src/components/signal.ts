let ctx: AudioContext | undefined;

/** Må kalles fra et trykk, ellers får ikke nettleseren lov til å spille lyd. */
export function unlockAudio(): void {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
}

/** Tre tydelige vibrasjoner på 300 ms når pausen er ferdig. */
const PATTERN = [300, 150, 300, 150, 300];

export type VibrationResult = 'av' | 'støttes ikke' | 'godtatt' | 'avvist';

/** «godtatt» betyr at nettleseren tok imot forsøket. Telefonen kan likevel la være å vibrere, for eksempel på lydløs. */
function vibrate(short: boolean): VibrationResult {
  if (typeof navigator.vibrate !== 'function') return 'støttes ikke';
  return navigator.vibrate(short ? [300] : PATTERN) ? 'godtatt' : 'avvist';
}

/** `short` er signalet når klokken på en øvelse starter: ett støt og én tone. */
export function signal(sound: boolean, vibration: boolean, short = false): VibrationResult {
  const result = vibration ? vibrate(short) : 'av';
  if (sound && ctx) beep(ctx, short);
  return result;
}

function beep(ctx: AudioContext, short: boolean): void {
  for (const [i, freq] of (short ? [880] : [660, 880]).entries()) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + i * 0.2;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  }
}
