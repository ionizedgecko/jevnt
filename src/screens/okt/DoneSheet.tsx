import { useState } from 'preact/hooks';
import { READ_HINT, ReadRow } from '../../components/ExerciseArt';
import { Sheet } from '../../components/Sheet';
import { goalText } from '../../components/text';
import { namesText } from '../../logic/size';
import { goalFor } from '../../logic/plan';
import type { Exercise, Phase, TemplateExercise } from '../../types';

interface Props { names: string[]; more: { exercise: Exercise; template: TemplateExercise }[]; phase: Phase; stretch: number | null; onFinish: () => void; onAdd: (t: TemplateExercise) => void; onStretch: () => void; onClose: () => void }

/** Etter en liten økt. Økten er hel som den er, og resten er bare hvis jeg har lyst. */
export function DoneSheet({ names, more, phase, stretch, onFinish, onAdd, onStretch, onClose }: Props) {
  const [adding, setAdding] = useState(false);
  if (adding) {
    return (
      <Sheet title="Ta én til" onClose={() => setAdding(false)}>
        <p class="small muted">{READ_HINT}</p>
        <ul class="list">{more.map(({ exercise: e, template: t }) => <li key={t.id}><ReadRow exercise={e} sub={<small>{goalText(goalFor(t, phase), e.type)}</small>}><button class="pick" aria-label={`Velg ${e.name}`} onClick={() => onAdd(t)}>Velg</button></ReadRow></li>)}</ul>
        <button class="wide" onClick={() => setAdding(false)}>Tilbake</button>
      </Sheet>
    );
  }
  return (
    <Sheet title="Ferdig" onClose={onClose}>
      <p>{namesText(names)} er gjort.</p>
      {more.length > 0 && <p class="soft">Vil du ta én til?</p>}
      <button class="primary" onClick={onFinish}>Ferdig</button>
      {more.length > 0 && <button class="wide" onClick={() => setAdding(true)}>Ta én til</button>}
      {stretch !== null && <button class="plain wide" onClick={onStretch}>Litt tøying, ca. {Math.max(1, stretch)} min</button>}
    </Sheet>
  );
}
