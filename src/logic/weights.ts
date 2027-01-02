import { BARE } from '../data/exercises';
import type { Band, Equipment, HandWeights, Location, Plate } from '../types';

/** Vektsteg når det ikke er valgt et eget for øvelsen. */
export const DEFAULT_STEP: Record<Equipment, number> = {
  maskin: 5, kabel: 5, 'en manual': 2, 'to manualer': 2, stang: 2.5, assistert: 5, kropp: 1, bære: 2, kettlebell: 4, strikk: 1,
};

/** Øvelser som skal være veldig lette, trenger mindre steg. */
const SMALL_STEP: Record<string, number> = { 'utrotasjon-kabel': 2.5 };

export interface Load { kg: number; perSide: number[] }

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

/**
 * Alle vekter som kan bygges med lik vekt på begge sider, fra lettest til tyngst.
 * `implementsCount` er antall like stenger eller manualer skivene skal fordeles på.
 * Vektene rundes til 0,1 kg. Gir flere kombinasjoner samme vekt, velges den med færrest skiver.
 */
export function buildLoads(empty: number, plates: Plate[], implementsCount: number): Load[] {
  let combos: number[][] = [[]];
  for (const p of [...plates].sort((a, b) => b.kg - a.kg)) {
    const max = Math.floor(p.count / (2 * implementsCount));
    // Samme sum med flere skiver trengs aldri. Uten dette vokser listen seg enorm med mange slags skiver.
    const sums = new Map<number, number[]>();
    for (const c of combos) for (let n = 0; n <= max; n++) {
      const next = [...c, ...Array<number>(n).fill(p.kg)], sum = round(next.reduce((a, b) => a + b, 0), 3), old = sums.get(sum);
      if (!old || next.length < old.length) sums.set(sum, next);
    }
    combos = [...sums.values()];
  }
  const best = new Map<number, Load>();
  for (const perSide of combos) {
    const kg = round(empty + 2 * perSide.reduce((a, b) => a + b, 0), 1);
    const old = best.get(kg);
    if (!old || perSide.length < old.perSide.length) best.set(kg, { kg, perSide });
  }
  return [...best.values()].sort((a, b) => a.kg - b.kg);
}

type Kit = Pick<Location, 'barbell' | 'dumbbells'> & Partial<Pick<Location, 'hand' | 'kettlebells' | 'bands'>>;

/** Styrken på strikkene. Tallet lagres der vekten ellers står. */
export const BANDS: Band[] = ['lett', 'middels', 'tung'];
export const bandLevel = (b: Band): number => BANDS.indexOf(b) + 1;
export const bandName = (level: number): Band => BANDS[Math.min(3, Math.max(1, Math.round(level))) - 1]!;
const whole = (list: number[]): Load[] => [...new Set(list)].sort((a, b) => a - b).map((kg) => ({ kg, perSide: [] }));
function handLoads(h: HandWeights, two: boolean): Load[] | null {
  if (h.kind === 'fast') { const l = h.list.filter((x) => !two || x.two); return l.length ? whole(l.map((x) => x.kg)) : null; }
  if (two && !h.two) return null;
  return whole(Array.from({ length: Math.floor((h.max - h.min) / h.step + 1e-9) + 1 }, (_, n) => round(h.min + n * h.step, 2)).concat(h.max));
}

/** Mulige vekter fra skivene på stedet, eller null når vekten går i faste steg. */
export function loadsFor(gear: Kit, equipment: Equipment): Load[] | null {
  if (equipment === 'stang' && gear.barbell) {
    return buildLoads(gear.barbell.bar + gear.barbell.collars, gear.barbell.plates, 1);
  }
  if (equipment === 'strikk') return gear.bands?.length ? whole(gear.bands.map(bandLevel)) : null;
  if (equipment === 'kettlebell') return gear.kettlebells?.length ? whole(gear.kettlebells) : null;
  if (gear.hand && (equipment === 'en manual' || equipment === 'to manualer')) return handLoads(gear.hand, equipment === 'to manualer');
  const d = gear.dumbbells;
  if (!d) return null;
  if (equipment === 'to manualer' && d.count === 1) return null;
  if (equipment === 'to manualer') return buildLoads(d.handle, d.plates, 2);
  if (equipment === 'en manual') {
    const all = buildLoads(d.handle, d.plates, 1);
    return d.singleConfirmed ? all : all.filter((l) => l.kg <= d.singleUnconfirmedMax);
  }
  return null;
}

/** Vektene som kan velges. `bar` er stangen: da er den letteste vekten stangen alene, og stegene regnes derfra. */
export type Scale = ({ loads: Load[]; /** Hele vekter som ikke kan bygges, så hoppene kan være store. */ whole?: boolean; /** Strikker: 1–3, ikke kg. */ band?: boolean } | { step: number; bar?: number; /** Vektene som finnes, er ikke lagt inn. Da foreslås bare vekter jeg har brukt. */ free?: boolean }) & {
  /** Øvelsen kan også gjøres uten vekt. Det lagres som 0 kg, og ligger under den letteste vekten. */ zero?: true };
export const isBare = (s: Scale): boolean => !!s.zero;
export const isBand = (s: Scale): boolean => 'loads' in s && !!s.band;
/** Kan jeg velge vekt eller strikk for øvelsen? Er styrken på strikkene ikke lagt inn, telles bare reps. */
export const hasLoad = (e: { equipment: Equipment }, scale: Scale): boolean => e.equipment !== 'kropp' && (e.equipment !== 'strikk' || isBand(scale));
/** Så mange flere reps trengs før et hopp på mer enn 20 %. */
const MORE_FIRST = 5;
/** Øvre grense for reps. Er neste vekt mer enn 20 % tyngre, er den høyere. */
export function ceiling(scale: Scale, kg: number | null, max: number): number {
  return bigJump(scale, kg) ? max + MORE_FIRST : max;
}
/** Neste vekt er mer enn 20 % tyngre, og finnes ikke i mindre trinn. Da byttes ett sett om gangen. */
export const bigJump = (scale: Scale, kg: number | null): boolean => !!kg && 'loads' in scale && !!scale.whole && stepWeight(scale, kg, 1) > kg * 1.2 + 1e-9;
/** Settene er delt mellom to vekter med et stort hopp imellom. */
export function isSplit(scale: Scale, sets: { kg: number | null }[]): boolean {
  const all = sets.flatMap((s) => (s.kg === null ? [] : [s.kg])), high = Math.max(0, ...all), low = high ? stepWeight(scale, high, -1) : 0;
  return low < high && bigJump(scale, low) && all.length === sets.length && all.includes(low) && all.every((k) => k === low || k === high);
}
export const isFree = (s: Scale): boolean => 'step' in s && !!s.free;
const LOOSE: Equipment[] = ['stang', 'en manual', 'to manualer', 'kettlebell'];

const DEFAULT_BAR = 20;
/** Minste steg på en vanlig stang: 1,25 kg på hver side. */
export const BAR_STEP = 2.5;
type Place = Kit & Pick<Location, 'steps' | 'bars'> & Partial<Pick<Location, 'id'>>;
export const barOf = (loc: Pick<Location, 'bars'>, exerciseId: string): number => loc.bars?.[exerciseId] ?? DEFAULT_BAR;

export function scaleFor(loc: Place, exercise: { id: string; equipment: Equipment }): Scale {
  const loads = loadsFor(loc, exercise.equipment), zero = BARE.has(exercise.id) ? { zero: true as const } : {};
  if (loads) return { ...zero, loads, ...(exercise.equipment === 'strikk' ? { band: true } : exercise.equipment === 'kettlebell' || (loc.hand?.kind === 'fast' && exercise.equipment !== 'stang') ? { whole: true } : {}) };
  const free = loc.id === 'hjemme' && LOOSE.includes(exercise.equipment) ? { free: true } : {};
  const step = loc.steps[exercise.id] ?? SMALL_STEP[exercise.id] ?? DEFAULT_STEP[exercise.equipment];
  return exercise.equipment === 'stang' ? { step: Math.max(BAR_STEP, step), bar: barOf(loc, exercise.id), ...free, ...zero } : { step, ...free, ...zero };
}

/** Nærmeste mulige vekt som ikke er tyngre enn målet. Er alt tyngre, gis den letteste. */
export function roundDown(scale: Scale, target: number): number {
  if (scale.zero && target <= 0) return 0;
  if ('step' in scale) { const from = scale.bar ?? 0; return Math.max(from, round(from + Math.floor((target - from) / scale.step + 1e-9) * scale.step, 2)); }
  const ok = scale.loads.filter((l) => l.kg <= target + 1e-9);
  return (ok.at(-1) ?? scale.loads[0])?.kg ?? 0;
}

/** Høyst `target`. Finnes ingen lettere vekt enn `kg`, blir det uten vekt når øvelsen kan gjøres slik. */
export function lighterKg(scale: Scale, kg: number, target: number): number {
  const low = roundDown(scale, target);
  return low < kg ? low : scale.zero ? 0 : Math.min(kg, low);
}

/** Ett steg opp eller ned. Stopper på letteste og tyngste mulige vekt, eller på uten vekt. */
export function stepWeight(scale: Scale, current: number, dir: 1 | -1): number {
  if ('step' in scale) {
    const { step, bar } = scale;
    if (bar === undefined) return Math.max(0, round(current + dir * step, 2));
    const at = (current - bar) / step;
    if (dir > 0) return at < 0 ? bar : round(bar + (Math.floor(at + 1e-9) + 1) * step, 2);
    if (scale.zero && current <= bar) return 0;
    return Math.min(current, Math.max(bar, round(bar + (Math.ceil(at - 1e-9) - 1) * step, 2)));
  }
  const list = scale.loads.map((l) => l.kg);
  const next = dir > 0 ? list.find((k) => k > current + 1e-9) : list.findLast((k) => k < current - 1e-9);
  if (next === undefined && dir < 0 && scale.zero) return 0;
  return next ?? (dir > 0 ? Math.max(current, list.at(-1) ?? current) : Math.min(current, list[0] ?? current));
}

/** Skivene på hver side, eller null når vekten ikke kan bygges. */
export function platesFor(scale: Scale, kg: number): number[] | null {
  if ('step' in scale) return null;
  return scale.loads.find((l) => Math.abs(l.kg - kg) < 0.05)?.perSide ?? null;
}

const GYM_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
/** Skiver på hver side av en vanlig stang, tyngst først. Null når vekten ikke går opp. */
export function barPlates(target: number, bar = 20, plates = GYM_PLATES): number[] | null {
  let left = Math.round((target - bar) * 500);
  if (left < 0) return null;
  const out: number[] = [];
  for (const p of plates) while (left >= p * 1000) { out.push(p); left -= p * 1000; }
  return left === 0 ? out : null;
}

export type Gear = 'stang' | 'en manual' | 'to manualer';
/** Det som skal på stangen, eller på hver manual. Skivene er for den ene siden, tyngst først. */
export interface Setup { ok: true; gear: Gear; bar: number; collars: number; plates: number[]; largest: number }
/** Vekten kan ikke bygges. `under` og `over` er de nærmeste som kan. */
export interface NoSetup { ok: false; gear: Gear; under: number | null; over: number | null }

/** Skivene for en vekt, eller null når øvelsen ikke bruker løse skiver. */
export function setupFor(loc: Place, exercise: { id: string; equipment: Equipment }, kg: number): Setup | NoSetup | null {
  const gear = exercise.equipment;
  if (gear !== 'stang' && gear !== 'en manual' && gear !== 'to manualer') return null;
  const scale = scaleFor(loc, exercise);
  if (isFree(scale) || (gear !== 'stang' && loc.hand)) return null;
  if ('loads' in scale) {
    const kit = gear === 'stang' ? { bar: loc.barbell!.bar, collars: loc.barbell!.collars, all: loc.barbell!.plates } : { bar: loc.dumbbells!.handle, collars: 0, all: loc.dumbbells!.plates };
    const plates = platesFor(scale, kg);
    if (plates) return { ok: true, gear, bar: kit.bar, collars: kit.collars, plates, largest: Math.max(...kit.all.map((x) => x.kg)) };
    return { ok: false, gear, under: scale.loads.findLast((l) => l.kg < kg)?.kg ?? null, over: scale.loads.find((l) => l.kg > kg)?.kg ?? null };
  }
  if (scale.bar === undefined) return null;
  const plates = barPlates(kg, scale.bar), fine = { step: BAR_STEP, bar: scale.bar };
  if (plates) return { ok: true, gear, bar: scale.bar, collars: 0, plates, largest: GYM_PLATES[0]! };
  return { ok: false, gear, under: kg < scale.bar ? null : roundDown(fine, kg), over: stepWeight(fine, kg, 1) };
}

/** Skivene som skal av og på hver side når vekten endres. */
export function plateChange(from: number[], to: number[]): { off: number[]; on: number[] } {
  const without = (a: number[], b: number[]) => { const left = [...b]; return a.filter((x) => { const n = left.indexOf(x); if (n < 0) return true; left.splice(n, 1); return false; }); };
  return { off: without(from, to), on: without(to, from) };
}
