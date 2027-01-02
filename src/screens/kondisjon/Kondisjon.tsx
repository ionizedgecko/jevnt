import { useState } from 'preact/hooks';
import { cap, CARDIO_CHOICE, jointList } from '../../components/cardio';
import { ActivityChips } from '../../components/CardioFields';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { PathAsk } from '../../components/PathAsk';
import { lower } from '../../components/text';
import { stepNumber } from '../../logic/paths';
import { cardioView, startCardio } from '../../db/cardio';
import { CARDIO_TYPES } from '../../logic/cardio';
import type { CardioType } from '../../types';

/** Velg økt, aktivitet og tid. Klokken starter ikke før jeg trykker Start på neste skjerm. */
export function Kondisjon() {
  const v = useLive(cardioView, []);
  const [type, setType] = useState<CardioType | null>(null);
  const [activity, setActivity] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [tomorrow, setTomorrow] = useState<boolean | null>(null);
  if (!v) return <main />;
  const { advice } = v;
  const chosen = type ?? advice.suggested;
  const act = activity ?? advice.activity;
  const steady = chosen === 'rolig' || chosen === 'kort', hard = chosen === 'intervaller' || chosen === '4x4';
  const proposed = chosen === 'kort' ? advice.minutes.kort : advice.minutes.rolig;
  const time = minutes ?? proposed;
  const pick = (t: CardioType) => { setType(t); setMinutes(null); setTomorrow(null); };
  const text = (t: CardioType) => (t === 'rolig' ? `${advice.minutes.rolig} min. ${CARDIO_CHOICE.rolig.text}` : t === 'kort' && v.readiness === 'dårlig' ? '10 min helt rolig' : CARDIO_CHOICE[t].text);
  return (
    <>
      <main>
        <button class="plain back" onClick={() => go('idag')}><Icon name="venstre" />I dag</button>
        <div><h1>Kondisjon</h1><p class="soft body">{v.loc.name}. Valgfritt, og teller ikke som styrkeøkt.</p></div>
        {v.readiness === 'dårlig' && <p class="notice">Hvile er et godt valg i dag. Vil du bevege deg, holder 10 minutter helt rolig.</p>}
        {!v.active && v.readiness !== 'dårlig' && v.paths.map((p) => p.ask ? <PathAsk key={p.path.id} now={p} /> : (
          <section key={p.path.id} class="panel" aria-label={p.path.name}>
            <div><h2>{cap(p.step.name)}</h2><p class="soft small">{p.path.name}, {lower(stepNumber(p.path, p.step.key, v.loc))}.{p.path.cardio === 'trapper' ? ' Hold i rekkverket når du trenger det.' : ''}</p></div>
            <button onClick={async () => { await (p.path.cardio === 'gange' ? startCardio(v.loc.id, 'rolig', 'gange', p.step.goal) : startCardio(v.loc.id, 'fri', 'trapper', 0, p.step.key)); go('okt', true); }}>Start {p.path.cardio === 'gange' ? 'turen' : 'trappene'}</button>
          </section>
        ))}
        <ul class="list end choices">
          {CARDIO_TYPES.map((t) => (
            <li key={t}>{advice.locked[t]
              ? <div class="item off"><span>{CARDIO_CHOICE[t].name}<small>{advice.locked[t]}</small></span></div>
              : <button class="item" aria-pressed={t === chosen} onClick={() => pick(t)}><span>{CARDIO_CHOICE[t].name}<small>{text(t)}</small></span>{t === chosen && <Icon name="hake" class="ok" />}</button>}</li>
          ))}
        </ul>
        {hard && (
          <section class="panel" aria-label="Styrke i morgen">
            <p class="body">Skal du trene styrke i morgen?</p>
            <div class="segments" role="group" aria-label="Styrke i morgen"><button aria-pressed={tomorrow === true} onClick={() => setTomorrow(true)}>Ja</button><button aria-pressed={tomorrow === false} onClick={() => setTomorrow(false)}>Nei</button></div>
            {tomorrow && <p class="soft">Da passer en rolig økt bedre, så beina er klare til styrken.</p>}
          </section>
        )}
        <section class="stack">
          <h2>Aktivitet</h2>
          {advice.avoid && <p class="soft">Sist ble det verre i {jointList(advice.avoid.joints)} etter {advice.avoid.activity}. Prøv noe annet i dag{act !== advice.avoid.activity && act ? `, for eksempel ${advice.activity}` : ''}.</p>}
          <ActivityChips key={advice.activity} value={act} onChange={setActivity} />
        </section>
        {steady && (
          <section class="stack">
            <h2>Tid</h2>
            <div class="row between" role="group" aria-label="Tid">
              <button class="step" aria-label="5 minutter kortere" disabled={time <= 5} onClick={() => setMinutes(time - 5)}>−</button>
              <p class="keypad-value" aria-live="polite">{time} <small>min</small></p>
              <button class="step" aria-label="5 minutter lengre" disabled={time >= 120} onClick={() => setMinutes(time + 5)}>+</button>
            </div>
          </section>
        )}
        <p class="small muted">Stopp ved brystsmerter, besvimelse eller uvanlig kraftig tungpust, og søk medisinsk hjelp. Ring 113 ved akutte symptomer.</p>
      </main>
      <div class="foot">
        {v.active ? <button class="primary" onClick={() => go('okt')}>Fortsett økten som pågår</button>
          : hard && tomorrow ? <button class="primary" onClick={() => pick('rolig')}>Velg rolig økt</button>
            : <button class="primary" disabled={!act.trim() || (hard && tomorrow === null)} onClick={async () => { await startCardio(v.loc.id, chosen, act.trim(), time); go('okt', true); }}>Til klokken</button>}
        {hard && tomorrow === null && !v.active && <p class="small muted center">Svar på spørsmålet om styrke i morgen først.</p>}
      </div>
    </>
  );
}
