import { useState } from 'preact/hooks';
import { EasyEnd, RestartNotice } from '../../components/EasyRestart';
import { EndNotice, StartNotice } from '../../components/EndDate';
import { useEndSession } from '../../components/EndSession';
import { ReadRow } from '../../components/ExerciseArt';
import { FormSheet, formText } from '../../components/FormSheet';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { PlaceButton, PlaceSheet } from '../../components/PlaceSheet';
import { Sheet } from '../../components/Sheet';
import { progressText } from '../../components/cardio';
import { atPlace, goalText, lower, startedText } from '../../components/text';
import { newCardio } from '../../db/cardio';
import { spins, todayView } from '../../db/queries';
import { canDo } from '../../logic/gear';
import { readinessOf } from '../../logic/form';
import { PathAsk } from '../../components/PathAsk';
import { stepNumber } from '../../logic/paths';
import { pathOf } from '../../data/paths';
import { LongSheet } from './LongSheet';
import { PickSheet } from './PickSheet';
import { SizeSheet } from './SizeSheet';
import { SkipAsk } from './SkipAsk';
import { type Size, sizeName } from '../../logic/size';
import { startStretch } from '../../db/routine';
import { startSession } from '../../db/sessions';

export function Idag() {
  const v = useLive(todayView, []);
  const [panel, setPanel] = useState<'sted' | 'økt' | 'tøying' | 'størrelse' | 'noen' | 'andre' | 'lang' | 'form' | null>(null);
  const [changed, setChanged] = useState<{ text: string; undo: () => Promise<unknown> } | null>(null);
  const end = useEndSession(v?.progress);
  if (!v) return <main />;
  const { loc, next, settings, active, progress } = v;
  const start = async (workoutId: string | null, size: Size = v.size, only?: string[]) => { const w = v.workouts.find((x) => x.id === workoutId), c = size === 'lang' && w && !spins(w) ? settings.sizeToday?.cardio : undefined; await startSession(loc.id, workoutId, size, c && newCardio('kort', c.activity, c.minutes), only); go('okt'); };
  const date = new Date().toLocaleDateString('nb-NO', { weekday: 'long', day: 'numeric', month: 'short' });
  const extra = v.week - settings.weeklyGoal, n = next.rows.length, asking = v.paths.filter((p) => p.ask);
  /** Bare én viktig beskjed om gangen, den viktigste først. Sluttdatoen for et sted står øverst på siden, så ingen knapp havner bak «Start økt». */
  const notice = active || v.end ? null : [
    () => v.start && <StartNotice access={v.start} />,
    () => (v.easy.undo || v.easy.ended || v.easy.suggest !== null) && <RestartNotice easy={v.easy} />,
    () => loc.id === 'hjemme' && !loc.barbell && !loc.dumbbells && !loc.kitSeen && <button class="item notice" onClick={() => go('utstyr')}><span>Legg inn utstyret hjemme<span class="sub">Da foreslår appen bare vekter du har.</span></span><Icon name="hoyre" small /></button>,
    () => v.skips.length > 0 && <SkipAsk skips={v.skips} size={settings.size ?? 'full'} loc={loc} onDone={(text, undo) => setChanged({ text, undo })} />,
    () => asking[0] && <PathAsk key={asking[0].path.id} now={asking[0]} />,
    () => v.review !== null && <button class="item notice" onClick={() => go(`gjennomgang/${v.review}`)}><span>Periode {v.review} er ferdig<span class="sub">Se gjennomgangen. Programmet fortsetter uansett.</span></span><Icon name="hoyre" small /></button>,
  ].map((f) => f()).find(Boolean);

  return (
    <>
      <main>
        <div class="row between wrap">
          <span class="muted body">{date[0]!.toUpperCase() + date.slice(1)}</span>
          {active ? <span class="soft body">{loc.name}</span> : <PlaceButton name={loc.name} onClick={() => setPanel('sted')} />}
        </div>
        {v.end && <EndNotice key={`${v.end.from.id}${v.end.date}${v.end.kind}`} end={v.end} active={!!active} />}
        <div>
          <h1 class="huge">{active ? `${active.name} pågår` : next.workout.name}</h1>
          {active && progress ? (
            <>
              <p class="body"><strong>{active.kind === 'kondisjon' && active.cardio ? progressText(active.cardio, Date.now()) : progress.strength ? `${progress.done} sett gjort` : progress.moves === 1 ? '1 øvelse gjort' : `${progress.moves} øvelser gjort`}</strong></p>
              <p class="soft body">Startet {startedText(active.startedAt)}. Alt du har fullført, er lagret.</p>
            </>
          ) : <p class="small muted week-line"><span>{v.phase === 'rolig' && <><EasyEnd label="Rolig start" />{v.easy.again ? ` (${v.easy.left} igjen)` : ''}, </>}{Math.min(v.week, settings.weeklyGoal)} av {settings.weeklyGoal} denne uka{extra > 0 ? ` + ${extra} bonus` : ''}</span></p>}
        </div>
        {!active && changed && <div class="notice row between" role="status"><span>{changed.text}</span><button class="plain" onClick={async () => { const u = changed; setChanged(null); await u.undo(); }}>Angre</button></div>}
        {notice}
        {!active && <button class="item notice size" onClick={() => setPanel('størrelse')}><span><strong>{sizeName(v.size)} økt</strong><span class="sub">{n} {n === 1 ? 'øvelse' : 'øvelser'}, ca. {v.minutes} min{v.longCardio ? `, med ${v.longCardio.minutes} min kondisjon` : ''}</span></span><span class="soft right">Endre</span><Icon name="hoyre" small /></button>}
        {!active && v.noLong && <p class="soft small" role="status">Lang økt er ikke med i dag. {v.noLong}</p>}
        {v.easyLeft > 0 && <p class="soft small">Lettere uke: {v.easyLeft} {v.easyLeft === 1 ? 'økt' : 'økter'} igjen, med halvparten av settene og lavere vekt.</p>}
        {!active && v.cardio && <p class="soft small">Kondisjon: {Math.min(v.cardio.done, v.cardio.goal)} av {v.cardio.goal} {v.cardio.goal === 1 ? 'rolig økt' : 'rolige økter'} denne uka.</p>}
        {v.inRow > 0 && <p class="soft small">Du har trent styrke {v.inRow} dager på rad. En hviledag eller rolig kondisjon kan passe godt i dag. Du velger selv.</p>}
        {active?.kind === 'tøying' && <p class="soft">Tøyingen teller ikke som styrkeøkt. Neste styrkeøkt er {next.workout.name}.</p>}
        {active?.kind === 'kondisjon' && <p class="soft">Kondisjon teller ikke som styrkeøkt. Neste styrkeøkt er {next.workout.name}.</p>}
        {!active && (
          <>
            {readinessOf(v.form) === 'dårlig' && <p class="soft small">Hvile er et godt valg i dag. Vil du trene, blir økten lett: høyst 2 sett og lavere vekt.</p>}
          </>
        )}
        {!active && (
          <section class="group" aria-label="Øvelsene i økten">
            <p class="small muted">Trykk på en øvelse for å lese om den.</p>
            <ul class="list">
              {next.rows.map((r) => { const lacks = loc.id === 'hjemme' && !canDo(r.exercise.id, loc); return (
                <li key={r.template.id}><ReadRow exercise={r.exercise} place={loc.id} sub={<>{r.extra && <span class="sub">Ekstra</span>}{r.template.slow && <span class="sub">Rolig tempo</span>}{r.template.on && <span class="sub">{r.template.on.trying || r.template.on.next ? 'Nytt trinn' : stepNumber(pathOf(r.template.on.id), r.template.on.step, loc)}{r.template.on.next ? ` i ${r.template.on.tries === 1 ? 'det første settet' : `${r.template.on.tries} sett`}` : ''}</span>}{lacks && <span class="sub warn">Mangler utstyr</span>}</>} right={goalText(r.goal, r.exercise.type)}>
                  {lacks && <button class="pick" aria-label={`Bytt ${lower(r.exercise.name)}`} onClick={() => go(`utstyr/${r.exercise.id}`)}>Bytt</button>}
                </ReadRow></li>
              ); })}
            </ul>
          </section>
        )}
        {!active && <div class="pair">
          <button onClick={() => setPanel('noen')}>Bare noen øvelser</button>
          <button onClick={() => setPanel('form')}>Dagsform{v.form && <span class="sub">{formText(v.form)}</span>}</button>
        </div>}
      </main>
      <div class="foot">
        {active ? (
          <>
            <button class="primary" onClick={() => go('okt')}>Fortsett økt</button>
            <button class="wide" onClick={end.finish}>Avslutt og lagre</button>
            <button class="plain warn wide apart" onClick={end.discard}>Forkast</button>
          </>
        ) : <button class="primary" onClick={() => start(next.workout.id)}>Start økt</button>}
        {!active && <div class="row">{v.cardio && <button class="grow" onClick={() => go('kondisjon')}>Kondisjon</button>}<button class="grow" onClick={() => setPanel('andre')}>Andre valg</button></div>}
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
      {panel === 'størrelse' && <SizeSheet v={v} onLong={() => setPanel('lang')} onClose={() => setPanel(null)} />}
      {panel === 'noen' && <PickSheet v={v} onStart={(only) => start(next.workout.id, 'liten', only)} onClose={() => setPanel(null)} />}
      {panel === 'andre' && (
        <Sheet title="Andre valg" onClose={() => setPanel(null)}>
          <ul class="list end">
            {([['Kondisjon', () => go('kondisjon')], ['Bytt økt', () => setPanel('økt')], ['Bare tøying', () => setPanel('tøying')], ['Spør Claude', () => go('claude')]] as const).map(([name, open]) => <li key={name}><button class="item" onClick={open}><span>{name}{name === 'Spør Claude' && <small>Lag en tekst om treningen din</small>}</span><Icon name="hoyre" small /></button></li>)}
          </ul>
        </Sheet>
      )}
      {panel === 'lang' && <LongSheet v={v} onClose={() => setPanel(null)} />}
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
