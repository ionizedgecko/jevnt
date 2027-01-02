import { useEffect, useState } from 'preact/hooks';
import { Name } from '../../components/Name';
import { READ_HINT, ReadRow } from '../../components/ExerciseArt';
import { useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { lower } from '../../components/text';
import { gearView, swapForGear } from '../../db/setup';
import { type GearChange, gearChanges, takenBy } from '../../logic/gear';
import type { Location } from '../../types';

const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} og ${l.at(-1)}` : l[0] ?? '');

/** Hva det nye utstyret betyr for programmet hjemme. Jeg velger per øvelse, og ingenting byttes av seg selv. */
export function Bytte({ before, show }: { before: Location; show?: string }) {
  const v = useLive(gearView, []);
  const [picks, setPicks] = useState<Record<string, string>>({});
  useEffect(() => { if (show && v) document.getElementById(`bytt-${show}`)?.scrollIntoView({ block: 'start' }); }, [show, !v]);
  if (!v) return <main />;
  const changes = gearChanges(v.rows, before, v.loc, v.answers), lost = changes.filter((c) => c.kind === 'mangler'), gained = changes.filter((c) => c.kind === 'mulig');
  const count = changes.filter((c) => picks[c.key]).length, ready = lost.filter((c) => c.to.length);
  const pick = (c: GearChange, id: string | null) => { const { [c.key]: _old, ...rest } = picks; setPicks(id ? { ...rest, [c.key]: id } : rest); };
  const block = (c: GearChange) => {
    const e = v.exercises.get(c.from)!, mine = picks[c.key];
    return (
      <section key={c.key} id={`bytt-${c.from}`} class="group gear-change" aria-label={e.name}>
        <div><h3><Name>{e.name}</Name></h3><p class="small muted">{list(c.workouts.map((w) => v.workouts.get(w) ?? ''))}. {c.kind === 'mangler' ? 'Kan ikke gjøres med utstyret du har nå.' : `Du kan bytte til ${list(c.to.map((id) => lower(v.exercises.get(id)?.name ?? '')))}.`}</p></div>
        {c.to.length === 0 && <p class="soft small">Ingen annen øvelse for samme del av kroppen passer. Hopp over den i økten.</p>}
        <ul class="list end">
          {c.to.map((id, n) => { const x = v.exercises.get(id)!, on = mine === id, taken = !on && takenBy(changes, picks, c, id); return (
            <li key={id}><ReadRow exercise={x} place="hjemme" sub={taken ? <small>Alt valgt for en annen øvelse i økten</small> : c.kind === 'mangler' && n === 0 && c.to.length > 1 ? <small>Ligner mest</small> : null}>
              <button class="pick" aria-pressed={on} disabled={taken} aria-label={`Bytt ${lower(e.name)} med ${lower(x.name)}`} onClick={() => pick(c, on ? null : id)}>{on ? <><Icon name="hake" small />Valgt</> : 'Velg'}</button>
            </ReadRow></li>
          ); })}
        </ul>
        {c.to.length > 0 && <button class="plain" aria-pressed={!mine} aria-label={`Ikke nå, behold ${lower(e.name)}`} onClick={() => pick(c, null)}>{!mine && <Icon name="hake" small />}{mine ? 'Ikke nå' : 'Ikke nå: øvelsen blir stående'}</button>}
      </section>
    );
  };
  return (
    <>
      <main>
        <button class="plain back" onClick={() => history.back()}><Icon name="venstre" />Tilbake</button>
        <div><h1>Øvelser og utstyr</h1><p class="soft body">{show ? '' : 'Utstyret er lagret. '}Velg øvelsene du vil bytte i hjemmeprogrammet. Ingenting byttes av seg selv.</p></div>
        {v.main === 'uten' && <p class="notice">Du trener nå uten utstyr. Disse valgene gjelder programmet hjemme, og stedet bytter du på «I dag».</p>}
        {changes.length === 0 && <p class="soft">Alle øvelsene passer til utstyret ditt.</p>}
        {changes.length > 0 && <p class="small muted">{READ_HINT}</p>}
        {lost.length > 0 && <><h2>Mangler utstyr</h2>
          {ready.length > 1 && <button class="wide" onClick={() => setPicks({ ...picks, ...Object.fromEntries(ready.map((c) => [c.key, c.to[0]!])) })}>Velg det første forslaget for alle</button>}
          {lost.map(block)}</>}
        {gained.length > 0 && <><h2>Nye muligheter</h2>{gained.map(block)}</>}
        {changes.length > 0 && <p class="small muted">En økt som pågår, endres ikke. Historikken til de gamle øvelsene beholdes. Angrer du, henter du tilbake øvelsene med «Forrige program» under Mer.</p>}
      </main>
      <div class="foot">
        <button class={count ? 'primary' : 'main-button'} onClick={async () => { if (count) await swapForGear(changes, picks); history.back(); }}>{count ? `Bytt ${count === 1 ? 'én øvelse' : `${count} øvelser`}` : changes.length ? 'Ikke nå' : 'Ferdig'}</button>
      </div>
    </>
  );
}
