import { useState } from 'preact/hooks';
import { Name } from '../../components/Name';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { stepsFor } from '../../components/Keypad';
import { BarChoice } from '../../components/Plates';
import { RestartChoice } from '../../components/EasyRestart';
import { BandSwitch } from '../../components/BandSwitch';
import { PlaceButton, PlaceList } from '../../components/PlaceSheet';
import { GuidePicture, GuideText, Say } from '../../components/ExerciseArt';
import { ImageSheet } from '../../components/OwnImages';
import { Sheet } from '../../components/Sheet';
import { atPlace, goalText, lower, muscleText } from '../../components/text';
import { db } from '../../db/db';
import { pathsNow } from '../../db/paths';
import { currentPeriod } from '../../db/periods';
import { currentLocationId, workoutView } from '../../db/queries';
import { RestTime } from '../../components/RestTime';
import { setRest, setStep } from '../../db/sessions';
import { num } from '../../logic/format';
import { careTips } from '../../logic/joints';
import { canDo } from '../../logic/gear';
import { stepNumber } from '../../logic/paths';
import { bareAt, byPlace } from '../../logic/place';
import { sizeName } from '../../logic/size';
import { restartState } from '../../logic/plan';
import { bandName, isBand, scaleFor } from '../../logic/weights';

export function Program() {
  const [place, setPlace] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  const [places, setPlaces] = useState(false);
  const [images, setImages] = useState<{ id: string; name: string } | null>(null);
  const v = useLive(async () => {
    const settings = (await db.settings.get('app'))!;
    const locations = await (await db.locations.toArray()).sort(byPlace);
    const loc = locations.find((l) => l.id === (place ?? currentLocationId(settings))) ?? locations[0]!;
    const workouts = await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order');
    const sessions = await db.sessions.toArray(), { focus } = await currentPeriod(sessions);
    return {
      size: settings.size ?? 'full',
      paths: await pathsNow(), joints: settings.profile?.joints ?? [], locations, loc, easy: restartState(sessions, settings, Date.now()), active: sessions.some((s) => s.status === 'aktiv'), focus,
      workouts: await Promise.all(workouts.map((w) => workoutView(w, 'styrke', loc, settings.switchSec, null, 'full', { focus }))),
    };
  }, [place]);
  if (!v) return <main />;
  const { loc } = v;
  const w = v.workouts[tab] ?? v.workouts[0]!;
  const row = open === null ? undefined : w.rows[open];
  const scale = row && scaleFor(loc, row.exercise);
  const showImages = () => { if (row) { setImages(row.exercise); setOpen(null); } };
  return (
    <>
      <main>
        <div class="row between wrap"><h1>Program</h1><PlaceButton name={loc.name} onClick={() => setPlaces(true)} /></div>
        <div class="tabline" role="tablist" aria-label="Økter">
          {v.workouts.map((x, i) => <button key={x.workout.id} role="tab" aria-selected={x === w} onClick={() => setTab(i)}>{x.workout.name}</button>)}
        </div>
        <p class="muted small">{v.easy.left > 0 ? 'Slik blir øktene etter rolig start' : w.workout.short}, ca. {w.minutes.total} min{v.focus === 'grunnstyrke' ? '' : `. Fokus: ${v.focus}`}</p>
        {v.size !== 'full' && <p class="small muted">Dette er hele programmet. Størrelsen din er {sizeName(v.size)}, og endres på «I dag».</p>}
        <ul class="list end flush">
          {w.rows.map((r, i) => { const lacks = loc.id === 'hjemme' && !canDo(r.exercise.id, loc); return (
            <li key={r.template.id} class="read-row">
              <button class="item" onClick={() => setOpen(i)}>
                <span><Name>{r.exercise.name}</Name><small>{muscleText(r.exercise)}{r.template.slow ? ', rolig tempo' : ''}</small>{r.template.on && <small>{r.template.on.trying ? 'Nytt trinn' : 'Fra «Trinn for trinn»'}</small>}{lacks && <small class="warn">Mangler utstyr</small>}{careTips(r.exercise.id, v.joints).length > 0 && <small>Ta hensyn: {careTips(r.exercise.id, v.joints).map((t) => t.joint).join(', ')}</small>}</span>
                <span class="soft nowrap">{goalText(r.goal, r.exercise.type)}</span><Icon name="hoyre" small />
              </button>
              {lacks && <button class="pick" aria-label={`Bytt ${lower(r.exercise.name)}`} onClick={() => go(`utstyr/${r.exercise.id}`)}>Bytt</button>}
            </li>
          ); })}
        </ul>
        <button class="item notice" onClick={() => go('trinn')}><span>Trinn for trinn<span class="sub">{v.paths.length ? v.paths.map((p) => `${p.path.short}: ${lower(stepNumber(p.path, p.step.key, p.places[0] ?? loc))}`).join('. ') : 'Velg noe du har lyst til å klare'}</span></span><Icon name="hoyre" small /></button>
        <RestartChoice easy={v.easy} active={v.active} />
        {bareAt(loc.id) && <BandSwitch loc={loc} />}
      </main>
      {places && (
        <Sheet title="Vis programmet for" onClose={() => setPlaces(false)}>
          <PlaceList places={v.locations} current={loc.id} onPick={(id) => { setPlace(id); setTab(0); setPlaces(false); }} />
        </Sheet>
      )}
      {images && <ImageSheet id={images.id} name={images.name} onClose={() => setImages(null)} />}
      {row && scale && (
        <Sheet title={row.exercise.name} onClose={() => setOpen(null)}>
          {row.exercise.en && <p class="en">{row.exercise.en}</p>}
          <Say id={row.exercise.id} />
          <GuidePicture exercise={row.exercise} />
          <ul class="list">
            <li class="row between"><span>Mål</span><span class="soft">{goalText(row.goal, row.exercise.type, row.exercise.perSide)}</span></li>
            {row.template.slow && <li class="row between"><span>Tempo</span><span class="soft">3 sekunder ned, hold i 1</span></li>}
            {row.exercise.equipment === 'strikk' ? isBand(scale) && 'loads' in scale && <li class="row between"><span>Strikk</span><span class="soft">{scale.loads.map((l) => bandName(l.kg)).join(', ')}</span></li>
              : row.exercise.equipment !== 'kropp' && <li class="row between"><span>Vektsteg</span><span class="soft">{'step' in scale ? `${num(scale.step)} kg` : scale.whole ? 'Følger vektene du har' : 'Regnes ut fra skivene dine'}</span></li>}
          </ul>
          {careTips(row.exercise.id, v.joints).map((t) => <p key={t.joint} class="small soft"><strong>Ta hensyn.</strong> {t.joint[0]!.toUpperCase() + t.joint.slice(1)} belastes {t.grade}: {t.tip}</p>)}
          <h3>Hvile mellom settene</h3>
          <RestTime value={row.template.restSec} standard={row.standardRest} onChange={(sec, standard) => setRest(loc.id, row.exercise.id, standard ? null : sec)} />
          <p class="muted small">Gjelder denne øvelsen {atPlace(loc)}, fra neste økt.</p>
          {row.exercise.equipment !== 'kropp' && row.exercise.equipment !== 'strikk' && 'step' in scale && (
            <>
              <h3>Vektsteg</h3>
              <p class="muted small">Velg steget som passer utstyret {atPlace(loc)}.</p>
              <div class="chips" role="group" aria-label="Vektsteg">
                {stepsFor(scale).map((s) => <button key={s} aria-pressed={s === scale.step} onClick={() => setStep(loc.id, row.exercise.id, s)}>{num(s)} kg</button>)}
              </div>
            </>
          )}
          {'bar' in scale && (
            <>
              <h3>Hva veier stangen?</h3>
              <BarChoice loc={loc} exercise={row.exercise} />
            </>
          )}
          <GuideText exercise={row.exercise} place={loc.id} onImages={showImages} />
        </Sheet>
      )}
    </>
  );
}
