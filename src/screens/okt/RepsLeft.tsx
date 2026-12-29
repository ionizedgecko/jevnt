import { useEffect, useRef, useState } from 'preact/hooks';
import { ASK_MS, repsLeftGoal } from '../../logic/repsLeft';
import type { Phase, SetRow } from '../../types';

interface Props { set: SetRow; name: string; phase: Phase; onAnswer: (rir: number | null) => void; onClose: () => void }

/** Valgfritt spørsmål under settene. Forsvinner av seg selv, men ikke mens forklaringen leses. */
export function RepsLeft({ set, name, phase, onAnswer, onClose }: Props) {
  const [help, setHelp] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }); }, [help]);
  useEffect(() => {
    if (help) return;
    const id = setTimeout(() => close.current(), ASK_MS);
    return () => clearTimeout(id);
  }, [help]);
  return (
    <div class="reps-left" ref={box} role="group" aria-label={`Reps igjen, ${name}`}>
      <p><strong>Hvor mange flere reps kunne du klart?</strong> <span class="muted small nowrap">{name}</span></p>
      <div class="row">
        {[0, 1, 2, 3, 4].map((n) => (
          <button key={n} class="grow" aria-pressed={set.rir === n} onClick={() => onAnswer(set.rir === n ? null : n)}>{n === 4 ? '4+' : n}</button>
        ))}
      </div>
      <div class="row between">
        <span class="muted small">{repsLeftGoal(phase)}</span>
        <button class="plain small" aria-expanded={help} onClick={() => setHelp(!help)}>Hva er dette?</button>
      </div>
      {help && <p class="small">Tenk deg at du fortsatte settet til du ikke klarte én rep til med god teknikk. Hvor mange flere hadde det blitt? 0 betyr at det var helt tungt, 4+ at det var lett. Svaret forteller om vekten passer. Det er helt frivillig.</p>}
    </div>
  );
}
