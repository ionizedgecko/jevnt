import { useState } from 'preact/hooks';
import { READ_HINT, ReadRow } from '../../components/ExerciseArt';
import { ActivityChips } from '../../components/CardioFields';
import { go, useLive } from '../../components/hooks';
import { Sheet } from '../../components/Sheet';
import { goalText, lower, muscleText } from '../../components/text';
import { extraOf } from '../../data/extras';
import { cardioView, newCardio } from '../../db/cardio';
import { spins, type todayView } from '../../db/queries';
import { setExtras, setLong, startSession } from '../../db/sessions';
import { goalFor } from '../../logic/plan';
import type { Exercise } from '../../types';

/** «Lang økt»: de to ekstra øvelsene og kondisjonen, med tiden. Valget vises på «I dag» før jeg starter. */
export function LongSheet({ v, onClose }: { v: Awaited<ReturnType<typeof todayView>>; onClose: () => void }) {
  const { loc, next } = v, saved = v.longCardio;
  const [id, setId] = useState(next.workout.id);
  /** Plassen jeg velger øvelse til. */
  const [slot, setSlot] = useState<number | null>(null);
  const [minutes, setMinutes] = useState(saved?.minutes ?? 0);
  const [activity, setActivity] = useState<string | null>(saved?.activity ?? null);
  const advice = useLive(cardioView, []);
  const w = v.long.find((x) => x.workout.id === id) ?? v.long[0]!, x = w.extras!, act = (activity ?? advice?.advice.activity ?? 'sykkel').trim();
  const tabs = <div class="segments" role="group" aria-label="Økt">{v.long.map((o) => <button key={o.workout.id} aria-pressed={o === w} onClick={() => setId(o.workout.id)}>{o.workout.name}</button>)}</div>;
  if (w.stop) return <Sheet title="Lang økt" onClose={onClose}>{x.ids.length === 0 && tabs}<p>{w.stop}</p><p class="soft">Vil du ha mer tøying, ligger «Bare tøying» under «Andre valg».</p></Sheet>;
  const chosen = x.ids.map((e) => x.pool.find((p) => p.id === e)!), spinning = spins(w.workout), isNext = w.workout.id === next.workout.id;
  const goal = (e: Exercise) => goalText(goalFor(extraOf(e.id)!, v.phase), e.type, e.perSide);
  const save = (ids: string[]) => setExtras(loc.id, w.workout.id, ids);
  const cardio = minutes && !spinning ? { minutes, activity: act } : undefined;

  if (slot !== null) {
    const pick = async (e: string) => { await save(x.ids.map((old, n) => (n === slot ? e : old))); setSlot(null); };
    return (
      <Sheet title={`Bytt ${lower(chosen[slot]!.name)}`} onClose={() => setSlot(null)}>
        <p class="small muted">{READ_HINT}</p>
        <ul class="list">
          {x.pool.filter((e) => !x.ids.includes(e.id)).map((e) => <li key={e.id}><ReadRow exercise={e} place={loc.id} sub={<small>{muscleText(e)}. {goal(e)}</small>}><button class="pick" aria-label={`Velg ${e.name}`} onClick={() => pick(e.id)}>Velg</button></ReadRow></li>)}
        </ul>
        <button class="wide" onClick={() => setSlot(null)}>Tilbake</button>
      </Sheet>
    );
  }
  return (
    <Sheet title="Lang økt" onClose={onClose}>
      {tabs}
      {isNext && <p class="muted small">Neste i rekken.</p>}
      <h3>Ekstra øvelser</h3>
      <ul class="list">{chosen.map((e, n) => (
        <li key={e.id}><ReadRow exercise={e} place={loc.id} sub={<small>{goal(e)}{v.phase === 'rolig' ? ', lett' : ''}</small>}><button class="pick" aria-label={`Bytt ${lower(e.name)}`} onClick={() => setSlot(n)}>Bytt</button></ReadRow></li>
      ))}</ul>
      {x.own && <button class="plain" onClick={() => setExtras(loc.id, w.workout.id, null)}>Tilbake til standard</button>}
      <p class="muted small">Kommer etter hovedøvelsene, og kan hoppes over. Valget huskes for {w.workout.name}.</p>
      {!spinning && (
        <>
          <h3>Rolig kondisjon etter styrken</h3>
          <div class="segments" role="group" aria-label="Kondisjon">{[0, 10, 15].map((m) => <button key={m} aria-pressed={m === minutes} onClick={() => setMinutes(m)}>{m ? `${m} min` : 'Ingen'}</button>)}</div>
          {minutes > 0 && <ActivityChips key={advice ? 'klar' : 'venter'} value={activity ?? act} onChange={setActivity} />}
        </>
      )}
      <div class="stick stack">
        <p><b>Anslått tid: {w.minutes.total + (cardio?.minutes ?? 0)} min</b><span class="sub">{cardio ? 'Med oppvarming, lengre tøying og kondisjon.' : `Med oppvarming og lengre tøying.${spinning ? ' Spinning er med, og kan hoppes over.' : ''}`}</span></p>
        {isNext ? <button class="primary" disabled={minutes > 0 && !act} onClick={async () => { await setLong(cardio); onClose(); }}>Bruk i dag</button>
          : <button class="primary" disabled={minutes > 0 && !act} onClick={async () => { await startSession(loc.id, w.workout.id, 'lang', cardio && newCardio('kort', cardio.activity, cardio.minutes)); go('okt'); }}>Start lang {lower(w.workout.name)}</button>}
      </div>
    </Sheet>
  );
}
