import type { ExerciseType, Feel, Phase, SetRow } from '../types';
import { lighterKg, type Scale, stepWeight } from './weights';

/** Hvor lenge et ubesvart spørsmål står før det forsvinner av seg selv. */
export const ASK_MS = 30_000;

export const FEELS: { id: Feel; name: string; more: string }[] = [
  { id: 'tungt', name: 'Tungt', more: '0–1 til' },
  { id: 'passe', name: 'Passe', more: '2–3 til' },
  { id: 'lett', name: 'Lett', more: '4 eller flere' },
];
const ORDER: Feel[] = ['tungt', 'passe', 'lett'];

/** Gamle svar i reps: 0–1 er Tungt, 2–3 er Passe og 4 eller flere er Lett. */
export function feelFromReps(rir: number | null | undefined): Feel | null {
  if (rir === null || rir === undefined) return null;
  return rir <= 1 ? 'tungt' : rir <= 3 ? 'passe' : 'lett';
}

/** Svaret for ett sett. Sikkerhetskopier fra eldre versjoner har bare det gamle svaret. */
export function feelOf(s: Pick<SetRow, 'feel' | 'rir'>): Feel | null {
  return s.feel === undefined ? feelFromReps(s.rir) : s.feel;
}

type S = Pick<SetRow, 'type' | 'feel' | 'rir'>;

/** Svaret for en øvelse: siste arbeidssett. Er flere sett besvart, gjelder det tyngste svaret. */
export function exerciseFeel(sets: S[]): Feel | null {
  const answers = sets.filter((s) => s.type === 'arbeid').map(feelOf);
  return ORDER.find((f) => answers.includes(f)) ?? null;
}

/** Settet det skal spørres om: bare siste arbeidssett, bare rett etterpå, og bare når det er ubesvart. */
export function setToAsk(sets: (S & Pick<SetRow, 'id' | 'completedAt'>)[], workLeft: number, now: number): string | null {
  if (workLeft > 0) return null;
  const latest = sets.reduce<(typeof sets)[number] | undefined>((a, b) => (!a || b.completedAt > a.completedAt ? b : a), undefined);
  if (!latest || latest.type !== 'arbeid' || feelOf(latest) !== null || now - latest.completedAt >= ASK_MS) return null;
  return latest.id;
}

/** Hvorfor svaret ikke gir mer vekt neste gang. «gammel» er en økt som rettes i etterkant. */
export type Stop = 'vondt' | 'lett' | 'tyngst' | 'tempo' | 'gammel' | 'hopp' | null;

/** Hva svaret betyr for neste forslag. */
export function feelText(feel: Feel, phase: Phase, type: ExerciseType, max: number, stop: Stop = null): string {
  if (stop === 'gammel') return '';
  if (stop === 'vondt') return 'Notert. Øvelsen er markert med «Gjør vondt», så ingenting øker neste gang.';
  if (stop === 'lett') return 'Notert. En lett økt brukes ikke til å øke noe neste gang.';
  const help = type === 'assistert', weighted = type === 'vekt' || help;
  if (phase === 'rolig') {
    if (feel === 'tungt') return `Tyngre enn målet i rolig start. ${help ? 'Neste forslag er mer hjelp.' : weighted ? 'Neste forslag er lavere vekt.' : 'Ta det litt roligere neste gang.'}`;
    return `${feel === 'lett' ? 'Akkurat riktig i rolig start.' : 'Litt tyngre enn målet, men greit.'} ${help ? 'Neste forslag er samme hjelp.' : weighted ? 'Neste forslag er samme vekt.' : 'Fortsett slik.'}`;
  }
  if (feel === 'tungt') return `Nær grensen i dag. ${help ? 'Hjelpen blir ikke mindre' : weighted ? 'Vekten øker ikke' : 'Målet øker ikke'} neste gang.`;
  if (stop === 'hopp') return 'Notert. Nådde de tunge settene målet, blir det ett tungt sett til neste gang.';
  const start = feel === 'passe' ? 'Akkurat riktig.' : 'Du har mer å gå på.';
  if (stop === 'tempo') return `${start} Neste gang: flere rolige reps, eller en tyngre variant når alle settene når 15.`;
  if (stop === 'tyngst') return `${start} Neste gang: flere reps, eller roligere tempo når alle settene når 20.`;
  return weighted ? `${start} Neste gang: flere reps, eller ${help ? 'mindre hjelp' : 'mer vekt'} når alle settene når ${max}.` : `${start} Neste gang: flere reps.`;
}

/** Regel for rolig start: Tungt gir 10 % lavere belastning, Passe og Lett beholder. */
export function easyStartKg(kg: number, feel: Feel | null, type: ExerciseType, scale: Scale): number {
  if (feel !== 'tungt') return kg;
  if (type === 'assistert') return stepWeight(scale, stepWeight(scale, kg, 1), 1);
  return lighterKg(scale, kg, kg * 0.9);
}

/** Regel for økning: alle settene nådde øvre repsgrense, og svaret er ikke Tungt. Uten svar brukes bare reps. */
export function mayIncrease(reps: number[], plannedSets: number, max: number, feel: Feel | null): boolean {
  return reps.length >= plannedSets && reps.length > 0 && reps.every((r) => r >= max) && feel !== 'tungt';
}
