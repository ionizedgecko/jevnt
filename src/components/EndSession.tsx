import { useState } from 'preact/hooks';
import { discardSession, finishSession, type SessionProgress } from '../db/sessions';
import { cardioState, hasCardio } from '../logic/cardio';
import { endChoice } from '../logic/plan';
import { progressText } from './cardio';
import { go } from './hooks';
import { Sheet } from './Sheet';

const lower = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/** Avslutning av økten. Brukes fra «I dag» og fra selve økten, så valgene alltid er de samme. Ingenting endres før jeg har valgt. */
export function useEndSession(p: SessionProgress | undefined) {
  const [panel, setPanel] = useState<'avslutt' | 'forkast' | null>(null);
  if (!p) return { finish: () => {}, discard: () => {}, sheet: null };
  const { session, strength, done, total, sets, moves } = p;
  const { cardio } = session, only = session.kind === 'kondisjon';
  // Klokken går uten at skjermen tegnes på nytt, så kondisjonen måles i det øyeblikket jeg trykker.
  const read = () => {
    const now = Date.now(), moved = !!cardio && hasCardio(cardio, now), anything = sets > 0 || moves > 0 || moved;
    return { now, moved, anything, choice: endChoice({ ...p, anything }), early: only && !!cardio && cardio.steps.length > 0 && !cardioState(cardio, now).done };
  };
  const { now, moved, choice } = read();
  const what = strength || only ? 'økten' : 'tøyingen';
  const save = async (counts: boolean) => { await finishSession(session.id, counts); go(`oppsummering/${session.id}`, true); };
  const remove = async () => { setPanel(null); await discardSession(session.id); go('idag', true); };
  const finish = () => { const { choice, early } = read(); return (choice === 'tøying' && !early) || (choice === 'teller' && done >= total) ? void save(true) : setPanel('avslutt'); };
  const discard = () => (read().anything ? setPanel('forkast') : void remove());
  const close = () => setPanel(null);
  const lost = [sets > 0 && many(sets, 'sett', 'sett'), moves > 0 && many(moves, 'øvelse', 'øvelser') + (strength ? ' fra oppvarming og tøying' : ''), moved && `${progressText(cardio!, now)} kondisjon`].filter(Boolean).join(' og ');
  const keep = <button class="plain wide" onClick={close}>Fortsett {what}</button>;
  const noCount = <button class="main-button" onClick={() => save(false)}>Lagre uten å telle</button>;
  const noCountText = 'Uten å telle endres ikke ukemålet, A/B-rekken eller perioden. Settene er fortsatt med i historikken.';

  const sheet = panel === 'avslutt' ? (
    <Sheet title={choice === 'ingenting' ? 'Ingenting å lagre' : 'Avslutte økten?'} onClose={close}>
      {choice === 'ingenting' && <><p class="soft">Du har ikke fullført noe ennå. Vil du forkaste {what}?</p><button class="main-button warn" onClick={remove}>Forkast {what}</button></>}
      {choice === 'tøying' && cardio && <><p class="soft">{progressText(cardio, now)} er gjort. Det er helt greit å stoppe her.</p><button class="primary" onClick={() => save(true)}>Avslutt og lagre</button></>}
      {choice === 'teller' && <><p class="soft">{done} av {total} arbeidssett er gjort. Det er helt greit å stoppe her, og økten teller.</p><button class="primary" onClick={() => save(true)}>Avslutt og lagre</button></>}
      {choice === 'velg' && (
        <>
          <p class="soft">{done} av {total} arbeidssett er gjort. Skal økten telle?</p>
          <button class="main-button" onClick={() => save(true)}>Tell som {session.workoutId ? lower(session.name) : 'styrkeøkt'}</button>
          {noCount}
          <p class="small muted">{noCountText}</p>
        </>
      )}
      {choice === 'uten' && <><p class="soft">Ingen arbeidssett er gjort, så økten lagres uten å telle.</p>{noCount}<p class="small muted">{noCountText}</p></>}
      {keep}
    </Sheet>
  ) : panel === 'forkast' ? (
    <Sheet title={`Forkaste ${what}?`} onClose={close}>
      <p class="soft">{lost} slettes. Du kan angre i 10 sekunder etterpå.</p>
      <button class="main-button warn" onClick={remove}>Forkast {strength && sets > 0 ? many(sets, 'sett', 'sett') : what}</button>
      {keep}
    </Sheet>
  ) : null;
  return { finish, discard, sheet };
}
