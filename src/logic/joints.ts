import { EXERCISES } from '../data/exercises';
import { GUIDES } from '../data/guides';
import { PATH_ONLY } from '../data/paths';
import { BODY_TIPS, JOINT_LOAD, JOINT_TIPS } from '../data/joints';
import type { Exercise, Joint } from '../types';

const KNOWN = new Map(EXERCISES.map((e) => [e.id, e]));
const ex = (id: string) => KNOWN.get(id)!;

export type Part = 'Knebøy eller beinpress' | 'Hofteøvelse' | 'Press' | 'Trekk';
const PART: Partial<Record<Exercise['primary'], Part>> = { 'forside lår': 'Knebøy eller beinpress', 'bakside lår': 'Hofteøvelse', sete: 'Hofteøvelse', bryst: 'Press', rygg: 'Trekk' };
export const partOf = (id: string): Part | null => PART[ex(id).primary] ?? null;

/** Bare en del av bevegelsen, eller trinn som er for lette eller for tunge. Foreslås bare når alt annet er valgt bort. */
export const LAST = new Set(['larcurl', 'beinspark', 'hofte-ut-maskin', 'beinloft-side', 'puteklem', 'heng', 'skulderblad-heng', 'senkefase', 'pullup', 'pushup', 'pushup-lav-benk', 'steg-opp', 'skulderbladtrekk', 'dra-fra-hverandre']);
/** Foreslås aldri i stedet for en annen. */
export const NEVER = new Set(['utrotasjon-kabel', 'utrotasjon-side', 'omvendt-flyes', 'ett-bein', 'handklem', ...PATH_ONLY]);
/** Omtrent hvor krevende øvelsen er, fra 1 til 5. Brukes når to øvelser belaster leddene like mye. */
const LEVEL: Record<string, number> = { 'pushup-vegg': 1, puteklem: 1, 'pushup-hoy-benk': 2, 'pushup-lav-benk': 4, pushup: 5, 'kneboy-stol': 2, 'glute-bridge-gulv': 1, 'glute-bridge-ett-bein': 2, 'hoftehinge-ett-bein': 2, 'kabel-pull-through': 2, 'beinloft-side': 1, 'hofte-ut-maskin': 2, larcurl: 2, beinspark: 2, skulderbladtrekk: 1, 'handkle-roing': 2, 'strikk-roing': 2, 'dead-bug': 2, pallof: 2, 'sideplanke-kne': 2, 'tahev-sittende': 1, tahev: 2, sidehev: 2, 'rdl-strikk': 2, 'brystpress-strikk': 2, 'skulderpress-strikk': 2, 'dra-fra-hverandre': 2, heng: 3, pullup: 5, senkefase: 4 };
export const level = (id: string) => LEVEL[id] ?? 3;

/** Samlet belastning på leddene: 1 for litt og 2 for mye. */
export const loadOn = (id: string, joints: Joint[]): number => joints.reduce((n, j) => n + ({ litt: 1, mye: 2, ingen: 0 }[JOINT_LOAD[id]?.[j] ?? 'ingen']), 0);
export const jointsHit = (id: string, joints: Joint[]): Joint[] => joints.filter((j) => JOINT_LOAD[id]?.[j]);

const NAMES: Record<Joint, RegExp> = { kne: /kn[æe]/i, hofte: /hofte/i, ankel: /ankl/i, fot: /føtter/i, rygg: /rygg/i, nakke: /nakke/i, skulder: /skuldre/i, albue: /albue/i, håndledd: /håndledd|hender/i, fingre: /fingre|hender/i };
/** Hva som kan tilpasses for leddene. Bruker rådet i forklaringen til øvelsen når det finnes. */
export function careTips(id: string, joints: Joint[]): { joint: Joint; grade: 'litt' | 'mye'; tip: string }[] {
  const said = [...(GUIDES[id]?.joints ?? '').matchAll(/([A-ZÆØÅ][a-zæøå ]*): (.*?)(?= [A-ZÆØÅ][a-zæøå ]*: |$)/g)];
  return jointsHit(id, joints).map((joint) => ({ joint, grade: JOINT_LOAD[id]![joint]!, tip: said.find((m) => NAMES[joint].test(m[1]!))?.[2] ?? (ex(id).equipment === 'kropp' ? BODY_TIPS[joint] : undefined) ?? JOINT_TIPS[joint] }));
}

/** De av `ids` som ikke belaster noen av leddene. Bare de foreslås når et ledd er hovent. */
export const restful = (ids: string[], joints: Joint[]): string[] => ids.filter((id) => !loadOn(id, joints));
/** Leddene øvelsen belaster mye. Bare de kan gi et bytte. */
export const muchOn = (id: string, joints: Joint[]): Joint[] => joints.filter((j) => JOINT_LOAD[id]?.[j] === 'mye');

/** Hofteøvelser med bøy i hoften. De andre hofteøvelsene løfter hoften opp. */
const HINGE = new Set(['rdl-manualer', 'rdl-stang', 'rdl-kettlebell', 'rdl-strikk', 'kabel-pull-through', 'hoftehinge-ett-bein']);
export const sameKind = (a: string, b: string): boolean => HINGE.has(a) === HINGE.has(b);
export const samePart = (a: string, b: string): boolean => (partOf(a) || partOf(b) ? partOf(a) === partOf(b) : ex(a).primary === ex(b).primary);
/** Omtrent like god styrketrening. Vekt byttes aldri av seg selv til en øvelse uten vekt. */
export const asGood = (from: string, to: string): boolean => !LAST.has(to) && !NEVER.has(to) && (['kropp', 'strikk'].includes(ex(from).equipment) ? Math.abs(level(from) - level(to)) <= 1 : ex(to).equipment !== 'kropp');
/** Kan appen foreslå `to` i stedet for `from` av hensyn til leddene? Bare når leddet belastes mye nå, og ingen av leddene får det verre. */
export function better(from: string, to: string, joints: Joint[]): boolean {
  const g = (id: string, j: Joint) => loadOn(id, [j]);
  return samePart(from, to) && asGood(from, to) && joints.every((j) => g(to, j) <= g(from, j)) && muchOn(from, joints).some((j) => g(to, j) < 2);
}

/**
 * Alternativer i økten når noe gjør vondt: minst belastning øverst, og bare de som belaster leddene mindre.
 * Uten valgt ledd beholdes rekkefølgen i øvelseslisten.
 */
export function gentler(from: Pick<Exercise, 'id' | 'alternatives'>, joints: Joint[]): string[] {
  const now = loadOn(from.id, joints), more = joints.length ? EXERCISES.map((e) => e.id).filter((id) => id !== from.id && !from.alternatives.includes(id) && !LAST.has(id) && !NEVER.has(id) && samePart(from.id, id)) : [];
  const all = [...from.alternatives, ...more], near = (id: string) => (from.alternatives.includes(id) ? 0 : 1 + Math.abs(level(id) - level(from.id)));
  return all.filter((id) => (now ? loadOn(id, joints) < now : loadOn(id, joints) === 0)).sort((a, b) => loadOn(a, joints) - loadOn(b, joints) || near(a) - near(b));
}
