import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { cap, progressText, stepHelp, stepName } from '../../components/cardio';
import { signal, unlockAudio } from '../../components/signal';
import { CARDIO_NAME, updateClock } from '../../db/cardio';
import { adjustStep, cardioState, pauseClock, skipStep, startClock } from '../../logic/cardio';
import { clock } from '../../logic/format';
import type { Cardio, Session, Settings } from '../../types';

interface Props {
  session: Session; cardio: Cardio; settings: Pick<Settings, 'sound' | 'vibration' | 'volume'>; header: ComponentChildren; mini: ComponentChildren;
  /** Det som kommer etterpå, og det jeg kan gjøre før tiden er ute. */
  next: { action: string; label: string; onClick: () => void }; quit: { action: string; onClick: () => void };
}
/** Var appen borte lenger enn dette da steget skiftet, gis ikke noe signal i etterkant. */
const LATE_MS = 3000;
const minutes = (sec: number) => (sec % 60 ? `${Math.round(sec)} sek` : `${sec / 60} min`);

/** Klokken for kondisjon. Tiden regnes ut fra når jeg startet, så den stemmer også når skjermen har vært av. */
export function CardioView({ session, cardio, settings, header, mini, next, quit }: Props) {
  const [, redraw] = useState(0);
  const s = cardioState(cardio, Date.now());
  const running = cardio.clock.since !== null;
  const latest = useRef({ cardio, settings });
  latest.current = { cardio, settings };
  useEffect(() => {
    if (!running) return;
    let before = cardioState(latest.current.cardio, Date.now());
    let length = latest.current.cardio.steps, at = Date.now();
    const tick = () => {
      const c = latest.current, time = Date.now(), now = cardioState(c.cardio, time);
      // Skifter jeg steg selv, eller endrer tiden, er det ikke klokken som har gått ut.
      const own = c.cardio.steps !== length;
      if (!own && (now.index !== before.index || now.done !== before.done) && time - at < LATE_MS) signal(c.settings, now.done ? 'ferdig' : 'bytte');
      before = now; length = c.cardio.steps; at = time;
      if (now.done && c.cardio.clock.since !== null) void updateClock(session.id, (x) => ({ clock: pauseClock(x, Date.now()) }));
      redraw((n) => n + 1);
    };
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [running, session.id]);

  const toggle = () => { unlockAudio(); return updateClock(session.id, (c) => ({ clock: c.clock.since === null ? startClock(c.clock, Date.now()) : pauseClock(c, Date.now()) })); };
  const adjust = (sec: number) => updateClock(session.id, (c) => ({ steps: adjustStep(c, Date.now(), sec) }));
  const fresh = s.elapsed === 0 && !running;
  const big = !!s.step && s.step.sec >= 300;
  const unit = big ? 60 : 15, unitText = big ? '1 min' : '15 s', unitLong = big ? '1 minutt' : '15 sekunder';
  const seconds = s.left === null ? Math.floor(s.elapsed / 1000) : Math.ceil(s.left / 1000);
  const title = s.done ? 'Ferdig' : s.step ? stepName(s.step, cardio.type) : cap(cardio.activity);
  const intervals = s.rounds > 0;
  const around = !intervals || !s.step ? null : s.step.kind === 'jobb' ? `Runde ${s.round} av ${s.rounds}` : s.step.kind === 'pause' ? `Runde ${s.round} av ${s.rounds} er gjort` : s.step.kind === 'varm' ? `${s.rounds} runder etterpå` : 'Alle rundene er gjort';
  const nextText = !s.done && s.next ? `${stepName(s.next, cardio.type)}, ${minutes(s.next.sec)}` : next.label;
  return (
    <>
      <main class="resting">
        {header}
        <div class="guide">
          <p class="muted body">{CARDIO_NAME[cardio.type]}{s.step ? `, ${cardio.activity}` : ''}</p>
          <h1 class={s.step?.kind === 'jobb' ? 'good' : ''} aria-live="polite">{title}</h1>
          {around && <p class="soft body"><strong>{around}</strong></p>}
          <p class="soft body">{s.done ? 'Fint jobbet.' : fresh ? 'Klar når du er' : running ? 'I gang' : 'Pause'}</p>
          <div class="time" role="timer" aria-label={s.left === null ? `${seconds} sekunder i gang` : `${seconds} sekunder igjen`}>{clock(seconds)}</div>
          {s.step && <div class="meter"><i style={`width:${Math.min(100, (s.left! / (s.step.sec * 1000)) * 100)}%`} /></div>}
          {s.step && (
            <div class="controls">
              <button class="adjust" aria-label={`${unitLong} kortere`} disabled={s.left! <= 5000} onClick={() => adjust(-unit)}>−{unitText}</button>
              <button class="adjust" aria-label={`${unitLong} lengre`} onClick={() => adjust(unit)}>+{unitText}</button>
              {s.next && <button class="adjust" onClick={() => updateClock(session.id, (c) => ({ steps: skipStep(c, Date.now()) }))}>Neste steg</button>}
            </div>
          )}
          {!s.done && <p class="soft body">{s.step ? stepHelp(s.step, cardio.type) : 'Hold et tempo som kjennes riktig.'}</p>}
        </div>
        <div class="stack bottom">
          {(intervals || !s.step) && <p class="small muted center">{progressText(cardio, Date.now())}{intervals ? ' i alt' : ' i gang'}</p>}
        </div>
      </main>
      <div class="foot last">
        {mini}
        <p class="next-line"><span class="muted">Neste: </span>{nextText}</p>
        {!s.done && <div class="actions"><button class="plain" onClick={quit.onClick}>{quit.action}</button></div>}
        {s.done ? <button class="primary" onClick={next.onClick}>{next.action}</button>
          : running ? <button class="main-button" onClick={toggle}>Pause</button>
            : <button class="primary" onClick={toggle}>{!fresh ? 'Fortsett' : 'Start'}</button>}
      </div>
    </>
  );
}
