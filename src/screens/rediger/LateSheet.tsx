import { useState } from 'preact/hooks';
import { go, useLive } from '../../components/hooks';
import { Sheet } from '../../components/Sheet';
import { db } from '../../db/db';
import { createCardioDraft } from '../../db/cardio';
import { createDraft } from '../../db/edit';
import { currentLocationId } from '../../db/queries';
import { readWhen, TimeFields, whenOf } from './TimeFields';

const DAY = 86_400_000;

/** Legger inn en økt jeg har gjort, men ikke registrerte. */
export function LateSheet({ onClose }: { onClose: () => void }) {
  const [place, setPlace] = useState<string | null>(null);
  const [workout, setWorkout] = useState<string | null | undefined>(undefined);
  const [cardio, setCardio] = useState(false);
  const [when, setWhen] = useState(() => whenOf(new Date(Date.now() - DAY).setHours(17, 0, 0, 0), null));
  const v = useLive(async () => ({
    current: currentLocationId((await db.settings.get('app'))!), places: (await db.locations.toArray()).sort((a, b) => b.id.localeCompare(a.id)), workouts: await db.workoutTemplates.orderBy('id').toArray(),
  }), []);
  if (!v) return null;
  const loc = v.places.find((l) => l.id === (place ?? v.current)) ?? v.places[0]!;
  const workouts = v.workouts.filter((w) => w.programId === loc.programId).sort((a, b) => a.order - b.order);
  const chosen = workout === undefined ? workouts[loc.nextIndex % workouts.length]!.id : workout;
  const at = readWhen(when, Date.now());
  return (
    <Sheet title="Registrer en tidligere økt" onClose={onClose}>
      <div class="segments wrap" role="group" aria-label="Sted">
        {v.places.map((l) => <button key={l.id} aria-pressed={l === loc} onClick={() => { setPlace(l.id); setWorkout(undefined); }}>{l.name}</button>)}
      </div>
      <div class="segments wrap" role="group" aria-label="Økt">
        {workouts.map((w) => <button key={w.id} aria-pressed={!cardio && w.id === chosen} onClick={() => { setCardio(false); setWorkout(w.id); }}>{w.name}</button>)}
        <button aria-pressed={!cardio && chosen === null} onClick={() => { setCardio(false); setWorkout(null); }}>Egen økt</button>
        <button aria-pressed={cardio} onClick={() => setCardio(true)}>Kondisjon</button>
      </div>
      <TimeFields value={when} onChange={setWhen} />
      {'error' in at && <p class="warn small" role="alert">{at.error}</p>}
      <button class="primary" disabled={'error' in at} onClick={async () => { if (!('error' in at)) go(`rediger/${await (cardio ? createCardioDraft(loc.id, at.start, at.end) : createDraft(loc.id, chosen, at.start, at.end))}`); }}>{cardio ? 'Fyll inn resten' : 'Fyll inn settene'}</button>
    </Sheet>
  );
}
