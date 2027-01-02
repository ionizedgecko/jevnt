import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '../../components/signal';
import { remaining, shouldSignal } from '../../logic/rest';
import type { Settings } from '../../types';

/** Sluttiden det alt er gitt signal for. Felles, så jeg ikke får det to ganger når jeg bytter side. */
let signalled: number | null = null;

/** Teller ned mot sluttidspunktet og gir signal én gang. Gir sekunder igjen, eller null uten hvile. */
export function useRest(end: number | null, settings: Pick<Settings, 'sound' | 'vibration' | 'volume'> | undefined): number | null {
  const [left, setLeft] = useState<number | null>(null);
  const prefs = useRef(settings);
  prefs.current = settings;
  useEffect(() => {
    if (end === null) { setLeft(null); return; }
    const tick = () => {
      const now = Date.now();
      setLeft(remaining(end, now));
      if (signalled !== end && now >= end) {
        if (shouldSignal(end, now) && prefs.current) signal(prefs.current, 'ferdig');
        signalled = end;
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [end]);
  return end === null ? null : left;
}
