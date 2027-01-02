import { useState } from 'preact/hooks';
import { Name } from '../../components/Name';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { goalText } from '../../components/text';
import { minutesOfRows, type todayView } from '../../db/queries';

/** «Bare noen øvelser»: hele økten kan velges fra, og ingenting er huket av på forhånd. */
export function PickSheet({ v, onStart, onClose }: { v: Awaited<ReturnType<typeof todayView>>; onStart: (rows: string[]) => void; onClose: () => void }) {
  const [on, setOn] = useState<string[]>([]);
  const { rows, before } = v.pick, chosen = rows.filter((r) => on.includes(r.template.id));
  return (
    <Sheet title="Hva vil du gjøre?" onClose={onClose}>
      <ul class="list end choices" role="group" aria-label="Øvelser">
        {rows.map((r) => { const id = r.template.id, yes = on.includes(id); return (
          <li key={id}><button class="item" aria-pressed={yes} onClick={() => setOn((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))}><span><Name>{r.exercise.name}</Name><small>{goalText(r.goal, r.exercise.type)}</small></span>{yes && <Icon name="hake" />}</button></li>
        ); })}
      </ul>
      <div class="stick stack">
        <p class="soft" aria-live="polite">{chosen.length ? `${chosen.length} ${chosen.length === 1 ? 'øvelse' : 'øvelser'}, ca. ${minutesOfRows(chosen, before, v.loc.id, v.phase).total} min` : 'Velg én eller flere. Det er en hel økt uansett.'}</p>
        <button class="primary" disabled={!chosen.length} onClick={() => onStart(on)}>Start med {chosen.length === 1 ? 'denne' : 'disse'}</button>
      </div>
    </Sheet>
  );
}
