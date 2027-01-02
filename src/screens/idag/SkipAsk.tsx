import { useState } from 'preact/hooks';
import { Name } from '../../components/Name';
import { READ_HINT, ReadRow } from '../../components/ExerciseArt';
import { Sheet } from '../../components/Sheet';
import { lower, muscleText } from '../../components/text';
import { EXERCISES } from '../../data/exercises';
import { setSize } from '../../db/sessions';
import { changeInProgram, usePrevious } from '../../db/setup';
import { keepSkipped, type Skip } from '../../db/skips';
import { type SizeChoice, sizeName, smaller } from '../../logic/size';
import type { Exercise, Location } from '../../types';

interface Props { skips: Skip[]; size: SizeChoice; loc: Location; onDone: (text: string, undo: () => Promise<unknown>) => void }

/** Spørsmålet når en øvelse ofte blir stående. Ett spørsmål, også når det gjelder flere øvelser. */
export function SkipAsk({ skips, size, loc, onDone }: Props) {
  const [open, setOpen] = useState(false), less = smaller(size), ids = skips.map((s) => s.exercise.id);
  if (skips.length === 1 && !open) return <One skip={skips[0]!} loc={loc} onDone={onDone} panel />;
  return (
    <>
      <section class="panel" aria-label="Øvelsene i økten">
        <h2>{less ? 'Vil du ha en mindre økt fra nå av?' : 'Vil du endre hvilke øvelser som er med?'}</h2>
        {less && <p class="soft small">«Ja» gir {sizeName(less)} økt. Du kan endre det når som helst.</p>}
        <div class="stack">
          {less && <button onClick={async () => { await setSize(less, false); await keepSkipped(ids); onDone(`${sizeName(less)} økt fra nå av`, () => setSize(size, false)); }}>Ja</button>}
          <button onClick={() => setOpen(true)}>Velg øvelser</button>
          <button onClick={() => keepSkipped(ids)}>Behold</button>
        </div>
      </section>
      {open && (
        <Sheet title="Velg øvelser" onClose={() => setOpen(false)}>
          {skips.map((s) => <One key={s.exercise.id} skip={s} loc={loc} onDone={(t, u) => { onDone(t, u); if (skips.length === 1) setOpen(false); }} />)}
          <button class="wide" onClick={() => setOpen(false)}>Ferdig</button>
        </Sheet>
      )}
    </>
  );
}

function One({ skip: { exercise, to, canRemove }, loc, onDone, panel }: Omit<Props, 'skips' | 'size'> & { skip: Skip; panel?: boolean }) {
  const [swap, setSwap] = useState(false), name = lower(exercise.name);
  const change = async (next: Exercise | null) => { setSwap(false); await changeInProgram(loc.programId, exercise.id, next?.id ?? null); onDone(next ? `${exercise.name} er byttet med ${lower(next.name)}` : `${exercise.name} er tatt ut`, usePrevious); };
  const list = to.map((id) => EXERCISES.find((e) => e.id === id) as unknown as Exercise);
  return (
    <>
      <section class={panel ? 'panel' : 'stack'} aria-label={exercise.name}>
        <div><h2><Name>{exercise.name}</Name></h2><p class="soft small">Vil du bytte den, ta den ut eller beholde den?</p></div>
        <div class="row">
          {list.length > 0 && <button class="grow" aria-label={`Bytt ${name}`} onClick={() => setSwap(true)}>Bytt</button>}
          {canRemove && <button class="grow" aria-label={`Ta ut ${name}`} onClick={() => change(null)}>Ta ut</button>}
          <button class="grow" aria-label={`Behold ${name}`} onClick={() => keepSkipped([exercise.id])}>Behold</button>
        </div>
      </section>
      {swap && (
        <Sheet title={`Bytt ${name}`} onClose={() => setSwap(false)}>
          <p class="small muted">{READ_HINT} Byttet gjelder programmet fra nå av.</p>
          <ul class="list">{list.map((e) => <li key={e.id}><ReadRow exercise={e} place={loc.id} sub={<small>{muscleText(e)}</small>}><button class="pick" aria-label={`Velg ${e.name}`} onClick={() => change(e)}>Velg</button></ReadRow></li>)}</ul>
        </Sheet>
      )}
    </>
  );
}
