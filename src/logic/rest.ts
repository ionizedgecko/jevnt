/** Gjenstående sekunder regnes alltid fra sluttidspunktet, så tiden er riktig etter pauser i bakgrunnen. */
export function remaining(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** Flytter slutten av pausen. Er pausen over, regnes tillegget fra nå. */
export function adjustRest(endsAt: number, now: number, seconds: number): number {
  return Math.max(now, Math.max(endsAt, now) + seconds * 1000);
}

/** Signal gis bare når pausen nettopp er ferdig, ikke når appen åpnes lenge etterpå. */
export function shouldSignal(endsAt: number, now: number): boolean {
  return now >= endsAt && now - endsAt < 3000;
}

export const REST_MIN = 30, REST_MAX = 300, REST_STEP = 15;
/** Ett steg kortere eller lengre hviletid for en øvelse. */
export function stepRest(sec: number, dir: 1 | -1): number {
  const next = dir > 0 ? Math.floor(sec / REST_STEP) * REST_STEP + REST_STEP : Math.ceil(sec / REST_STEP) * REST_STEP - REST_STEP;
  return Math.min(REST_MAX, Math.max(REST_MIN, next));
}
