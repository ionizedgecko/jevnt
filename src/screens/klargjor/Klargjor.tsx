import { useState } from 'preact/hooks';
import { READ_HINT, ReadRow } from '../../components/ExerciseArt';
import { EndDateSheet } from '../../components/EndDate';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { Switch } from '../../components/Switch';
import { atPlace, goalText } from '../../components/text';
import { BandSwitch } from '../../components/BandSwitch';
import { bareAt } from '../../logic/place';
import { PULL_AFTER } from '../../data/ladders';
import { db } from '../../db/db';
import { removePull, setStepTo } from '../../db/periods';
import { prepareView } from '../../db/queries';
import { num } from '../../logic/format';
import { kitText } from '../../logic/kit';
import { accessList, accessStatus } from '../../logic/access';
import { AccessSheet } from '../../components/AccessSheet';
import { dateText } from '../../logic/move';
import { loadsFor } from '../../logic/weights';
import type { Plate } from '../../types';

const plates = (list: Plate[]) => list.map((p) => `${p.count} på ${num(p.kg)} kg`).join(', ');

/** Se programmet og kontroller utstyret på et sted før jeg bytter dit. Ingenting byttes herfra. */
export function Klargjor({ id }: { id: string }) {
  const v = useLive(() => prepareView(id), [id]);
  const [tab, setTab] = useState(0);
  const [edit, setEdit] = useState(false);
  if (v === undefined) return <main />;
  if (v === null) return <main><h1>Fant ikke stedet</h1></main>;
  const { loc, from } = v, w = v.workouts[tab] ?? v.workouts[0]!;
  const access = from?.id === 'senter' ? accessList(from.access).find((a) => accessStatus(a, Date.now()) !== 'kommer') : undefined, last = from?.id === 'senter' ? access?.to : from?.endDate;
  const top = (q: 'stang' | 'to manualer' | 'en manual') => num(loadsFor(loc, q)?.at(-1)?.kg ?? 0);
  const pull = v.ladder.ladders.find((l) => l.id === 'pull'), offer = pull && v.workouts.some((x) => PULL_AFTER[x.workout.id]);
  return (
    <>
      <main>
        <button class="plain back" onClick={() => history.back()}><Icon name="venstre" />Tilbake</button>
        <div><h1>{bareAt(loc.id) ? 'Gjør klar trening uten utstyr' : <>Gjør klart {atPlace(loc)}</>}</h1><p class="soft body">Se gjennom program og utstyr. Ingenting byttes før du velger det selv.</p></div>
        <section class="group">
          <h2>Programmet</h2>
          <div class="tabline" role="tablist" aria-label="Økter">{v.workouts.map((x, i) => <button key={x.workout.id} role="tab" aria-selected={x === w} onClick={() => setTab(i)}>{x.workout.name}</button>)}</div>
          <p class="muted small">{w.workout.short}, ca. {w.minutes.total} min</p>
          <p class="small muted">{READ_HINT}</p>
          <ul class="list end">{w.rows.map((r) => <li key={r.template.id}><ReadRow exercise={r.exercise} place={loc.id} right={goalText(r.goal, r.exercise.type)} /></li>)}</ul>
          {offer && <Switch checked={pull.at >= 0} onChange={(on) => void (on ? setStepTo(loc, 'pull', pull.steps[0]!.id, false) : removePull(loc))}>Pull-up-trinn i økt B<span class="sub">Første trinn: {pull.steps[0]!.name.toLowerCase()}, 2 × 10–20 sek. Stangen må sitte fast og tåle kroppsvekten din.</span></Switch>}
        </section>
        <section class="group">
          <h2>Kontroller utstyret</h2>
          {bareAt(loc.id) ? (
            <>
              <p class="soft">Du trenger gulv, en vegg og en stødig stol. Sett stolen mot veggen, så den ikke kan gli.</p>
              <BandSwitch loc={loc} />
            </>
          ) : kitText(loc) ? (
            <>
              <ul class="list end">
                {loc.barbell && <li><span>Vektstang, opp til {top('stang')} kg</span><div class="muted small">Stang {num(loc.barbell.bar)} kg og låser {num(loc.barbell.collars)} kg. Skiver: {plates(loc.barbell.plates)}</div></li>}
                {loc.dumbbells && <li><span>Manualer, opp til {top('to manualer')} kg hver</span><div class="muted small">Håndtak {num(loc.dumbbells.handle)} kg. Skiver: {plates(loc.dumbbells.plates)}. Én manual: opp til {top('en manual')} kg</div></li>}
                {!loc.dumbbells && kitText({ ...loc, barbell: null }) && <li><span>{kitText({ ...loc, barbell: null })}</span></li>}
                {loc.dumbbells && <li class="flat"><Switch checked={loc.dumbbells.singleConfirmed} onChange={(on) => db.locations.update(loc.id, { dumbbells: { ...loc.dumbbells!, singleConfirmed: on }, updatedAt: Date.now() })}>Alle skivene får plass på én manual<span class="sub">Slå på når du har sjekket det</span></Switch></li>}
              </ul>
              <button class="wide" onClick={() => go('utstyr')}>Endre utstyr hjemme</button>
            </>
          ) : <><p class="soft">Utstyret er ikke lagt inn. Legg inn stang, manualer og skiver, så foreslår appen bare vekter du kan bygge.</p><button class="wide" onClick={() => go('utstyr')}>Legg inn utstyr hjemme</button></>}
          {!bareAt(loc.id) && <p class="small muted">Vekter fra maskinene brukes ikke her. Tidligere vekter starter minst 20 % lavere, og appen spør ekstra tydelig hvordan settene kjennes de første gangene.</p>}
        </section>
        {from && last && <section class="group"><h2>Siste dag {atPlace(from)}</h2><button class="item notice" onClick={() => setEdit(true)}><span>{dateText(last)}</span><span class="soft">Endre dato</span><Icon name="hoyre" small /></button></section>}
      </main>
      {edit && from && (access ? <AccessSheet access={access} onClose={() => setEdit(false)} /> : <EndDateSheet loc={from} onClose={() => setEdit(false)} />)}
    </>
  );
}
