import type { Equipment, Location, Plate } from '../types';

/** Vektsteg når det ikke er valgt et eget for øvelsen. */
export const DEFAULT_STEP: Record<Equipment, number> = {
  maskin: 5, kabel: 5, 'en manual': 2, 'to manualer': 2, stang: 2.5, assistert: 5, kropp: 1, bære: 2,
};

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
    combos = combos.flatMap((c) => Array.from({ length: max + 1 }, (_, n) => [...c, ...Array<number>(n).fill(p.kg)]));
  }
  const best = new Map<number, Load>();
  for (const perSide of combos) {
    const kg = round(empty + 2 * perSide.reduce((a, b) => a + b, 0), 1);
    const old = best.get(kg);
    if (!old || perSide.length < old.perSide.length) best.set(kg, { kg, perSide });
  }
  return [...best.values()].sort((a, b) => a.kg - b.kg);
}

type Gear = Pick<Location, 'barbell' | 'dumbbells'>;

/** Mulige vekter fra skivene på stedet, eller null når vekten går i faste steg. */
export function loadsFor(gear: Gear, equipment: Equipment): Load[] | null {
  if (equipment === 'stang' && gear.barbell) {
    return buildLoads(gear.barbell.bar + gear.barbell.collars, gear.barbell.plates, 1);
  }
  const d = gear.dumbbells;
  if (!d) return null;
  if (equipment === 'to manualer') return buildLoads(d.handle, d.plates, 2);
  if (equipment === 'en manual') {
    const all = buildLoads(d.handle, d.plates, 1);
    return d.singleConfirmed ? all : all.filter((l) => l.kg <= d.singleUnconfirmedMax);
  }
  return null;
}

export type Scale = { loads: Load[] } | { step: number };

export function scaleFor(loc: Pick<Location, 'barbell' | 'dumbbells' | 'steps'>, exercise: { id: string; equipment: Equipment }): Scale {
  const loads = loadsFor(loc, exercise.equipment);
  return loads ? { loads } : { step: loc.steps[exercise.id] ?? DEFAULT_STEP[exercise.equipment] };
}

/** Nærmeste mulige vekt som ikke er tyngre enn målet. Er alt tyngre, gis den letteste. */
export function roundDown(scale: Scale, target: number): number {
  if ('step' in scale) return Math.max(0, round(Math.floor(target / scale.step + 1e-9) * scale.step, 2));
  const ok = scale.loads.filter((l) => l.kg <= target + 1e-9);
  return (ok.at(-1) ?? scale.loads[0])?.kg ?? 0;
}

/** Ett steg opp eller ned. Stopper på letteste og tyngste mulige vekt. */
export function stepWeight(scale: Scale, current: number, dir: 1 | -1): number {
  if ('step' in scale) return Math.max(0, round(current + dir * scale.step, 2));
  const list = scale.loads.map((l) => l.kg);
  const next = dir > 0 ? list.find((k) => k > current + 1e-9) : list.findLast((k) => k < current - 1e-9);
  return next ?? (dir > 0 ? Math.max(current, list.at(-1) ?? current) : Math.min(current, list[0] ?? current));
}

/** Skivene på hver side, eller null når vekten ikke kan bygges. */
export function platesFor(scale: Scale, kg: number): number[] | null {
  if ('step' in scale) return null;
  return scale.loads.find((l) => Math.abs(l.kg - kg) < 0.05)?.perSide ?? null;
}
