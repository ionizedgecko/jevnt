import { useEffect, useRef, useState } from 'preact/hooks';
import { ASK_MS, FEELS, feelOf, feelText, type Stop } from '../../logic/feel';
import type { ExerciseType, Feel, Phase, SetRow } from '../../types';

interface Props {
  set: SetRow; title: string; phase: Phase; type: ExerciseType; max: number;
  stop?: Stop;
  onAnswer: (feel: Feel | null) => void;
  /** Kalles når spørsmålet har stått ubesvart en stund. Mangler når jeg har åpnet det selv. */
  onExpire?: () => void;
  /** Hvorfor svaret er ekstra viktig nå. */
  note?: string;
}

export function FeelQuestion({ set, title, phase, type, max, stop, onAnswer, onExpire, note }: Props) {
  const [help, setHelp] = useState(false);
  const feel = feelOf(set);
  const expire = useRef(onExpire);
  expire.current = onExpire;
  useEffect(() => {
    if (help || feel) return;
    const id = setTimeout(() => expire.current?.(), ASK_MS);
    return () => clearTimeout(id);
  }, [help, feel]);
  return (
    <div class="stack" role="group" aria-label={title}>
      <div class="row between wrap">
        <h2>{title}</h2>
        <button class="plain small" style="padding:0" aria-expanded={help} onClick={() => setHelp(!help)}>Hva er dette?</button>
      </div>
      <div class="feels">
        {FEELS.map((f) => (
          <button key={f.id} aria-pressed={feel === f.id} onClick={() => onAnswer(feel === f.id ? null : f.id)}><span>{f.name}<small>{f.more}</small></span></button>
        ))}
      </div>
      <p class="soft small" role="status">{feel ? feelText(feel, phase, type, max, stop) : note ?? ''}</p>
      {help && <p class="small soft">Tallene er hvor mange flere reps du kunne klart med god teknikk før du måtte stoppe. Svaret viser om vekten passer. Det er helt frivillig.</p>}
    </div>
  );
}
