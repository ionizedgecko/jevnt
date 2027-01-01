import { useState } from 'preact/hooks';
import { READ_HINT, ReadRow } from '../../components/ExerciseArt';
import { ActivityChips } from '../../components/CardioFields';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { goalText, lower, muscleText } from '../../components/text';
import { extraOf } from '../../data/extras';
import { cardioView, newCardio } from '../../db/cardio';
import type { todayView } from '../../db/queries';
import { setExtras, startSession } from '../../db/sessions';
import { MOST_EXTRAS } from '../../logic/extras';
import { readinessOf } from '../../logic/form';
import type { Exercise } from '../../types';

/** «Lang økt»: velg økt, ekstra øvelser og kondisjon, og se tiden før jeg starter. */
export function LongSheet({ v, onClose }: { v: Awaited<ReturnType<typeof todayView>>; onClose: () => void }) {
  const { loc, next } = v;
  const [id, setId] = useState(next.workout.id);
  /** Plassen jeg velger øvelse til. */
  const [slot, setSlot] = useState<number | null>(null);
  const [minutes, setMinutes] = useState(0);
  const [activity, setActivity] = useState<string | null>(null);
  const advice = useLive(cardioView, []);
  if (readinessOf(v.form) === 'dårlig') {
    return <Sheet title="Lang økt" onClose={onClose}><p>Dagsformen er satt til dårlig i dag. Da passer en vanlig, lett økt eller hvile bedre enn en lang økt.</p></Sheet>;
  }
  const w = v.long.find((x) => x.workout.id === id) ?? v.long[0]!, x = w.extras!, act = (activity ?? advice?.advice.activity ?? 'sykkel').trim();
  const chosen = x.ids.map((e) => x.pool.find((p) => p.id === e)!), spinning = w.workout.routines.some((r) => r.part === 'kondisjon' && r.moves?.length !== 0);
  const goal = (e: Exercise) => goalText(extraOf(e.id)!, e.type, e.perSide);
  const save = (ids: string[]) => setExtras(loc.id, w.workout.id, ids);

  if (slot !== null) {
    const pick = async (e: string) => { await save(slot < x.ids.length ? x.ids.map((old, n) => (n === slot ? e : old)) : [...x.ids, e]); setSlot(null); };
    return (
      <Sheet title={chosen[slot] ? `Bytt ${lower(chosen[slot]!.name)}` : 'Velg ekstra øvelse'} onClose={() => setSlot(null)}>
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
      <div class="segments" role="group" aria-label="Økt">{v.long.map((o) => <button key={o.workout.id} aria-pressed={o === w} onClick={() => setId(o.workout.id)}>{o.workout.name}</button>)}</div>
      {w.workout.id === next.workout.id && <p class="muted small">Neste i rekken.</p>}
      {x.pool.length === 0 ? <p class="soft">{v.phase === 'rolig' ? 'I rolig start' : 'I en lettere uke'} er styrken som vanlig, uten ekstra øvelser. Tøyingen er lengre.</p> : (
        <>
          <h3>Ekstra øvelser{x.exact ? '' : ' (valgfritt)'}</h3>
          {chosen.length > 0 && <ul class="list">{chosen.map((e, n) => (
            <li key={e.id}><ReadRow exercise={e} place={loc.id} sub={<small>{goal(e)}</small>}>
              <span class="row"><button class="pick" aria-label={`Bytt ${lower(e.name)}`} onClick={() => setSlot(n)}>Bytt</button>{!x.exact && <button class="icon" aria-label={`Fjern ${e.name}`} onClick={() => save(x.ids.filter((o) => o !== e.id))}><Icon name="lukk" small /></button>}</span></ReadRow></li>
          ))}</ul>}
          {!x.exact && x.ids.length < MOST_EXTRAS && <button class="wide" onClick={() => setSlot(x.ids.length)}>Legg til ekstra øvelse</button>}
          {x.exact && x.own && <button class="plain" onClick={() => setExtras(loc.id, w.workout.id, null)}>Tilbake til standard</button>}
          <p class="muted small">Kommer etter hovedøvelsene, og kan hoppes over. Valget huskes for {w.workout.name}.</p>
        </>
      )}
      {!spinning && (
        <>
          <h3>Rolig kondisjon etter styrken</h3>
          <div class="segments" role="group" aria-label="Kondisjon">{[0, 10, 15].map((m) => <button key={m} aria-pressed={m === minutes} onClick={() => setMinutes(m)}>{m ? `${m} min` : 'Ingen'}</button>)}</div>
          {minutes > 0 && <ActivityChips key={advice ? 'klar' : 'venter'} value={activity ?? act} onChange={setActivity} />}
        </>
      )}
      <div class="stick stack">
        <p><b>Anslått tid: {w.minutes.total + minutes} min</b><span class="sub">{minutes && !spinning ? 'Med oppvarming, lengre tøying og kondisjon.' : `Med oppvarming og lengre tøying.${spinning ? ' Spinning er med, og kan hoppes over.' : ''}`}</span></p>
        <button class="primary" disabled={minutes > 0 && !act} onClick={async () => { await startSession(loc.id, w.workout.id, 'lang', minutes && !spinning ? newCardio('kort', act, minutes) : undefined); go('okt'); }}>Start lang økt</button>
      </div>
    </Sheet>
  );
}
