import { useState } from 'preact/hooks';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import type { todayView } from '../../db/queries';
import { setSize } from '../../db/sessions';
import { type SizeChoice, SIZES } from '../../logic/size';

/** «Hvor stor økt?» Bare i dag er valgt på forhånd, så ingenting endres for godt uten at jeg velger det. */
export function SizeSheet({ v, onLong, onClose }: { v: Awaited<ReturnType<typeof todayView>>; onLong: () => void; onClose: () => void }) {
  const [size, pick] = useState<SizeChoice | null>(v.size === 'lang' ? null : v.size), [today, setToday] = useState(true);
  const long = v.long.find((l) => l.workout.id === v.next.workout.id)!;
  return (
    <Sheet title="Hvor stor økt?" onClose={onClose}>
      <ul class="list end choices" role="group" aria-label="Størrelse">
        {SIZES.map((s) => { const w = v.sizes.find((x) => x.size === s.id)!; return (
          <li key={s.id}><button class="item" aria-pressed={size === s.id} onClick={() => pick(s.id)}><span>{s.name}<small>{w.rows.length} øvelser, ca. {w.minutes.total} min</small></span>{size === s.id && <Icon name="hake" />}</button></li>
        ); })}
        <li><button class="item" aria-pressed={size === null} onClick={onLong}><span>Lang<small>{long.stop ? 'Kan ikke velges i dag. Trykk for å se hvorfor.' : `Full med to øvelser til, ca. ${long.minutes.total} min. Bare i dag.`}</small></span><Icon name="hoyre" small /></button></li>
      </ul>
      {size === 'liten' && v.settings.profile?.focus && <p class="small soft">Ekstra fokus på {v.settings.profile.focus} er bare med i Middels og Full.</p>}
      <h3>Gjelder</h3>
      <div class="segments" role="group" aria-label="Gjelder"><button aria-pressed={today} onClick={() => setToday(true)}>Bare i dag</button><button aria-pressed={!today} onClick={() => setToday(false)}>Fra nå av</button></div>
      <p class="small muted">{today ? 'I morgen er størrelsen som før.' : 'Gjelder alle stedene. Programmet, vektene og historikken beholdes.'}</p>
      <button class="primary" disabled={size === null} onClick={async () => { await setSize(size!, today); onClose(); }}>Bruk</button>
    </Sheet>
  );
}
