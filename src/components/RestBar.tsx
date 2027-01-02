import { db } from '../db/db';
import { activeSession, patchSession, sessionExercises } from '../db/sessions';
import { clock } from '../logic/format';
import { useRest } from '../screens/okt/useRest';
import { go, useLive } from './hooks';
import { Icon } from './Icon';

/** «Hvile 1:12» i en smal linje. Den har sin egen plass på skjermen, så den aldri dekker en knapp. */
export function RestBar({ left, onOpen, onStop }: { left: number; onOpen: () => void; onStop: () => void }) {
  return (
    <div class="rest-bar">
      <button class="mini" aria-label={`Hvile, ${left} sekunder igjen. Tilbake til øvelsen`} onClick={onOpen}><span class="soft">Hvile</span><b>{clock(left)}</b></button>
      <button class="icon" aria-label="Stopp hvilen" onClick={onStop}><Icon name="lukk" small /></button>
    </div>
  );
}

/** Hvilen på sidene utenfor økten. Signalet når den er ferdig, kommer også der. */
export function RestElsewhere() {
  const v = useLive(async () => {
    const session = await activeSession();
    if (!session?.restEndsAt) return null;
    const [exs, sets, settings] = await Promise.all([sessionExercises(session.id), db.sets.where('sessionId').equals(session.id).sortBy('completedAt'), db.settings.get('app')]);
    return { session, settings, index: exs.findIndex((e) => e.id === sets.at(-1)?.sessionExerciseId) };
  }, []);
  const left = useRest(v?.session.restEndsAt ?? null, v?.settings);
  if (!v || !left) return null;
  return (
    <div class="rest-over">
      <RestBar left={left} onStop={() => patchSession(v.session.id, { restEndsAt: null })}
        onOpen={async () => { await patchSession(v.session.id, { part: 'styrke', ...(v.index < 0 ? {} : { currentIndex: v.index }) }); go('okt/ovelse'); }} />
    </div>
  );
}
