import { useState } from 'preact/hooks';
import { CARDIO_CHOICE } from '../../components/cardio';
import { ActivityChips, CardioFields } from '../../components/CardioFields';
import { go } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { NoteField } from '../../components/NoteField';
import { patchCardio } from '../../db/cardio';
import { saveDraft, setTime } from '../../db/edit';
import { patchSession } from '../../db/sessions';
import { CARDIO_TYPES } from '../../logic/cardio';
import type { Cardio, Session } from '../../types';
import { DeleteSheet } from './DeleteSheet';
import { readWhen, TimeFields, whenOf, type When } from './TimeFields';

/** Rett en kondisjonsøkt, eller fyll inn en jeg gjorde tidligere. Hver endring lagres med en gang. */
export function RettKondisjon({ session: s, cardio: c, place }: { session: Session; cardio: Cardio; place: string }) {
  const draft = s.status === 'utkast';
  const [when, setWhen] = useState<When>(() => ({ ...whenOf(s.startedAt, null), minutes: c.minutes === null ? '' : String(c.minutes) }));
  const [remove, setRemove] = useState(false);
  const read = (w: When) => { const at = readWhen(w, Date.now()); return 'error' in at || at.end !== null ? at : { error: 'Fyll inn hvor mange minutter det tok.' }; };
  const at = read(when);
  const patch = (p: Partial<Cardio>) => patchCardio(s.id, p, true);
  const change = async (w: When) => {
    setWhen(w);
    const t = read(w);
    if ('error' in t || t.end === null) return;
    await patch({ minutes: Math.round((t.end - t.start) / 60_000) });
    await setTime(s.id, t.start, t.end, null);
  };
  const ready = !('error' in at) && !!c.activity.trim();
  return (
    <>
      <main>
        <button class="plain back" onClick={() => (draft ? go('fremgang', true) : history.back())}><Icon name="venstre" />{draft ? 'Fremgang' : 'Tilbake'}</button>
        <div>
          <h1>{draft ? 'Kondisjon' : `Rett ${s.name}`}{!draft && s.editedAt && <> <span class="tag">Endret</span></>}</h1>
          <p class="soft body">{place}</p>
        </div>
        {draft && <p class="notice">Økten er et utkast. Den vises ikke i grafene før du trykker «Lagre økten».</p>}
        <TimeFields value={when} onChange={change} required />
        {'error' in at && <p class="warn small" role="alert">{at.error}</p>}
        <section class="stack">
          <h2>Økt</h2>
          <div class="chips" role="group" aria-label="Økt">{CARDIO_TYPES.map((t) => <button key={t} aria-pressed={c.type === t} onClick={() => patch({ type: t })}>{CARDIO_CHOICE[t].name}</button>)}</div>
        </section>
        <section class="stack">
          <h2>Aktivitet</h2>
          <ActivityChips value={c.activity} onChange={(activity) => patch({ activity })} />
        </section>
        <CardioFields cardio={c} onChange={patch} />
        <NoteField label="Notat" rows={2} value={s.note} onSave={(note) => note !== s.note && patchSession(s.id, { note, ...(draft ? {} : { editedAt: Date.now() }) })} />
        <button class="plain warn apart" onClick={() => setRemove(true)}>{draft ? 'Slett utkastet' : 'Slett økten'}</button>
      </main>
      <div class="foot">
        {draft ? <button class="primary" disabled={!ready} onClick={async () => { await saveDraft(s.id, true, null); go(`historikk/${s.id}`, true); }}>Lagre økten</button>
          : <button class="primary" disabled={!ready} onClick={() => history.back()}>Ferdig</button>}
        <p class="small muted center">{c.activity.trim() ? 'Endringene lagres mens du gjør dem.' : 'Skriv inn aktiviteten først.'}</p>
      </div>
      {remove && <DeleteSheet session={s} onClose={() => setRemove(false)} />}
    </>
  );
}
