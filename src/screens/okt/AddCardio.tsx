import { useState } from 'preact/hooks';
import { jointList } from '../../components/cardio';
import { ActivityChips } from '../../components/CardioFields';
import { useLive } from '../../components/hooks';
import { Sheet } from '../../components/Sheet';
import { addCardio, cardioView } from '../../db/cardio';
import type { Session } from '../../types';

/** «Legg til kondisjon» etter siste styrkesett. */
export function AddCardio({ session, onClose }: { session: Session; onClose: () => void }) {
  const v = useLive(cardioView, []);
  const [activity, setActivity] = useState<string | null>(null);
  const [minutes, setMinutes] = useState(10);
  if (!v) return null;
  const act = activity ?? v.advice.activity;
  return (
    <Sheet title="Legg til kondisjon" onClose={onClose}>
      <p class="soft">{v.readiness === 'dårlig' ? '10 minutter helt rolig er nok i dag.' : 'Rolig, i et tempo der du kan snakke i hele setninger.'}</p>
      {v.advice.avoid && <p class="soft small">Sist ble det verre i {jointList(v.advice.avoid.joints)} etter {v.advice.avoid.activity}. Prøv noe annet i dag.</p>}
      <ActivityChips value={act} onChange={setActivity} />
      {v.readiness !== 'dårlig' && <div class="segments" role="group" aria-label="Tid">{[10, 15].map((m) => <button key={m} aria-pressed={m === minutes} onClick={() => setMinutes(m)}>{m} min</button>)}</div>}
      <button class="primary" disabled={!act.trim()} onClick={async () => { await addCardio(session.id, act.trim(), v.readiness === 'dårlig' ? 10 : minutes); onClose(); }}>Til klokken</button>
    </Sheet>
  );
}
