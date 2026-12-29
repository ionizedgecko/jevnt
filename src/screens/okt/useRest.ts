import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '../../components/signal';
import { remaining, shouldSignal } from '../../logic/rest';
import type { Settings } from '../../types';

/** Teller ned mot sluttidspunktet og gir signal én gang. Gir sekunder igjen, eller null uten hvile. */
export function useRest(end: number | null, settings: Pick<Settings, 'sound' | 'vibration'> | undefined): number | null {
  const [left, setLeft] = useState<number | null>(null);
  const signalled = useRef<number | null>(null);
  const prefs = useRef(settings);
  prefs.current = settings;
  useEffect(() => {
    if (end === null) { setLeft(null); return; }
    const tick = () => {
      const now = Date.now();
      setLeft(remaining(end, now));
      if (signalled.current !== end && now >= end) {
        if (shouldSignal(end, now) && prefs.current) signal(prefs.current.sound, prefs.current.vibration);
        signalled.current = end;
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [end]);
  return end === null ? null : left;
}
