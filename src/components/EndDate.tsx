import { useEffect, useState } from 'preact/hooks';
import { patchAccess } from '../db/access';
import { answerEnd, answerStart, markEndAsked, setEndDate, type todayView } from '../db/queries';
import { dateText } from '../logic/move';
import { dateKey } from '../logic/week';
import type { Access, Location } from '../types';
import { AccessSheet } from './AccessSheet';
import { go } from './hooks';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { atPlace, toPlace } from './text';

const cap = (t: string) => t[0]!.toUpperCase() + t.slice(1);

/** Endrer eller fjerner sluttdatoen for et sted. */
export function EndDateSheet({ loc, onClose }: { loc: Location; onClose: () => void }) {
  const today = dateKey(Date.now());
  const [date, setDate] = useState(loc.endDate ?? '');
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today;
  return (
    <Sheet title={`Siste dag ${atPlace(loc)}`} onClose={onClose}>
      <label class="note">Dato<input class="field" type="date" min={today} value={date} onInput={(e) => setDate(e.currentTarget.value)} /></label>
      {date && !ok && <p class="small warn">Velg en dato fra i dag og fremover.</p>}
      <p class="small muted">Appen sier fra 14 dager før. Den bytter aldri sted selv.</p>
      <button class="main-button" disabled={!ok} onClick={async () => { await setEndDate(loc.id, date); onClose(); }}>Lagre datoen</button>
      {loc.endDate && <button class="plain wide" onClick={async () => { await setEndDate(loc.id, null); onClose(); }}>Fjern sluttdatoen</button>}
    </Sheet>
  );
}

type End = NonNullable<Awaited<ReturnType<typeof todayView>>['end']>;
/** Varselet før sluttdatoen, og spørsmålet når den er kommet. */
export function EndNotice({ end, active }: { end: End; active: boolean }) {
  const { from, to, days, date, access } = end;
  const [edit, setEdit] = useState(false);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(end.full);
  useEffect(() => { if (end.kind !== 'spør') return; if (!access) void markEndAsked(from.id); else if (!access.endAsked) void patchAccess(access.id, { endAsked: dateKey(Date.now()) }); }, [end.kind, from.id]);
  const day = dateText(date, Date.now());
  if (end.kind === 'varsel') {
    if (active || !to) return null;
    return <button class="item notice" onClick={() => go(`klargjor/${to.id}`)}><span>Siste dag {atPlace(from)} er {day}<span class="sub">Om {days} {days === 1 ? 'dag' : 'dager'}. Gjør klart {atPlace(to)}</span></span><Icon name="hoyre" small /></button>;
  }
  const title = days === 0 ? `I dag er siste dag ${atPlace(from)}` : `Siste dag ${atPlace(from)} var ${day}`;
  return (
    <>
      {open ? (
        <section class="panel" aria-label="Sluttdato">
          <h2>{title}</h2>
          <div class="pair">
            {to && <button onClick={() => answerEnd(from, to.id, access?.id)}>Bytt til {toPlace(to)}</button>}
            <button onClick={() => answerEnd(from, null, access?.id)}>Behold {toPlace(from)}</button>
            <button onClick={() => setEdit(true)}>Endre dato</button>
            {access && <button onClick={() => setAdding(true)}>Legg til ny tilgang</button>}
            {to && !active && <button onClick={() => go(`klargjor/${to.id}`)}>Se programmet</button>}
          </div>
          <p class="soft small">{active ? `Økten som pågår, fullføres ${atPlace(from)} uansett hva du velger.` : 'Vekter, historikk og periode beholdes uansett hva du velger.'}</p>
        </section>
      ) : <button class="item notice" onClick={() => setOpen(true)}><span>{cap(title)}<span class="sub">Velg hvor du trener videre</span></span><Icon name="hoyre" small /></button>}
      {edit && (access ? <AccessSheet access={access} onClose={() => setEdit(false)} /> : <EndDateSheet loc={from} onClose={() => setEdit(false)} />)}
      {adding && <AccessSheet onClose={() => setAdding(false)} />}
    </>
  );
}

/** En ny tilgang har startet mens jeg trener et annet sted. */
export function StartNotice({ access }: { access: Access }) {
  return (
    <section class="panel" aria-label="Ny tilgang">
      <div><h2>Du har tilgang til treningssenter igjen</h2><p class="soft">Vil du bytte sted?</p></div>
      <div class="row"><button class="grow" onClick={() => answerStart(access.id, true)}>Bytt</button><button class="grow" onClick={() => answerStart(access.id, false)}>Ikke nå</button></div>
    </section>
  );
}
