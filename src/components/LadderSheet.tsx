import { useState } from 'preact/hooks';
import { PULL_AFTER, type LadderId } from '../data/ladders';
import { ladderView, planLines, planStep, removePull, setStepTo } from '../db/periods';
import type { Location } from '../types';
import { useLive } from './hooks';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

/** Trinnene mot push-ups og pull-ups. Appen sier fra når jeg er klar, men bytter aldri selv. `asChoice` lagrer valget på perioden. */
export function LadderSheet({ loc, asChoice = false, onClose }: { loc: Location; asChoice?: boolean; onClose: () => void }) {
  const v = useLive(() => ladderView(loc), [loc.id]);
  const [pick, setPick] = useState<{ ladder: LadderId; id: string } | null>(null);
  if (!v) return null;
  const lines = pick ? planLines(v, planStep(v, pick.ladder, pick.id)) : [];
  const optional = v.workouts.some((w) => PULL_AFTER[w.id]);
  return (
    <Sheet title="Trinn mot push-ups og pull-ups" onClose={onClose}>
      <p class="soft small">Klarer du alle settene med minst 10 reps to økter på rad, uten at det er tungt, er du klar for neste trinn. Noen trinn har lavere mål. Du kan alltid gå tilbake.</p>
      {v.ladders.map((l) => (
        <section key={l.id} class="stack">
          <h3>{l.name}{l.at < 0 ? ', ikke med i programmet' : ''}</h3>
          <ul class="list choices">
            {l.steps.map((s, i) => (
              <li key={s.id}><button class="item" aria-pressed={pick ? pick.ladder === l.id && pick.id === s.id : i === l.at} onClick={() => setPick(i === l.at ? null : { ladder: l.id, id: s.id })}>
                <span>{i + 1}. {s.name}</span>{i === l.at && <span class="tag">Nå</span>}{l.ready && i === l.at + 1 && <span class="tag">Klar for dette</span>}{pick?.id === s.id && <Icon name="hake" small />}
              </button></li>
            ))}
          </ul>
          {l.id === 'pull' && optional && l.at >= 0 && !asChoice && <button class="plain" onClick={() => { setPick(null); void removePull(loc); }}>Ta pull-up-trinnet ut av programmet</button>}
        </section>
      ))}
      {pick && (
        <div class="stick stack">
          {lines.length ? lines.map((t) => <p key={t} class="small">{t}.</p>) : <p class="small">Ingenting å endre her.</p>}
          <button class="primary" disabled={!lines.length} onClick={async () => { await setStepTo(loc, pick.ladder, pick.id, asChoice); if (asChoice) onClose(); else setPick(null); }}>Bruk dette trinnet</button>
        </div>
      )}
      <p class="small muted">Stangen må sitte fast og tåle kroppsvekten din. Velg grepet som er best for fingre, håndledd og skuldre.</p>
    </Sheet>
  );
}
