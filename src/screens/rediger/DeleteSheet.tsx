import { useState } from 'preact/hooks';
import { go, useLive } from '../../components/hooks';
import { Sheet } from '../../components/Sheet';
import { dayText } from '../../components/text';
import { db } from '../../db/db';
import { chainFor, deleteSession } from '../../db/edit';
import type { Session } from '../../types';
import { ChainChoice } from './ChainChoice';

/** Spør før en avsluttet økt eller et utkast slettes. */
export function DeleteSheet({ session: s, onClose }: { session: Session; onClose: () => void }) {
  const [move, setMove] = useState(false);
  const v = useLive(async () => ({ sets: await db.sets.where('sessionId').equals(s.id).count(), chain: await chainFor(s.id, null) }), [s.id]);
  if (!v) return null;
  return (
    <Sheet title={`Slette ${s.name}?`} onClose={onClose}>
      <p class="soft">{s.name}, {dayText(s.startedAt)}: {s.kind === 'kondisjon' ? `${s.cardio?.minutes ?? 0} minutter slettes.` : v.sets === 0 ? 'ingen sett er lagret.' : `${v.sets} sett${s.cardio ? ` og ${s.cardio.minutes ?? 0} minutter kondisjon` : ''} slettes.`} {s.status === 'fullført' && (s.kind === 'kondisjon' ? 'Grafen og forslagene regnes ut på nytt. ' : 'Rekorder, grafer, ukemål og periode regnes ut på nytt. ')}Du kan angre i 10 sekunder etterpå.</p>
      {v.chain && <ChainChoice chain={v.chain} move={move} onChange={setMove} />}
      <button class="main-button warn" onClick={async () => { await deleteSession(s.id, move ? v.chain : null); go('fremgang', true); }}>Slett økten</button>
      <button class="plain wide" onClick={onClose}>Behold økten</button>
    </Sheet>
  );
}
