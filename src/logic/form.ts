import type { Equipment, Exercise, Form, Joint, Readiness } from '../types';

const ORDER: Readiness[] = ['dårlig', 'middels', 'god'];

/** Den dårligste av energi og ledd gjelder for økten. Null når dagsformen er hoppet over. */
export function readinessOf(form: Form | null | undefined): Readiness | null {
  return form ? ORDER.find((r) => form.energy === r || form.body === r)! : null;
}

/** Høyst 2 sett på en dårlig dag. */
export const setsToday = (sets: number, r: Readiness | null): number => (r === 'dårlig' ? Math.min(2, sets) : sets);

/** Leddene som er vonde i dag og som øvelsen belaster. Er de hovne eller tydelig verre, skal de ikke belastes. */
export function soreJoints(form: Form | null | undefined, loads: Joint[]): { joints: Joint[]; rest: boolean } | null {
  const joints = form && form.body !== 'god' ? form.joints.filter((j) => loads.includes(j)) : [];
  return joints.length ? { joints, rest: !!form!.swollen } : null;
}

/** Alternativer som finnes på stedet, ikke alt er i økten og ikke belaster et vondt ledd. */
export function alternativesFor(current: Pick<Exercise, 'id' | 'alternatives'>, all: Pick<Exercise, 'id' | 'name' | 'equipment'>[], o: { available: Equipment[]; inSession: string[]; hurting: string[]; joints: Joint[]; loads: Record<string, Joint[]> }): { id: string; name: string }[] {
  return current.alternatives.flatMap((id) => {
    const e = all.find((x) => x.id === id);
    const ok = e && o.available.includes(e.equipment) && !o.inSession.includes(id) && !o.hurting.includes(id) && !(o.loads[id] ?? []).some((j) => o.joints.includes(j));
    return ok ? [{ id, name: e.name }] : [];
  });
}
