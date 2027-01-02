import { pathOf } from '../data/paths';
import { notYet, type PathNow, setPathStep, tryNext } from '../db/paths';
import { goesStraight } from '../logic/paths';
import { cap } from './cardio';
import { lower } from './text';

/** Spørsmålet når jeg er klar for neste trinn, eller når trinnet ble for tungt. Ingenting endres før jeg velger. */
export function PathAsk({ now: n }: { now: PathNow }) {
  const id = n.state.id, p = pathOf(id);
  if (n.ask === 'opp' && n.next) {
    const { next } = n, whole = goesStraight(p, next);
    return (
      <section class="panel" aria-label="Neste trinn">
        <div><h2>Klar for neste trinn?</h2><p class="soft small">{cap(n.step.name)}: målet er nådd{n.step.once ? '' : ' i to økter på rad'}. Neste er {next.name}.{whole ? '' : ' Du prøver det i ett sett først.'}{next.bar ? ' Stangen må sitte fast og tåle kroppsvekten din.' : ''}</p></div>
        <div class="row"><button class="grow" onClick={() => tryNext(id, next.key)}>Prøv</button><button class="grow" onClick={() => notYet(id)}>Ikke ennå</button></div>
      </section>
    );
  }
  if (n.ask !== 'ned') return null;
  const { below } = n;
  if (!below) return null;
  return (
    <section class="panel" aria-label="Lettere trinn">
      <div><h2>Vil du gå ned ett trinn?</h2><p class="soft small">{cap(n.step.name)} {n.run.down === 'vondt' ? 'gjorde vondt' : 'kjentes tungt'} sist. Trinnet under er {lower(below.name)}. Det du har klart, blir stående.</p></div>
      <div class="row"><button class="grow" onClick={() => setPathStep(id, below.key)}>Gå ned</button><button class="grow" onClick={() => notYet(id)}>Bli her</button></div>
    </section>
  );
}
