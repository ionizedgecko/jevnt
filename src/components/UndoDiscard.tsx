import { useEffect, useState } from 'preact/hooks';
import { db } from '../db/db';
import { purgeDiscarded, undoDiscard } from '../db/sessions';
import { undoLeft } from '../logic/plan';
import { useLive } from './hooks';

/** «Angre» i ti sekunder etter at en økt er forkastet. Ligger over menyen på alle skjermer. */
export function UndoDiscard({ hidden }: { hidden: boolean }) {
  const d = useLive(() => db.discarded.toCollection().first(), []);
  const active = useLive(() => db.sessions.where('status').equals('aktiv').count(), []);
  const [, redraw] = useState(0);
  const left = d ? undoLeft(d.at, Date.now()) : 0;
  useEffect(() => {
    if (!d) return;
    const id = setTimeout(() => { redraw((n) => n + 1); void purgeDiscarded(); }, undoLeft(d.at, Date.now()) + 50);
    return () => clearTimeout(id);
  }, [d?.id, d?.at]);
  if (!d || !left || (active && !d.deleted) || hidden) return null;
  return (
    <div class="notice row between undo over-tabs" role="status">
      <span>{d.name} er {d.deleted ? 'slettet' : 'forkastet'}</span><button onClick={() => undoDiscard(d.id)}>Angre</button>
    </div>
  );
}
