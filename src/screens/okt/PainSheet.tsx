import { useState } from 'preact/hooks';
import { Sheet } from '../../components/Sheet';
import { JOINTS } from '../../components/text';
import { clearPain, setPain, skipRest } from '../../db/sessions';
import type { Joint, SessionExercise } from '../../types';

/** `marked` er markeringen fra en tidligere økt, når den ikke er fjernet. `left` er om det er sett igjen, og `begun` om noe er gjort. */
export function PainSheet({ ex, marked, left, begun, onClose, onSwap }: { ex: SessionExercise; left: boolean; begun: boolean; marked: { joint: Joint | null } | null; onClose: () => void; onSwap: () => void }) {
  const [joint, setJoint] = useState<Joint | null>(ex.pain?.joint ?? marked?.joint ?? null);
  const old = !!marked || !!ex.clearedAt;
  return (
    <Sheet title="Gjør vondt" onClose={onClose}>
      <p>{marked && !ex.pain ? 'Øvelsen er markert fra før. Gjør den vondt i dag også?' : 'Hvilket ledd? Du kan la være å velge.'}</p>
      <div class="chips" role="group" aria-label="Ledd">
        {JOINTS.map((j) => <button key={j} aria-pressed={joint === j} onClick={() => setJoint(joint === j ? null : j)}>{j}</button>)}
      </div>
      <p class="small muted">Stopp øvelsen hvis smerten øker. Ta kontakt med lege eller fysioterapeut ved sterke eller vedvarende smerter.</p>
      {left ? (
        <>
          <button class="primary wide" onClick={async () => { await setPain(ex, joint); onSwap(); }}>Bytt øvelse</button>
          <button class="wide" onClick={async () => { await setPain(ex, joint); onClose(); }}>Fortsett lettere</button>
          <button class="wide" onClick={async () => { await skipRest(ex, joint); onClose(); }}>{begun ? 'Hopp over resten' : 'Hopp over øvelsen'}</button>
        </>
      ) : <button class="primary wide" onClick={async () => { await setPain(ex, joint); onClose(); }}>Marker</button>}
      {(ex.pain || marked) && <button class="wide plain" onClick={async () => { await clearPain(ex, old); onClose(); }}>Gjør ikke vondt lenger</button>}
      {marked && <p class="small muted">Da blir det én økt til på den lavere vekten før noe kan øke.</p>}
    </Sheet>
  );
}
