import type { Equipment, Exercise, Form, Joint, Readiness } from '../types';

const ORDER: Readiness[] = ['dårlig', 'middels', 'god'];

/** Den dårligste av energi og ledd gjelder for økten. Null når dagsformen er hoppet over. */
export function readinessOf(form: Form | null | undefined): Readiness | null {
  return form ? ORDER.find((r) => form.energy === r || form.body === r)! : null;
}

/** Høyst 2 sett på en dårlig dag. */
export const setsToday = (sets: number, r: Readiness | null): number => (r === 'dårlig' ? Math.min(2, sets) : sets);

/**
 * Leddene som er vonde i dag og som øvelsen belaster. `much` er de som belastes mye. Bare de kan gi et bytte.
 * Er leddet hovent eller tydelig verre, frarådes øvelsen i dag, enten leddet belastes litt eller mye.
 */
export function soreJoints(form: Form | null | undefined, load: Partial<Record<Joint, 'litt' | 'mye'>>): { joints: Joint[]; much: Joint[]; rest: boolean } | null {
  const joints = form && form.body !== 'god' ? form.joints.filter((j) => load[j]) : [], much = joints.filter((j) => load[j] === 'mye');
  return joints.length ? { joints, much, rest: !!form!.swollen } : null;
}

/** De av `ids` som finnes på stedet, ikke alt er i økten og ikke gjør vondt. Rekkefølgen beholdes. */
export function alternativesFor(ids: string[], all: Pick<Exercise, 'id' | 'name' | 'equipment'>[], o: { available: Equipment[]; inSession: string[]; hurting: string[] }): { id: string; name: string }[] {
  return ids.flatMap((id) => {
    const e = all.find((x) => x.id === id);
    const ok = e && o.available.includes(e.equipment) && !o.inSession.includes(id) && !o.hurting.includes(id);
    return ok ? [{ id, name: e.name }] : [];
  });
}
