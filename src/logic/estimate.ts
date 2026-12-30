import type { Phase, Routine, Targets } from '../types';
import { goalFor } from './plan';

export interface EstimateItem { targets: Targets; perSide?: boolean; lightSets: number; /** Tiden ett sett tar, når den er kortere enn vanlig. */ setSec?: number }

/** Anslått tid i minutter: 45 sekunder per sett, pausene, lette sett og ett minutt til å bytte øvelse. */
export function estimateMinutes(items: EstimateItem[], routines: Pick<Routine, 'part' | 'minutes'>[], phase: Phase): { strength: number; total: number } {
  const seconds = items.reduce((sum, i) => {
    const { sets } = goalFor(i.targets, phase);
    return sum + sets * ((i.setSec ?? (i.perSide ? 80 : 45)) + i.targets.restSec) + i.lightSets * 45 + 60;
  }, 0);
  const strength = Math.round(seconds / 60);
  return { strength, total: strength + routines.reduce((s, r) => s + r.minutes, 0) };
}
