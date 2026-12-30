import { useState } from 'preact/hooks';
import { Bars } from '../../components/Bars';
import { useEndSession } from '../../components/EndSession';
import { FormSheet, formText } from '../../components/FormSheet';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { PlaceButton, PlaceSheet } from '../../components/PlaceSheet';
import { Sheet } from '../../components/Sheet';
import { goalText, startedText } from '../../components/text';
import { todayView } from '../../db/queries';
import { readinessOf } from '../../logic/form';
import { startStretch } from '../../db/routine';
import { startSession } from '../../db/sessions';

export function Idag() {
  const v = useLive(todayView, []);
  const [panel, setPanel] = useState<'sted' | 'økt' | 'tøying' | 'form' | null>(null);
  const end = useEndSession(v?.progress);
  if (!v) return <main />;
  const { loc, next, settings, active, period, progress } = v;
  const start = async (workoutId: string | null) => { await startSession(loc.id, workoutId); go('okt'); };
  const date = new Date().toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'short' });
  const extra = v.week - settings.weeklyGoal;
  const n = next.rows.length;

  return (
    <>
      <main>
        <div class="row between wrap">
          <span class="muted body">{date[0]!.toUpperCase() + date.slice(1)}</span>
          {active ? <span class="soft body">{loc.name}</span> : <PlaceButton name={loc.name} onClick={() => setPanel('sted')} />}
        </div>
        <div>
          <h1 class="huge">{active ? `${active.name} pågår` : next.workout.name}</h1>
          {active && progress ? (
            <>
              <p class="body"><strong>{progress.strength ? `${progress.done} av ${progress.total} sett` : progress.moves === 1 ? '1 øvelse gjort' : `${progress.moves} øvelser gjort`}</strong></p>
              <p class="soft body">Startet {startedText(active.startedAt)}. Alt du har fullført, er lagret.</p>
            </>
          ) : <p class="soft body">{`${next.workout.short}, ${n} øvelser, ca. ${next.minutes.total} min${v.bonus ? ', bonusøkt' : ''}`}</p>}
        </div>
        <div class="stack">
          <Bars length={period.length} done={period.position - 1} easy={period.easy} next label={`Økt ${period.position} av ${period.length} i perioden`} />
          <div class="row between wrap small muted">
            <span>{v.phase === 'rolig' && <span class="good">Rolig start</span>}{v.phase === 'rolig' ? ', økt' : 'Økt'} {period.position} av {period.length}</span>
            <span>{Math.min(v.week, settings.weeklyGoal)} av {settings.weeklyGoal} denne uka{extra > 0 ? ` + ${extra} bonus` : ''}</span>
          </div>
        </div>
        {active?.kind === 'tøying' && <p class="soft">Tøyingen teller ikke som styrkeøkt. Neste styrkeøkt er {next.workout.name}.</p>}
        {!active && (
          <div class="stack">
            <button class="item notice" onClick={() => setPanel('form')}><span>Dagsform</span><span class="soft right">{formText(v.form)}</span><Icon name="hoyre" small /></button>
            {readinessOf(v.form) === 'dårlig' && <p class="soft small">Hvile er et godt valg i dag. Vil du trene, blir økten lett: høyst 2 sett og lavere vekt.</p>}
          </div>
        )}
        {!active && (
          <ul class="list">
            {next.rows.map((r) => (
              <li key={r.template.id} class="row between"><span>{r.exercise.name}</span><span class="muted nowrap">{goalText(r.goal, r.exercise.type)}</span></li>
            ))}
          </ul>
        )}
        {loc.id === 'hjemme' && !loc.barbell && (
          <button class="item notice" onClick={() => go('mer')}><span>Legg inn utstyret hjemme<span class="sub">Da foreslår appen bare vekter du kan bygge.</span></span><Icon name="hoyre" small /></button>
        )}
        {v.backupDue && (
          <button class="item notice" onClick={() => go('mer')}><span>Ta en sikkerhetskopi<span class="sub">Det er gått ti økter eller mer siden sist.</span></span><Icon name="hoyre" small /></button>
        )}
      </main>
      <div class="foot">
        {active ? (
          <>
            <button class="primary" onClick={() => go('okt')}>Fortsett økt</button>
            <button class="wide" onClick={end.finish}>Avslutt og lagre</button>
            <button class="plain warn wide apart" onClick={end.discard}>Forkast</button>
          </>
        ) : <button class="primary" onClick={() => start(next.workout.id)}>Start økt</button>}
        {!active && <div class="actions"><button class="plain" onClick={() => setPanel('økt')}>Bytt økt</button><button class="plain" onClick={() => setPanel('tøying')}>Bare tøying</button></div>}
      </div>

      {end.sheet}
      {panel === 'sted' && <PlaceSheet places={v.locations} current={loc.id} temporary={loc.id !== settings.locationId} onClose={() => setPanel(null)} />}
      {panel === 'form' && <FormSheet form={v.form} onClose={() => setPanel(null)} />}
      {panel === 'tøying' && (
        <Sheet title="Bare tøying" onClose={() => setPanel(null)}>
          <p class="soft small">Teller ikke som styrkeøkt. Alle øvelsene kan gjøres {loc.id === 'hjemme' ? 'hjemme' : 'på treningssenteret'}.</p>
          <ul class="list">
            {v.stretch.map((s) => (
              <li key={s.minutes}><button class="item" onClick={async () => { await startStretch(loc.id, s.minutes); go('okt'); }}>
                <span>{s.minutes} minutter<small>Anslått tid: {s.about} min</small></span><Icon name="hoyre" small /></button></li>
            ))}
          </ul>
        </Sheet>
      )}
      {panel === 'økt' && (
        <Sheet title="Bytt økt" onClose={() => setPanel(null)}>
          <ul class="list">
            {v.workouts.map((w) => (
              <li key={w.id}><button class="item" onClick={() => start(w.id)}><span>{w.name}<small>{w.short}</small></span><Icon name="hoyre" small /></button></li>
            ))}
            <li><button class="item" onClick={() => start(null)}><span>Tom økt<small>Velg øvelsene selv</small></span><Icon name="hoyre" small /></button></li>
          </ul>
        </Sheet>
      )}
    </>
  );
}
