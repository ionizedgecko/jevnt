import { useEffect, useState } from 'preact/hooks';
import { clock } from '../logic/format';
import { REST_MAX, REST_MIN, stepRest } from '../logic/rest';

/** Hviletiden for én øvelse, i steg på 15 sekunder. */
export function RestTime({ value: saved, standard, onChange }: { value: number; standard: number; onChange: (sec: number, standard: boolean) => void }) {
  // Raske trykk bygger på det siste jeg valgte, også før det er lagret.
  const [chosen, setChosen] = useState<number | null>(null);
  const value = chosen ?? saved;
  useEffect(() => { if (saved === chosen) setChosen(null); }, [saved, chosen]);
  const set = (sec: number) => { setChosen(sec); onChange(sec, sec === standard); };
  return (
    <div class="stack" role="group" aria-label="Hviletid">
      <div class="row between">
        <button class="step" aria-label="15 sekunder kortere hvile" disabled={value <= REST_MIN} onClick={() => set(stepRest(value, -1))}>−</button>
        <p class="keypad-value" aria-live="polite">{clock(value)} <small>min</small></p>
        <button class="step" aria-label="15 sekunder lengre hvile" disabled={value >= REST_MAX} onClick={() => set(stepRest(value, 1))}>+</button>
      </div>
      {value === standard ? <p class="muted small center">Standard for øvelsen</p>
        : <button class="plain" onClick={() => set(standard)}>Tilbake til standard, {clock(standard)}</button>}
    </div>
  );
}
