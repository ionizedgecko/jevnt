import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { cap } from '../../components/cardio';
import { signal, unlockAudio } from '../../components/signal';
import { patchSession } from '../../db/sessions';
import { heldSec, readySec, resumeHold, stopHold, tickHold } from '../../logic/hold';
import type { Exercise, HoldRun, Session, Settings } from '../../types';

/** Et trykk rett etter start er det samme trykket, ikke et ønske om å stoppe. */
const TAP_MS = 800;

/** Hele skjermen er klokken. Et trykk hvor som helst stopper den. */
export function HoldView({ session, run, exercise, settings, next: coming }: { session: Session; run: HoldRun; exercise: Exercise; settings: Pick<Settings, 'sound' | 'vibration' | 'volume'>; next: ComponentChildren }) {
  const [, redraw] = useState(0), opened = useRef(Date.now()), latest = useRef({ run, settings }), busy = useRef(false);
  latest.current = { run, settings };
  const save = async (next: HoldRun | null) => { busy.current = true; try { await patchSession(session.id, { hold: next }); } finally { busy.current = false; } };
  useEffect(() => {
    const step = async () => {
      redraw((n) => n + 1);
      const c = latest.current, change = busy.current ? null : tickHold(c.run, Date.now());
      if (!change) return;
      if (change.signal) signal(c.settings, change.signal === 'mål' && !(c.run.sides && c.run.side === 0) ? 'ferdig' : 'bytte');
      latest.current = { ...c, run: change.run ?? c.run };
      await save(change.run);
    };
    void step();
    const id = setInterval(step, 200);
    document.addEventListener('visibilitychange', step);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', step); };
  }, []);
  const now = Date.now(), ready = readySec(run, now), held = heldSec(run, now), waits = run.stage === 'klar' && run.at === null, side = run.sides ? (run.side ? 'høyre side' : 'venstre side') : null;
  const stop = () => { if (!waits && !busy.current && Date.now() - opened.current > TAP_MS) void save(stopHold(latest.current.run, Date.now())); };
  const title = waits ? `Klar for ${side}?` : run.stage === 'klar' ? (run.side ? `Bytt til ${side}` : 'Gjør deg klar') : held >= run.goal ? 'Målet er nådd' : side ? cap(side) : 'Hold';
  const share = run.stage === 'klar' ? (ready ?? 0) / run.wait : Math.min(1, held / run.goal);
  return (
    <>
      <main class="hold" onClick={stop}>
        <p class="soft body">{exercise.name}</p>
        <h1 aria-live="polite">{title}</h1>
        <div class={`time${run.stage === 'klar' ? ' count' : ''}`} role="timer" aria-label={run.stage === 'klar' ? `${ready ?? 0} sekunder til start` : `${held} sekunder`}>{waits ? '–' : run.stage === 'klar' ? ready : held}</div>
        <div class="meter"><i style={`width:${share * 100}%`} /></div>
        <p class="body">Mål: {run.goal} sekunder{run.sides ? ' per side' : ''}</p>
        <p class="soft">{waits ? `${cap('venstre side')}: ${run.first} sekunder.` : run.stage === 'klar' ? (run.side ? 'Trykk på skjermen hvis du vil stoppe her.' : 'Trykk på skjermen for å avbryte.') : 'Trykk hvor som helst for å stoppe.'}</p>
      </main>
      <div class="foot last">
        {coming}
        {waits && <button class="primary" onClick={() => { unlockAudio(); opened.current = Date.now(); void save(resumeHold(run, Date.now())); }}>Start {side}</button>}
        {waits ? <button class="plain" onClick={() => save(stopHold(run, Date.now()))}>Stopp her</button> : <button class="main-button" onClick={stop}>{run.stage === 'klar' && !run.side ? 'Avbryt' : 'Stopp'}</button>}
      </div>
    </>
  );
}
