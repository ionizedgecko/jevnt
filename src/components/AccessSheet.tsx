import { useState } from 'preact/hooks';
import { type AccessForm, NEW_GYM, deleteAccess, emptyAccess, formError, formOf, knownGyms, saveAccess } from '../db/access';
import { db } from '../db/db';
import type { Access } from '../types';
import { useLive } from './hooks';
import { Sheet } from './Sheet';

/** Feltene for én tilgang. Brukes i arket og i oppsettet. */
export function AccessFields({ value, onChange, known, old }: { value: AccessForm; onChange: (f: AccessForm) => void; known: { gym: string; name: string }[]; old?: boolean }) {
  const set = (p: Partial<AccessForm>) => onChange({ ...value, ...p });
  return (
    <>
      <label class="note">Fra og med<input class="field" type="date" value={value.from} onInput={(e) => set({ from: e.currentTarget.value })} /></label>
      {old && !value.from && <p class="small muted">Fra-datoen er ikke registrert. Den kan stå tom.</p>}
      <label class="note">Til og med<input class="field" type="date" value={value.to} min={value.from || undefined} onInput={(e) => set({ to: e.currentTarget.value })} /></label>
      <p class="small muted">La til-datoen stå tom hvis tilgangen ikke har noen slutt.</p>
      {known.length > 0 && (
        <div class="stack">
          <h3 id="senter">Hvilket senter?</h3>
          <div class="segments wrap" role="group" aria-labelledby="senter">
            {known.map((g) => <button key={g.gym} aria-pressed={value.gym === g.gym} onClick={() => set({ gym: g.gym })}>Samme senter{known.length > 1 || g.name ? `: ${g.name}` : ''}</button>)}
            <button aria-pressed={value.gym !== null && !known.some((g) => g.gym === value.gym)} onClick={() => set({ gym: NEW_GYM })}>Et annet senter</button>
          </div>
          <p class="small muted">Ved et annet senter foreslår appen ingen vekt i maskiner og kabler første gang, for de kan være ulike.</p>
        </div>
      )}
      <label class="note">Navn på senteret (valgfritt)<input class="field" type="text" maxLength={40} value={value.name} onInput={(e) => set({ name: e.currentTarget.value })} /></label>
    </>
  );
}

/** Legger til, endrer eller sletter en tilgang. */
export function AccessSheet({ access, onClose }: { access?: Access; onClose: () => void }) {
  const [f, setF] = useState<AccessForm>(access ? formOf(access) : emptyAccess);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const v = useLive(async () => ({ list: (await db.locations.get('senter'))?.access, known: await knownGyms(access?.id) }), [access?.id]);
  if (!v) return null;
  const save = async () => {
    const wrong = formError(v.list, f, v.known, access?.id);
    if (wrong) return setError(wrong);
    try { await saveAccess(f, access?.id); onClose(); } catch (e) { setError(e instanceof Error ? e.message : 'Noe gikk galt. Ingenting er endret.'); }
  };
  if (removing && access) {
    return (
      <Sheet key="slett" title="Slette tilgangen?" onClose={onClose}>
        <p>Øktene, vektene og rekordene beholdes.</p>
        <button class="main-button" onClick={async () => { await deleteAccess(access.id); onClose(); }}>Slett tilgangen</button>
        <button class="plain wide" onClick={() => setRemoving(false)}>Avbryt</button>
      </Sheet>
    );
  }
  return (
    <Sheet key="skjema" title={access ? 'Endre tilgang' : 'Ny tilgang'} onClose={onClose}>
      <AccessFields value={f} onChange={(x) => { setF(x); setError(null); }} known={v.known} old={access?.from === null} />
      {error && <p class="warn" role="alert">{error}</p>}
      <button class="main-button" onClick={save}>{access ? 'Lagre tilgangen' : 'Legg til tilgangen'}</button>
      {access && <button class="plain warn wide" onClick={() => setRemoving(true)}>Slett tilgangen</button>}
    </Sheet>
  );
}
