import type { ComponentChildren } from 'preact';
import { Name } from '../../components/Name';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ExerciseArt, GuideSheet, READ_HINT, ReadRow } from '../../components/ExerciseArt';
import { ImageSheet } from '../../components/OwnImages';
import { Sheet } from '../../components/Sheet';
import { lower } from '../../components/text';
import { signal, unlockAudio } from '../../components/signal';
import { GearChoice } from '../../components/GearChoice';
import { GEAR, gearAnswer } from '../../data/gear';
import { EXERCISES } from '../../data/exercises';
import { MOVES } from '../../data/moves';
import { bareAt } from '../../logic/place';
import { changeMove, type NamedChanges, resetMoves, restartPart, type RoutineView as View, saveRun, setSpeed, setStretch, type Undo, undoChange } from '../../db/routine';
import { patchSession } from '../../db/sessions';
import { clock, num } from '../../logic/format';
import { adjust, advance, entering, goBack, pause, resume, type Step, stepSpeed, SWITCH_SEC, switchText, tick, waiting } from '../../logic/routine';
import type { Location, RoutineRun, RoutineStep, Session, Settings } from '../../types';

interface Props {
  loc: Location; session: Session; view: View; done: RoutineStep[]; ended: boolean; settings: Pick<Settings, 'sound' | 'vibration' | 'volume' | 'autoNext' | 'switchSec' | 'hideArt'>; changes: NamedChanges | null;
  /** Fast liste, som oppvarmingen i en liten økt. Da kan ingenting byttes for godt. */
  fixed?: boolean;
  header: (title: string, count: number, index: number, done: boolean[]) => ComponentChildren; mini: ComponentChildren;
  /** Det som kommer etter hele delen. */
  next: { action: string; onClick: () => void }; onSkipAll: () => void;
}

const detail = (s: Step) => [s.side && `${s.side} side`, s.rounds > 1 && `runde ${s.round} av ${s.rounds}`].filter(Boolean).join(', ');
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function RoutineView({ loc, session, view, done, ended, settings, changes, fixed, header, mini, next, onSkipAll }: Props) {
  const [panel, setPanel] = useState<'tilpass' | 'bytt' | 'standard' | 'bilder' | 'guide' | 'mer' | null>(null);
  const [undo, setUndo] = useState<(Undo & { text: string }) | null>(null);
  const switchSec = settings.switchSec ?? SWITCH_SEC;
  const [, redraw] = useState(0);
  const { steps } = view;
  const doneKeys = new Set(done.map((d) => d.key));
  const saved = session.run?.part === view.part && steps.some((s) => s.key === session.run!.key) ? session.run : null;
  const first = steps.find((s) => !doneKeys.has(s.key));
  const run: RoutineRun | null = saved ?? (first ? { ...waiting(first), part: view.part } : null);
  const latest = useRef({ session, view, run, settings });
  latest.current = { session, view, run, settings };

  const running = !!run?.endsAt;
  useEffect(() => {
    if (!running) return;
    let busy = false;
    const step = async () => {
      redraw((n) => n + 1);
      const c = latest.current;
      const change = c.run && !busy ? tick(c.view.steps, c.run, Date.now(), c.settings.switchSec, c.settings.autoNext) : null;
      if (!change) return;
      busy = true;
      try {
        if (await saveRun(c.session, c.view, change) && change.signal) signal(c.settings, change.signal);
      } finally { busy = false; }
    };
    void step();
    const id = setInterval(step, 200);
    return () => clearInterval(id);
  }, [running]);

  const moves = [...new Set(steps.map((s) => s.move.id))];
  const moveDone = moves.map((m) => steps.filter((s) => s.move.id === m).every((s) => doneKeys.has(s.key)));
  const part = view.title.toLowerCase();
  const change = async (id: string, to: string | null, text: string) => { setPanel(null); setUndo({ ...await changeMove(session, view, id, to), text }); };
  // Angre vises til jeg går videre til et annet steg eller starter klokken.
  const undoLine = undo && !running && undo.key === (session.run?.key ?? null) ? (
    <div class="notice row between undo" role="status"><span>{undo.text}</span><button onClick={async () => { const u = undo; setUndo(null); await undoChange(session, u); }}>Angre</button></div>
  ) : null;

  if (!run || (ended && !saved)) {
    const names = [...new Set(done.filter((d) => d.status === 'fullført').map((d) => d.name))];
    return (
      <>
        <main>
          {header(view.title, moves.length, -1, moves.map(() => true))}
          <div><h1>{view.title}en er ferdig</h1>{view.part === 'toying' && <p class="soft body">Fint. Reis deg rolig opp.</p>}</div>
          {names.length > 0 && <ul class="list">{names.map((n) => <li key={n}><MoveRow name={n} place={loc.id} /></li>)}</ul>}
        </main>
        <div class="foot last">
          {undoLine}
          {mini}
          <div class="actions"><button class="plain" onClick={() => restartPart(session, view.part)}>Gjør {part}en på nytt</button></div>
          <button class="primary" onClick={next.onClick}>{next.action}</button>
        </div>
      </>
    );
  }

  const i = steps.findIndex((s) => s.key === run.key);
  const step = steps[i]!;
  const after = steps[i + 1];
  const { move } = step;
  const speed = view.speeds[move.id];
  const single = moves.length === 1;
  const now = Date.now();
  const timed = step.sec !== null;
  const ready = run.stage === 'klar';
  /** Øvelsen er ferdig, og appen venter på «Neste». */
  const over = run.stage === 'ferdig';
  const ms = run.endsAt !== null ? Math.max(0, run.endsAt - now) : run.left ?? 0;
  const total = ready ? switchSec * 1000 : (step.sec ?? 1) * 1000;
  const untouched = !over && !running && !ready && timed && run.left === step.sec! * 1000;
  const save = (r: ReturnType<typeof waiting> | null, extra: Partial<Parameters<typeof saveRun>[2]> = {}) => { unlockAudio(); return saveRun(session, view, { run: r, ...extra }); };
  const leave = (status: 'fullført' | 'hoppet over') => save(advance(steps, run, Date.now(), switchSec), { done: step, status });
  const customize = async () => { if (running) await save(pause(run, Date.now())); setPanel('tilpass'); };
  const answer = gearAnswer(move.id, loc.gear);
  /** Spørsmålet om småutstyr vises til jeg svarer eller starter. Svaret kan endres under «Les mer». */
  const asking = !!GEAR[move.id] && !answer && untouched;
  const text = view.note ?? answer?.cue ?? move.cue;
  /** Kort oppvarming i en liten økt. Er kroppen stiv, gir ett trykk den vanlige. */
  const brief = view.part === 'oppvarming' && session.size === 'liten' && !session.fullWarm;
  const others = MOVES.filter((m) => m.kind === move.kind && !moves.includes(m.id) && !(m.gear && bareAt(session.locationId)));
  const nextText = !after ? next.action === 'Avslutt og lagre' ? 'Ferdig' : next.action.replace(/^(Start|Til) /, '') : after.move.id !== move.id ? after.move.name : detail(after);

  return (
    <>
      <main class="resting">
        {header(single ? view.title : `${view.title}, ${moves.indexOf(move.id) + 1} av ${moves.length}`, moves.length, moves.indexOf(move.id), moveDone)}
        <div class={`guide${asking ? ' asking' : ''}${untouched || ready || !timed ? ' before' : ''}`}>
          <h1><Name>{move.name}</Name>{changes?.ids.includes(move.id) && <> <span class="tag">Endret</span></>}</h1>
          {move.en && move.en !== move.name && <p class="en">{move.en}</p>}
          {over ? <p class="side now" role="status">Ferdig</p> : ready ? <p class="side now" role="status">{switchText(steps, i)}</p> : detail(step) && <p class="side">{cap(detail(step))}</p>}
          <p class="cue">{text} <button class="text-link" onClick={() => setPanel('mer')}>Les mer</button></p>
          {move.path && <p class="small soft">Ha alltid noe stødig å gripe i innen rekkevidde. Å ta tak teller ikke mot deg.</p>}
          {asking ? <GearChoice id={move.id} loc={loc} /> : !untouched && <p class="soft body">{over ? 'Ta den tiden du trenger.' : ready ? `${step.rounds > 1 ? `Runde ${step.round} av ${step.rounds}. ` : ''}${running ? 'Starter om' : 'Pause'}` : !timed ? 'I ditt eget tempo' : running ? 'I gang' : 'Pause'}</p>}
          {over ? null : timed ? (
            <>
              <div class={`time${ready ? ' count' : ''}`} role="timer" aria-label={`${Math.ceil(ms / 1000)} sekunder igjen`}>{ready ? Math.ceil(ms / 1000) : clock(Math.ceil(ms / 1000))}</div>
              <div class="meter"><i style={`width:${Math.min(100, (ms / total) * 100)}%`} /></div>
            </>
          ) : <div class="time">{move.reps}<small>{move.unit ?? 'reps'}</small></div>}
          {!asking && <div class="controls">
            <button class="adjust" disabled={i === 0 && !over} onClick={() => { const r = goBack(steps, run, Date.now(), switchSec); void save(r, { reopen: r.key }); }}>{over ? 'Ta den om igjen' : 'Tilbake'}</button>
            {timed && !over && (
              <>
                <button class="adjust" aria-label="15 sekunder kortere" disabled={ms <= 5000} onClick={() => save(adjust(run, -15, Date.now()))}>−15 s</button>
                <button class="adjust" aria-label="15 sekunder lengre" onClick={() => save(adjust(run, 15, Date.now()))}>+15 s</button>
                <button class="adjust" disabled={!running} onClick={() => save(pause(run, Date.now()))}>Pause</button>
              </>
            )}
          </div>}
          {speed !== undefined && (
            <div class="speed" role="group" aria-label="Fart på tredemøllen">
              <button class="step" aria-label="Lavere fart" onClick={() => setSpeed(session.locationId, move.id, stepSpeed(speed, -1))}>−</button>
              <p aria-live="polite"><b>{num(speed)}</b> <span class="muted">km/t</span></p>
              <button class="step" aria-label="Høyere fart" onClick={() => setSpeed(session.locationId, move.id, stepSpeed(speed, 1))}>+</button>
            </div>
          )}
          <ExerciseArt id={move.id} name={move.name} hidden={settings.hideArt} onOpen={() => setPanel('guide')} />
          {move.kind === 'tøy' && <p class="small muted">Det skal stramme, men ikke gjøre vondt. Hopp over et ledd som er hovent, varmt eller verre enn vanlig.</p>}
        </div>
        <div class="stack bottom">
          {undoLine}
          {view.part === 'oppvarming' && session.size === 'liten' && session.fullWarm && <button class="wide" onClick={() => patchSession(session.id, { fullWarm: false, run: null })}>Kort oppvarming i stedet</button>}
        </div>
      </main>
      <div class="foot last close">
        {mini}
        <p class="next-line"><span class="muted">Neste: </span>{cap(nextText)}</p>
        <div class="actions tight">
          {brief ? <button class="plain" onClick={() => patchSession(session.id, { fullWarm: true, run: null })}>Vanlig oppvarming</button> : <button class="plain" onClick={customize}>Tilpass</button>}
          <button class="plain" aria-label={brief ? 'Hopp over oppvarming' : undefined} onClick={onSkipAll}>Hopp over{brief ? '' : ` ${moves.indexOf(move.id) === 0 ? part : 'resten'}`}</button>
        </div>
        {over ? <button class="primary" onClick={() => save(advance(steps, run, Date.now(), switchSec))}>Neste</button> : !timed ? (
          <button class="primary" onClick={() => leave('fullført')}>Ferdig</button>
        ) : running ? <button class="main-button" onClick={() => leave('hoppet over')}>Hopp over steget</button>
          : <button class="primary" onClick={() => save(untouched ? entering(step, Date.now(), switchSec) : resume(run, Date.now()))}>{untouched ? 'Start' : 'Fortsett'}</button>}
      </div>

      {panel === 'tilpass' && (
        <Sheet title={move.name} onClose={() => setPanel(null)}>
          <ul class="list">
            <li><button class="item" onClick={() => setPanel('guide')}><span>Slik gjør du<small>Tegning, forklaring og egne bilder</small></span></button></li>
            {!fixed && !move.path && others.length > 0 && <li><button class="item" onClick={() => setPanel('bytt')}><span>Bytt for godt<small>Velg en annen øvelse i stedet</small></span></button></li>}
            {move.path && <li class="small soft">Balansen kommer fra «Trinn for trinn». Den endres under Program.</li>}
            {!fixed && !move.path && <li><button class="item" disabled={single} onClick={() => change(move.id, null, `${move.name} er fjernet`)}>
              <span>Fjern for godt<small>{single ? 'Den eneste øvelsen her. Du kan hoppe over i stedet.' : 'Den kommer ikke tilbake i senere økter'}</small></span></button></li>}
            {!running && !over && <li><button class="item" onClick={async () => { setPanel(null); await leave('hoppet over'); }}><span>Hopp over bare nå</span></button></li>}
          </ul>
          {view.part === 'toying' && !session.stretch && !fixed && (
            <>
              <h3>Tid per tøyning</h3>
              <div class="chips" role="group" aria-label="Tid per tøyning">
                {[20, 30, 45, 60].map((s) => <button key={s} aria-pressed={s === view.sec} onClick={() => setStretch(session, { sec: s })}>{s} sek</button>)}
              </div>
              {!session.long && !session.size && <><h3>Runder</h3>
              <div class="chips" role="group" aria-label="Runder">
                {[1, 2].map((r) => <button key={r} aria-pressed={r === view.rounds} onClick={() => setStretch(session, { rounds: r })}>{r === 1 ? '1 runde' : `${r} runder`}</button>)}
              </div></>}
            </>
          )}
          {!fixed && <h3>Endringer i {part}en</h3>}
          {fixed ? <p class="soft small">Dette er den korte listen for små økter. Den er alltid lik.</p> : changes ? (
            <>
              <ChangeList changes={changes} place={loc.id} />
              <div class="stick"><button class="wide" onClick={() => setPanel('standard')}>Tilbake til standardlisten</button></div>
            </>
          ) : <p class="soft">Du bruker standardlisten.</p>}
          {!fixed && <p class="small muted">Endringer gjelder alle øktene på dette stedet.</p>}
        </Sheet>
      )}
      {(panel === 'guide' || panel === 'mer') && <GuideSheet exercise={move} place={loc.id} full={panel === 'mer'} onImages={() => setPanel('bilder')} onClose={() => setPanel(null)} />}
      {panel === 'bilder' && <ImageSheet id={move.id} name={move.name} onClose={() => setPanel(null)} />}
      {panel === 'standard' && changes && (
        <Sheet title="Tilbake til standardlisten?" onClose={() => setPanel(null)}>
          <p class="soft">{[...changes.swapped.flatMap((s) => (s.from ? [s.from] : [])), ...changes.removed].join(', ')} kommer tilbake.{changes.swapped.length > 0 ? ` ${changes.swapped.map((s) => s.to).join(', ')} tas ut av listen.` : ''} Det gjelder alle øktene på dette stedet.</p>
          <button class="main-button" onClick={async () => { setPanel(null); setUndo(null); await resetMoves(session, view.part); }}>Bruk standardlisten</button>
          <button class="plain wide" onClick={() => setPanel('tilpass')}>Behold endringene mine</button>
        </Sheet>
      )}
      {panel === 'bytt' && (
        <Sheet title={`Bytt ${lower(move.name)}`} onClose={() => setPanel(null)}>
          <p class="small muted">{READ_HINT}</p>
          <ul class="list">
            {others.map((m) => <li key={m.id}><ReadRow exercise={m} place={loc.id}><button class="pick" aria-label={`Velg ${m.name}`} onClick={() => change(move.id, m.id, `Byttet til ${m.name}`)}>Velg</button></ReadRow></li>)}
          </ul>
        </Sheet>
      )}
    </>
  );
}

/** Raden for en oppvarming eller tøyning jeg bare har navnet på. Et navn som ikke finnes lenger, vises uten ark. */
function MoveRow({ name, place, sub, children }: { name: string; place: string; sub?: ComponentChildren; children?: ComponentChildren }) {
  const m = MOVES.find((x) => x.name === name) ?? EXERCISES.find((x) => x.name === name);
  return m ? <ReadRow exercise={m} place={place} sub={sub}>{children}</ReadRow> : <div class="row between"><span>{name}{sub}</span>{children}</div>;
}

function ChangeList({ changes, place }: { changes: NamedChanges; place: string }) {
  return (
    <ul class="list">
      {changes.swapped.map((s) => <li key={`${s.from}>${s.to}`} ><MoveRow name={s.to} place={place} sub={s.from && <small class="sub">I stedet for {s.from}</small>}><span class="tag">Endret</span></MoveRow></li>)}
      {changes.removed.map((name) => <li key={name} ><MoveRow name={name} place={place}><span class="tag off">Fjernet</span></MoveRow></li>)}
    </ul>
  );
}

/** Stopper klokken når jeg går til en annen del av økten. */
export async function showPart(session: Session, part: NonNullable<Session['part']>): Promise<void> {
  const run = session.run;
  await patchSession(session.id, { part, ...(run?.endsAt && run.part !== part ? { run: { ...pause(run, Date.now()), part: run.part } } : {}) });
}
