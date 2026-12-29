import { useState } from 'preact/hooks';
import { Sheet } from '../../components/Sheet';
import { setPain } from '../../db/sessions';
import type { Joint, SessionExercise } from '../../types';

const JOINTS: Joint[] = ['kne', 'fot', 'ankel', 'hofte', 'rygg', 'skulder', 'albue', 'håndledd', 'fingre', 'nakke'];

export function PainSheet({ ex, onClose, onSwap }: { ex: SessionExercise; onClose: () => void; onSwap: () => void }) {
  const [joint, setJoint] = useState<Joint | null>(ex.pain?.joint ?? null);
  return (
    <Sheet title="Gjør vondt" onClose={onClose}>
      <p>Hvilket ledd? Du kan la være å velge.</p>
      <div class="chips" role="group" aria-label="Ledd">
        {JOINTS.map((j) => <button key={j} aria-pressed={joint === j} onClick={() => setJoint(joint === j ? null : j)}>{j}</button>)}
      </div>
      <p class="small muted">Stopp øvelsen hvis smerten øker. Ta kontakt med lege eller fysioterapeut ved sterke eller vedvarende smerter.</p>
      <button class="primary wide" onClick={async () => { await setPain(ex, { joint }); onSwap(); }}>Marker og bytt øvelse</button>
      <button class="wide" onClick={async () => { await setPain(ex, { joint }); onClose(); }}>Bare marker</button>
      {ex.pain && <button class="wide plain" onClick={async () => { await setPain(ex, null); onClose(); }}>Fjern markeringen</button>}
    </Sheet>
  );
}
