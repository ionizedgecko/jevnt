import { useState } from 'preact/hooks';
import { AccessSheet } from '../../components/AccessSheet';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { db } from '../../db/db';
import { accessOrder, accessStatus, accessText, gyms } from '../../logic/access';
import type { Access } from '../../types';

const STATUS = { nå: 'Nå', kommer: 'Kommer', utløpt: 'Utløpt' } as const;

/** Når jeg har tilgang til treningssenter. Datoene og navnene ligger bare på telefonen og i sikkerhetskopien. */
export function Tilgang({ start }: { start: boolean }) {
  const loc = useLive(() => db.locations.get('senter'), []);
  const [open, setOpen] = useState<Access | 'ny' | null>(start ? 'ny' : null);
  if (!loc) return <main />;
  const now = Date.now(), list = accessOrder(loc.access, now), names = new Map(gyms(loc.access).map((g) => [g.gym, g.name]));
  return (
    <>
      <main>
        <button class="plain back" onClick={() => history.back()}><Icon name="venstre" />Tilbake</button>
        <div><h1>Tilgang til treningssenter</h1><p class="soft body">Appen sier fra 14 dager før tilgangen slutter, og når en ny starter. Den bytter aldri sted selv.</p></div>
        {list.length ? (
          <ul class="list end">
            {list.map((a) => {
              const status = accessStatus(a, now), name = a.name || names.get(a.gym);
              return <li key={a.id}><button class="item" onClick={() => setOpen(a)}><span>{accessText(a)}{name && <small>{name}</small>}</span><span class={`tag${status === 'nå' ? '' : ' off'}`}>{STATUS[status]}</span><Icon name="hoyre" small /></button></li>;
            })}
          </ul>
        ) : <p class="soft">Ingen tilgang er lagt inn.</p>}
        <button class="item notice" onClick={() => go('klargjor/hjemme')}><span>Gjør klart hjemme<span class="sub">Se programmet og utstyret før du bytter</span></span><Icon name="hoyre" small /></button>
        <p class="small muted">Du kan alltid velge Treningssenter som sted, også uten tilgang her, for eksempel med dagskort. Datoer og navn ligger bare på telefonen og i sikkerhetskopien din.</p>
      </main>
      <div class="foot"><button class="primary" onClick={() => setOpen('ny')}>Legg til ny tilgang</button></div>
      {open && <AccessSheet key={open === 'ny' ? 'ny' : open.id} access={open === 'ny' ? undefined : open} onClose={() => setOpen(null)} />}
    </>
  );
}
