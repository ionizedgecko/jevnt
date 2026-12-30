import { useState } from 'preact/hooks';
import { declineRestart, restartEasy, undoRestart } from '../db/periods';
import type { restartState } from '../logic/plan';
import { Icon } from './Icon';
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
  if (easy.suggest === null) return null;
  return (
    <section class="panel" aria-label="Rolig start på nytt">
      <div><h2>Rolig start på nytt?</h2><p class="soft small">Det er {easy.suggest} dager siden siste styrkeøkt. Fire økter med 2 sett gir en rolig vei tilbake. Perioden og historikken beholdes.</p></div>
      <div class="row"><button class="grow" onClick={() => void restartEasy()}>Start rolig</button><button class="grow" onClick={() => void declineRestart(easy.last)}>Nei takk</button></div>
    </section>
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
