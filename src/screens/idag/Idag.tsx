import { useState } from 'preact/hooks';
import { Bars } from '../../components/Bars';
import { RestartNotice } from '../../components/EasyRestart';
import { EndNotice } from '../../components/EndDate';
import { useEndSession } from '../../components/EndSession';
import { FormSheet, formText } from '../../components/FormSheet';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { PlaceButton, PlaceSheet } from '../../components/PlaceSheet';
import { Sheet } from '../../components/Sheet';
import { progressText } from '../../components/cardio';
import { atPlace, goalText, lower, startedText } from '../../components/text';
import { todayView } from '../../db/queries';
import { readinessOf } from '../../logic/form';
import { declinePull, setStepTo } from '../../db/periods';
import { startStretch } from '../../db/routine';
import { startSession, type Size } from '../../db/sessions';

export function Idag() {
  const v = useLive(todayView, []);
  const [panel, setPanel] = useState<'sted' | 'økt' | 'tøying' | 'kort' | 'lang' | 'form' | null>(null);
  const end = useEndSession(v?.progress);
  if (!v) return <main />;
  const { loc, next, settings, active, period, progress } = v;
  const start = async (workoutId: string | null, size?: Size) => { await startSession(loc.id, workoutId, size); go('okt'); };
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
              <p class="body"><strong>{active.kind === 'kondisjon' && active.cardio ? progressText(active.cardio, Date.now()) : progress.strength ? `${progress.done} av ${progress.total} sett` : progress.moves === 1 ? '1 øvelse gjort' : `${progress.moves} øvelser gjort`}</strong></p>
              <p class="soft body">Startet {startedText(active.startedAt)}. Alt du har fullført, er lagret.</p>
            </>
          ) : <p class="soft body">{`${next.workout.short}, ${n} øvelser, ca. ${next.minutes.total} min${v.bonus ? ', bonusøkt' : ''}`}</p>}
        </div>
        <div class="stack">
          <Bars length={period.length} done={period.position - 1} easy={period.easy} next label={`Økt ${period.position} av ${period.length} i perioden`} />
          <div class="row between wrap small muted">
            <span>{v.phase === 'rolig' && <span class="good">Rolig start</span>}{v.easy.again ? ` (${v.easy.left} igjen)` : ''}{v.phase === 'rolig' ? ', økt' : 'Økt'} {period.position} av {period.length}</span>
            <span>{Math.min(v.week, settings.weeklyGoal)} av {settings.weeklyGoal} denne uka{extra > 0 ? ` + ${extra} bonus` : ''}</span>
          </div>
        </div>
        {v.end && <EndNotice key={`${v.end.from.id}${v.end.date}${v.end.kind}`} end={v.end} active={!!active} />}
        {!active && <RestartNotice easy={v.easy} />}
        {v.review !== null && <button class="item notice" onClick={() => go(`gjennomgang/${v.review}`)}><span>Periode {v.review} er ferdig<span class="sub">Se gjennomgangen. Programmet fortsetter uansett.</span></span><Icon name="hoyre" small /></button>}
        {v.easyLeft > 0 && <p class="soft small">Lettere uke: {v.easyLeft} {v.easyLeft === 1 ? 'økt' : 'økter'} igjen, med halvparten av settene og lavere vekt.</p>}
        {v.pull && (
          <section class="panel" aria-label="Pull-up-trinn">
            <div><h2>Pull-up-trinn i økt B?</h2><p class="soft small">Her finnes ikke nedtrekk. Første trinn er å henge i stangen med føttene lett i gulvet, 2 × 10–20 sekunder. Stangen må sitte fast og tåle kroppsvekten din.</p></div>
            <div class="row"><button class="grow" onClick={() => setStepTo(loc, 'pull', 'heng', false)}>Legg til</button><button class="grow" onClick={() => declinePull(loc.id)}>Nei takk</button></div>
          </section>
        )}
        {active?.kind === 'tøying' && <p class="soft">Tøyingen teller ikke som styrkeøkt. Neste styrkeøkt er {next.workout.name}.</p>}
        {active?.kind === 'kondisjon' && <p class="soft">Kondisjon teller ikke som styrkeøkt. Neste styrkeøkt er {next.workout.name}.</p>}
        {!active && (
          <div class="stack">
            <button class="item notice" onClick={() => setPanel('form')}><span>Dagsform</span><span class="soft right">{formText(v.form)}</span><Icon name="hoyre" small /></button>
            {readinessOf(v.form) === 'dårlig' && <p class="soft small">Hvile er et godt valg i dag. Vil du trene, blir økten lett: høyst 2 sett og lavere vekt.</p>}
          </div>
        )}
        {!active && (
          <ul class="list">
            {next.rows.map((r) => (
              <li key={r.template.id} class="row between"><span>{r.exercise.name}{r.template.slow && <span class="sub">Rolig tempo</span>}</span><span class="muted nowrap">{goalText(r.goal, r.exercise.type)}</span></li>
            ))}
          </ul>
        )}
        {loc.id === 'hjemme' && !loc.barbell && (
          <button class="item notice" onClick={() => go('mer')}><span>Legg inn utstyret hjemme<span class="sub">Da foreslår appen bare vekter du kan bygge.</span></span><Icon name="hoyre" small /></button>
        )}
        {v.backupDue && (
          <button class="item notice" onClick={() => go('mer')}><span>Ta en sikkerhetskopi<span class="sub">Det er gått ti økter eller mer siden sist.</span></span><Icon name="hoyre" small /></button>
        )}
        <button class="item notice" onClick={() => go('claude')}><span>Spør Claude<span class="sub">Lag en tekst om treningen din</span></span><Icon name="hoyre" small /></button>
      </main>
      <div class="foot">
        {active ? (
          <>
            <button class="primary" onClick={() => go('okt')}>Fortsett økt</button>
            <button class="wide" onClick={end.finish}>Avslutt og lagre</button>
            <button class="plain warn wide apart" onClick={end.discard}>Forkast</button>
          </>
        ) : <button class="primary" onClick={() => start(next.workout.id)}>Start økt</button>}
        {!active && <button class="wide" onClick={() => go('kondisjon')}>Kondisjon</button>}
        {!active && <div class="actions tight four"><button class="plain" onClick={() => setPanel('økt')}>Bytt økt</button><button class="plain" onClick={() => setPanel('kort')}>Bare 20 min</button><button class="plain" onClick={() => setPanel('lang')}>Lang økt</button><button class="plain" onClick={() => setPanel('tøying')}>Bare tøying</button></div>}
      </div>

      {end.sheet}
      {panel === 'sted' && <PlaceSheet places={v.locations} current={loc.id} temporary={loc.id !== settings.locationId} onClose={() => setPanel(null)} />}
      {panel === 'form' && <FormSheet form={v.form} onClose={() => setPanel(null)} />}
      {panel === 'tøying' && (
        <Sheet title="Bare tøying" onClose={() => setPanel(null)}>
          <p class="soft small">Teller ikke som styrkeøkt. Alle øvelsene kan gjøres {atPlace(loc)}.</p>
          <ul class="list">
            {v.stretch.map((s) => (
              <li key={s.minutes}><button class="item" onClick={async () => { await startStretch(loc.id, s.minutes); go('okt'); }}>
                <span>{s.minutes} minutter<small>Anslått tid: {s.about} min</small></span><Icon name="hoyre" small /></button></li>
            ))}
          </ul>
        </Sheet>
      )}
      {panel === 'kort' && (
        <Sheet title="Bare 20 min" onClose={() => setPanel(null)}>
          <p class="soft small">To arbeidssett av hver, korte pauser, litt oppvarming og to tøyninger. Teller i ukemålet og flytter A/B-rekken, men ikke i perioden.</p>
          <ul class="list">
            {[...v.short].sort((a, b) => Number(b.workout.id === next.workout.id) - Number(a.workout.id === next.workout.id)).map((w) => (
              <li key={w.workout.id}><button class="item" onClick={() => start(w.workout.id, 'kort')}><span>{w.workout.name}{w.workout.id === next.workout.id ? ', neste i rekken' : ''}<small>{w.rows.map((r) => r.exercise.name).join(', ')}</small><small>Anslått tid: {w.minutes.total} min</small></span><Icon name="hoyre" small /></button></li>
            ))}
            <li><button class="item" onClick={() => start(null, 'kort')}><span>Egen økt<small>Velg tre øvelser selv</small></span><Icon name="hoyre" small /></button></li>
          </ul>
        </Sheet>
      )}
      {panel === 'lang' && (
        <Sheet title="Lang økt" onClose={() => setPanel(null)}>
          {readinessOf(v.form) === 'dårlig' ? <p>Dagsformen er satt til dårlig i dag. Da passer en vanlig, lett økt eller hvile bedre enn en lang økt.</p> : (
            <>
              <p class="soft small">{v.phase === 'rolig' ? 'I rolig start er styrken som vanlig, og tøyingen er lengre.' : ''} Teller som én vanlig økt.</p>
              <ul class="list">
                {[...v.long].sort((a, b) => Number(b.workout.id === next.workout.id) - Number(a.workout.id === next.workout.id)).map((w) => {
                  const extras = w.rows.filter((r) => r.template.id.includes('-lang-')).map((r) => lower(r.exercise.name));
                  return <li key={w.workout.id}><button class="item" onClick={() => start(w.workout.id, 'lang')}><span>{w.workout.name}{w.workout.id === next.workout.id ? ', neste i rekken' : ''}<small>{extras.length ? `Ekstra: ${extras.join(' og ')}. ` : 'Samme øvelser som vanlig. '}Lengre tøying</small><small>Anslått tid: {w.minutes.total} min</small></span><Icon name="hoyre" small /></button></li>;
                })}
              </ul>
              <p class="muted small">{loc.id === 'hjemme' ? 'Spinning er med i tiden, og kan hoppes over.' : 'Etter styrken kan du legge til 10–15 minutter rolig kondisjon. Det kommer i tillegg til tiden over.'}</p>
            </>
          )}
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
