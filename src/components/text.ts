import type { Exercise, ExerciseType, Joint, SetRow } from '../types';
import { num } from '../logic/format';
import type { Proposal } from '../logic/progression';
import type { Best } from '../logic/records';
import { type Gear, plateChange, type Setup } from '../logic/weights';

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

/** «på treningssenteret», «hjemme», eller navnet på et annet sted. */
export const atPlace = (l: { id: string; name: string }): string => ({ senter: 'på treningssenteret', hjemme: 'hjemme', uten: 'uten utstyr' })[l.id] ?? `på «${l.name}»`;
/** «Bytt til hjemme». */
export const toPlace = (l: { id: string; name: string }): string => ({ senter: 'treningssenteret', hjemme: 'hjemme', uten: 'trening uten utstyr' })[l.id] ?? `«${l.name}»`;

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

/** «1 skive på 20 kg og 2 skiver på 1,25 kg». */
export function plateList(plates: number[]): string {
  const sizes = [...new Set(plates)].map((kg) => { const n = plates.filter((p) => p === kg).length; return `${n}\u00a0${n === 1 ? 'skive' : 'skiver'}\u00a0på\u00a0${num(kg)}\u00a0kg`; });
  return sizes.length > 1 ? `${sizes.slice(0, -1).join(', ')} og ${sizes.at(-1)}` : sizes[0] ?? '';
}
const where = (gear: Gear) => (gear === 'stang' ? 'på hver side' : 'i hver ende');

/** Linjene under tegningen. */
export function plateLines(s: Setup): string[] {
  const bar = s.gear === 'stang' ? `Stang: ${num(s.bar)} kg${s.collars ? `. Låser: ${num(s.collars)} kg` : ''}` : `Håndtak: ${num(s.bar)} kg`;
  return [bar, s.plates.length ? `Sett ${where(s.gear)}: ${plateList(s.plates)}` : s.gear === 'stang' ? 'Bare stangen' : 'Bare håndtaket',
    ...(s.gear === 'to manualer' ? ['Gjør likt på begge manualene'] : [])];
}

/** Hva som skal av og på når vekten endres. */
export function changeLines(gear: Gear, from: number[], to: number[]): string[] {
  const { off, on } = plateChange(from, to);
  return [...(off.length ? [`Ta av ${where(gear)}: ${plateList(off)}`] : []), ...(on.length ? [`Legg til ${where(gear)}: ${plateList(on)}`] : [])];
}

/** Beskjeden om at vekten har gjort vondt før. */
export function hurtText(type: ExerciseType, h: { kg: number; at: number; heavier: boolean }): string {
  const day = new Date(h.at).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long' }), help = type === 'assistert';
  if (h.heavier) return `${help ? `Med ${num(h.kg)} kg hjelp gjorde det` : `${num(h.kg)} kg gjorde`} vondt ${day}, og dette er tyngre. Kjenn etter.`;
  return `${help ? 'Med denne hjelpen gjorde det' : 'Denne vekten gjorde'} vondt ${day}. Kjenn etter.`;
}

/** Forslaget til neste gang på én linje: «62,5 kg, 3 × 6 eller flere reps». */
export function proposalText(e: Pick<Exercise, 'type' | 'equipment' | 'perSide'>, p: Pick<Proposal, 'kg' | 'amounts' | 'orMore' | 'tempo'>, sets: number): string {
  const list = p.amounts.slice(0, sets), same = list.every((n) => n === list[0]);
  const unit = e.type === 'distanse' ? 'm' : e.type === 'tid' ? 'sek' : 'reps';
  const amount = same ? `${list.length} × ${num(list[0] ?? 0)}${p.orMore ? ' eller flere' : ''}` : list.map(num).join('/');
  const weight = e.equipment === 'kropp' ? '' : p.kg === null ? 'Finn vekten selv, ' : `${num(p.kg)} ${kgUnit(e)}, `;
  return `${weight}${amount} ${unit}${e.perSide ? ' per side' : ''}${p.tempo ? ', rolig tempo' : ''}`;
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
