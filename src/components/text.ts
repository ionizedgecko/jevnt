import type { Exercise, ExerciseType, Joint, SetRow } from '../types';
import { num } from '../logic/format';
import type { Best } from '../logic/records';
import { barPlates } from '../logic/progression';
import { platesFor, type Scale } from '../logic/weights';

export const JOINTS: Joint[] = ['kne', 'fot', 'ankel', 'hofte', 'rygg', 'skulder', 'albue', 'håndledd', 'fingre', 'nakke'];

export function goalText(g: { sets: number; min: number; max: number }, type: ExerciseType, perSide?: boolean): string {
  const range = g.min === g.max ? `${g.min}` : `${g.min}–${g.max}`;
  const unit = type === 'distanse' ? ' m' : type === 'tid' ? ' sek' : '';
  return `${g.sets} × ${range}${unit}${perSide ? ' per side' : ''}`;
}

export function setText(s: Pick<SetRow, 'kg' | 'reps' | 'meters' | 'seconds'>): string {
  const amount = s.meters !== null ? `${num(s.meters)} m` : s.seconds !== null ? `${num(s.seconds)} sek` : `${s.reps ?? 0}`;
  return s.kg !== null ? `${num(s.kg)}\u00a0kg\u00a0×\u00a0${amount}` : s.reps !== null ? `${amount} reps` : amount;
}

/** Alle settene på én linje. Er vekten lik, skrives den bare én gang: «60 kg × 10, 10, 9». */
export function setsText(sets: Pick<SetRow, 'kg' | 'reps' | 'meters' | 'seconds'>[]): string {
  const [first, ...rest] = sets;
  if (!first) return '';
  const same = first.kg !== null && sets.every((s) => s.kg === first.kg);
  return [setText(first), ...rest.map((s) => (same ? setText({ ...s, kg: null }).replace(' reps', '') : setText(s)))].join(', ');
}

export function dayText(time: number): string {
  return new Date(time).toLocaleDateString('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** «kl. 17.42» i dag, ellers med dag. */
export function startedText(time: number, now = Date.now()): string {
  const at = `kl. ${new Date(time).toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' }).replace(':', '.')}`;
  return new Date(time).toDateString() === new Date(now).toDateString() ? at : `${dayText(time)} ${at}`;
}

/** «Forside lår og sete». */
export function muscleText(e: Pick<Exercise, 'primary' | 'secondary'>): string {
  const t = e.secondary[0] ? `${e.primary} og ${e.secondary[0]}` : e.primary;
  return t[0]!.toUpperCase() + t.slice(1);
}

/** «2 × 5 kg + 1,25 kg». */
function group(plates: number[]): string {
  const counts = new Map<number, number>();
  for (const p of plates) counts.set(p, (counts.get(p) ?? 0) + 1);
  return [...counts].map(([kg, n]) => `${n > 1 ? `${n} × ` : ''}${num(kg)} kg`).join(' + ');
}

/** Skivene for vekten: fra mine egne skiver, eller en vanlig stang på 20 kg. Null når øvelsen ikke bruker skiver. */
export function plateText(scale: Scale, equipment: Exercise['equipment'], kg: number | null): string | null {
  if (kg === null) return null;
  if ('loads' in scale) {
    const own = platesFor(scale, kg);
    if (own) return own.length ? `På hver side: ${group(own)}` : 'Uten skiver';
    return `Kan ikke bygges med skivene dine. Nærmeste under: ${num(scale.loads.findLast((l) => l.kg <= kg)?.kg ?? scale.loads[0]!.kg)} kg`;
  }
  if (equipment !== 'stang') return null;
  if (kg < 20) return 'Lettere enn en vanlig stang på 20 kg';
  const plates = barPlates(kg);
  return !plates ? 'Går ikke opp med vanlige skiver og 20 kg stang' : plates.length ? `20 kg stang, på hver side: ${group(plates)}` : '20 kg stang uten skiver';
}

/** Enheten for vekt, med hva tallet gjelder. */
export function kgUnit(e: Pick<Exercise, 'type' | 'equipment'>): string {
  return e.type === 'assistert' ? 'kg hjelp' : e.equipment === 'to manualer' ? 'kg per manual' : e.equipment === 'bære' ? 'kg per hånd' : 'kg';
}

/** Navn og tall for en rekord, for eksempel «Flest reps med 60 kg» og «9 reps». */
export function recordText(e: Pick<Exercise, 'type' | 'equipment'>, r: Pick<Best, 'kind' | 'kg'>, value: number): { label: string; value: string } {
  const at = r.kg === null ? '' : ` med ${num(r.kg)} ${kgUnit(e)}`;
  return {
    label: { vekt: 'Tyngste vekt', styrke: 'Beregnet styrke', hjelp: 'Minst hjelp', reps: `Flest reps${at}`, sekunder: `Lengste tid${at}`, meter: `Lengste avstand${at}` }[r.kind],
    value: `${num(value)} ${{ vekt: kgUnit(e), styrke: 'kg', hjelp: 'kg', reps: 'reps', sekunder: 'sek', meter: 'm' }[r.kind]}`,
  };
}
