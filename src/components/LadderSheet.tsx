import { useState } from 'preact/hooks';
import { PULL_AFTER, type LadderId } from '../data/ladders';
import { ladderView, otherPlaces, planLines, planStep, removePull, setStepTo } from '../db/periods';
import type { Location } from '../types';
import { READ_HINT, ReadRow } from './ExerciseArt';
import { useLive } from './hooks';
import { Sheet } from './Sheet';
import { atPlace } from './text';

/** Trinnene mot push-ups og pull-ups. Appen sier fra når jeg er klar, men bytter aldri selv. `asChoice` lagrer valget på perioden. */
export function LadderSheet({ loc, asChoice = false, onClose }: { loc: Location; asChoice?: boolean; onClose: () => void }) {
  const v = useLive(() => ladderView(loc), [loc.id]);
  const [pick, setPick] = useState<{ ladder: LadderId; id: string } | null>(null);
  if (!v) return null;
  const lines = pick ? planLines(v, planStep(v, pick.ladder, pick.id)) : [];
  const others = pick ? otherPlaces(v, pick.ladder, pick.id) : [];
  const pull = v.ladders.some((l) => l.id === 'pull');
  const optional = v.workouts.some((w) => PULL_AFTER[w.id]);
  return (
    <Sheet title={pull ? 'Trinn mot push-ups og pull-ups' : 'Trinn mot push-ups'} onClose={onClose}>
      <p class="soft small">Klarer du alle settene med minst 10 reps to økter på rad, uten at det er tungt, er du klar for neste trinn. Noen trinn har lavere mål. Du kan alltid gå tilbake. Push-up-trinnet er felles for alle steder der det er med.</p>
      <p class="small muted">{READ_HINT}</p>
      {v.ladders.map((l) => (
        <section key={l.id} class="stack">
          <h3>{l.name}{l.at < 0 ? ', ikke med i programmet' : ''}</h3>
          <ul class="list">
            {l.steps.map((s, i) => (
              <li key={s.id}><ReadRow exercise={s} place={loc.id} sub={<small>Trinn {i + 1}{l.ready && i === l.at + 1 && <> <span class="tag">Klar for dette</span></>}</small>}>
                {i === l.at ? <span class="tag">Nå</span> : <button class="pick" aria-pressed={pick?.id === s.id} aria-label={`Velg ${s.name}`} onClick={() => setPick(pick?.id === s.id ? null : { ladder: l.id, id: s.id })}>{pick?.id === s.id ? 'Valgt' : 'Velg'}</button>}
              </ReadRow></li>
            ))}
          </ul>
          {l.id === 'pull' && optional && l.at >= 0 && !asChoice && <button class="plain" onClick={() => { setPick(null); void removePull(loc); }}>Ta pull-up-trinnet ut av programmet</button>}
        </section>
      ))}
      {pick && (
        <div class="stick stack">
          {lines.map((t) => <p key={t} class="small">{t}.</p>)}
          {others.length > 0 && <p class="small">Trinnet endres også {others.map(atPlace).join(' og ')}.</p>}
          {lines.length || others.length ? null : <p class="small">Ingenting å endre her.</p>}
          <button class="primary" disabled={!lines.length && !others.length} onClick={async () => { await setStepTo(loc, pick.ladder, pick.id, asChoice); if (asChoice) onClose(); else setPick(null); }}>Bruk dette trinnet</button>
        </div>
      )}
      {pull && <p class="small muted">Stangen må sitte fast og tåle kroppsvekten din. Velg grepet som er best for fingre, håndledd og skuldre.</p>}
    </Sheet>
  );
}
