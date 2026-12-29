import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '../../components/signal';
import { patchSession } from '../../db/sessions';
import { clock } from '../../logic/format';
import { adjustRest, remaining, shouldSignal } from '../../logic/rest';
import type { Session, Settings } from '../../types';

export function RestBar({ session, settings }: { session: Session; settings: Settings }) {
  const [now, setNow] = useState(Date.now());
  const signalled = useRef<number | null>(null);
  const end = session.restEndsAt;
  useEffect(() => {
    if (end === null) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (signalled.current !== end && t >= end) {
        if (shouldSignal(end, t)) signal(settings.sound, settings.vibration);
        signalled.current = end;
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [end, settings.sound, settings.vibration]);
  if (end === null || now - end > 60_000) return null;
  const left = remaining(end, now);
  const change = (s: number) => patchSession(session.id, { restEndsAt: adjustRest(end, Date.now(), s) });
  if (left === 0) return <div class="rest done" role="status">Pausen er over. Klar for neste sett.</div>;
  return (
    <div class="rest" role="timer" aria-label="Hvile">
      <button aria-label="15 sekunder kortere" onClick={() => change(-15)}>−15</button>
      <strong>{clock(left)}</strong>
      <button aria-label="15 sekunder lengre" onClick={() => change(15)}>+15</button>
      <button onClick={() => patchSession(session.id, { restEndsAt: null })}>Hopp over</button>
    </div>
  );
}
