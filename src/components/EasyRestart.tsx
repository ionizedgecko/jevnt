import { useState } from 'preact/hooks';
import { declineRestart, endEasy, restartEasy, undoEnd, undoRestart } from '../db/periods';
import { easyPreview } from '../db/queries';
import type { restartState } from '../logic/plan';
import { Icon } from './Icon';
import { useLive } from './hooks';
import { Sheet } from './Sheet';

type State = ReturnType<typeof restartState>;
const sessionsText = (n: number) => `${n} ${n === 1 ? 'økt' : 'økter'}`;

/** Valget slik det står, med «Angre» til den første økten er startet. */
function Chosen({ easy }: { easy: State }) {
  return (
    <div class="notice row between">
      <span>Rolig start på nytt<span class="sub">{sessionsText(easy.left)} igjen med 2 sett</span></span>
      {easy.undo && <button class="plain" onClick={() => void undoRestart()}>Angre</button>}
    </div>
  );
}

/** På «I dag»: forslaget etter en lang pause, og valget til det kan angres. Ingenting skjer før jeg velger. */
export function RestartNotice({ easy }: { easy: State }) {
  if (easy.undo) return <Chosen easy={easy} />;
  if (easy.ended) return <div class="notice row between"><span>Vanlig trening fra neste økt</span><button class="plain" onClick={() => void undoEnd()}>Angre</button></div>;
  if (easy.suggest === null) return null;
  return (
    <section class="panel" aria-label="Rolig start på nytt">
      <div><h2>Rolig start på nytt?</h2><p class="soft small">Det er {easy.suggest} dager siden siste styrkeøkt. Fire økter med 2 sett gir en rolig vei tilbake. Perioden og historikken beholdes.</p></div>
      <div class="row"><button class="grow" onClick={() => void restartEasy()}>Start rolig</button><button class="grow" onClick={() => void declineRestart(easy.last)}>Nei takk</button></div>
    </section>
  );
}

/** Teksten om rolig start på «I dag». Et trykk viser hva som endres ved å gå over til vanlig trening. */
export function EasyEnd({ label, active }: { label: string; active: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <button class="text-link small" aria-haspopup="dialog" onClick={() => setOpen(true)}>{label}</button>
    {open && <EndSheet active={active} onClose={() => setOpen(false)} />}
  </>;
}
function EndSheet({ active, onClose }: { active: boolean; onClose: () => void }) {
  const v = useLive(easyPreview, []);
  if (!v) return null;
  const sets = (n: number) => `${n} sett`;
  return (
    <Sheet title="Rolig start" onClose={onClose}>
      <p>Går du over til vanlig trening, blir {v.name.replace(/^Ø/, 'ø')} slik:</p>
      <ul class="list">{v.rows.map((r) => <li key={r.id} class="item"><span>{r.name}</span><span class="soft right">{r.from === null ? `${sets(r.to)}, ny` : r.from === r.to ? `${sets(r.to)}, som nå` : `${r.from} → ${sets(r.to)}`}</span></li>)}</ul>
      <p class="soft small">Økten tar ca. {v.minutes[1]} min, mot {v.minutes[0]} nå. Første gang beholdes vekten i en øvelse, med mindre den var tung sist. Etter det kan den øke som vanlig.</p>
      <p class="soft small">{active ? 'Økten som pågår, endres ikke. ' : ''}Vekter, historikk og plassen i perioden beholdes. Du kan angre til du starter neste økt.</p>
      <button class="primary wide" onClick={async () => { await endEasy(); onClose(); }}>Gå over til vanlig trening</button>
      <button class="plain wide" onClick={onClose}>Fortsett rolig</button>
    </Sheet>
  );
}

/** I Program: kan velges når som helst. */
export function RestartChoice({ easy, active }: { easy: State; active: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {easy.again && <Chosen easy={easy} />}
      {easy.can && <button class="item notice" onClick={() => setOpen(true)}><span>Rolig start på nytt<span class="sub">Fire lette økter, for eksempel etter en lang pause</span></span><Icon name="hoyre" small /></button>}
      {open && (
        <Sheet title="Rolig start på nytt" onClose={() => setOpen(false)}>
          <p>De neste fire vanlige øktene får 2 sett per øvelse, med omtrent 4 reps igjen. Vektene øker ikke så lenge, og etter en lang pause foreslås lavere vekt.</p>
          <p class="soft small">Perioden og historikken beholdes. Du kan angre til du starter den første økten.{active ? ' Økten som pågår, endres ikke.' : ''}</p>
          <button class="primary wide" onClick={async () => { await restartEasy(); setOpen(false); }}>Start rolig</button>
        </Sheet>
      )}
    </>
  );
}
