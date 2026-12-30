import type { Targets } from '../types';

export interface Step { id: string; targets: Targets; /** Bare der maskinene ikke finnes. */ bar?: boolean }
const t = (sets: number, min: number, max: number, restSec: number): Targets => ({ sets, min, max, restSec, easySets: Math.min(2, sets), easyMin: min, easyMax: max });

export type LadderId = 'push' | 'pull';
/** Stigene, fra lettest til tyngst. */
export const LADDERS: Record<LadderId, { name: string; steps: Step[] }> = {
  push: { name: 'Push-ups', steps: [
    { id: 'pushup-vegg', targets: t(2, 5, 12, 75) }, { id: 'pushup-hoy-benk', targets: t(2, 5, 12, 75) }, { id: 'pushup-knestaende', targets: t(2, 5, 12, 75) },
    { id: 'pushup-lav-benk', targets: t(2, 5, 12, 75) }, { id: 'pushup', targets: t(2, 5, 12, 90) },
  ] },
  pull: { name: 'Pull-ups', steps: [
    { id: 'nedtrekk', targets: t(3, 6, 10, 120) }, { id: 'assistert-pullup', targets: t(3, 6, 10, 120) },
    { id: 'heng', targets: t(2, 10, 20, 75), bar: true }, { id: 'skulderblad-heng', targets: t(2, 5, 8, 75), bar: true },
    { id: 'senkefase', targets: t(2, 2, 4, 90) }, { id: 'pullup', targets: t(2, 1, 5, 120) },
  ] },
};
/** Økter der pull-up-trinnene kan legges til, og øvelsen de kommer etter. */
export const PULL_AFTER: Record<string, string> = { 'hjemme-b': 'enarms-roing' };
