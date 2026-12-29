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
