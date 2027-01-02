import type { Exercise } from '../types';
import { LAST, level, NEVER, sameKind, samePart } from './joints';

type Ex = Pick<Exercise, 'id' | 'name' | 'primary' | 'secondary' | 'equipment' | 'alternatives' | 'perSide'>;
export interface Similar { id: string; why: string }
const LEAST = 3, MOST = 4;

const WITH: Record<Exercise['equipment'], string> = {
  maskin: 'i maskin', kabel: 'med kabel', 'en manual': 'med én manual', 'to manualer': 'med to manualer', stang: 'med stang', assistert: 'med hjelp fra maskinen',
  kropp: 'uten vekter', bære: 'med vekter i hendene', kettlebell: 'med kettlebell', strikk: 'med strikk',
};
/** Kort grunn til at øvelsen foreslås: musklene, og det som er annerledes. */
export function whySimilar(from: Ex, to: Ex): string {
  const muscles = from.primary !== to.primary ? `Trener mest ${to.primary}` : from.secondary[0] === to.secondary[0] ? 'Samme muskler' : `Trener også ${to.primary}`;
  return `${muscles}, ${WITH[to.equipment]}${to.perSide && !from.perSide ? ', én side om gangen' : ''}`;
}

/** De tre eller fire som ligner mest: alternativene som står på øvelsen, og så andre for samme del av kroppen. `ok` sier om øvelsen passer stedet og økten. */
export function mostLike(from: Ex, all: Ex[], ok: (id: string) => boolean): Similar[] {
  const fits = all.filter((e) => e.id !== from.id && ok(e.id)), rank = (e: Ex) => Number(e.primary !== from.primary) * 4 + Number(!sameKind(from.id, e.id)) * 2 + Math.abs(level(e.id) - level(from.id));
  const named = from.alternatives.flatMap((id) => fits.find((e) => e.id === id) ?? []);
  const near = fits.filter((e) => !named.includes(e) && !NEVER.has(e.id) && samePart(from.id, e.id)).sort((a, b) => rank(a) - rank(b));
  const good = [...named, ...near.filter((e) => !LAST.has(e.id))].slice(0, MOST);
  // Øvelser som bare tar en del av bevegelsen, tas med når det ellers blir for få.
  return [...good, ...near.filter((e) => LAST.has(e.id)).slice(0, Math.max(0, LEAST - good.length))].map((e) => ({ id: e.id, why: whySimilar(from, e) }));
}
