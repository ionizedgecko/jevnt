import { useState } from 'preact/hooks';
import { READ_HINT, ReadRow } from '../../components/ExerciseArt';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { LadderSheet } from '../../components/LadderSheet';
import { Sheet } from '../../components/Sheet';
import { toPlace, lower } from '../../components/text';
import { chooseEasyWeek, chooseFocus, chooseSwaps, keepGoing, periodReview, type Review, swapOptions, undoChoice } from '../../db/periods';
import { num } from '../../logic/format';
import { type Focus, FOCUS } from '../../logic/periods';
import { sameEverywhere } from '../../logic/place';
import type { Exercise } from '../../types';

const UNIT = { vekt: 'kg', styrke: 'kg', hjelp: 'kg hjelp', reps: 'reps', sekunder: 'sek', meter: 'm' } as const;
const day = (t: number) => new Date(t).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' });
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
type Row = Review['rows'][number];

function changeText(r: Row): string {
  if (!r.change) return 'Gjort én gang';
  const { amount, unit } = r.change;
  if (amount === 0) return 'Uendret';
  if (unit === 'strikk') return amount > 0 ? 'Tyngre strikk' : 'Lettere strikk';
  const good = r.metric === 'hjelp' && unit === 'verdi' ? amount < 0 : amount > 0;
  return `${amount > 0 ? '+' : '−'}${num(Math.abs(amount))} ${unit === 'reps' ? 'reps' : UNIT[r.metric]}${r.metric === 'hjelp' && good ? ', bedre' : ''}`;
}

/** Gjennomgangen av en ferdig periode. Velger jeg ingenting, fortsetter programmet som før. */
export function Gjennomgang({ number }: { number: number }) {
  const v = useLive(() => periodReview(number), [number]);
  const [panel, setPanel] = useState<'bytt' | 'fokus' | 'trinn' | 'lett' | null>(null);
  const [all, setAll] = useState(false);
  if (v === undefined) return <main />;
  if (v === null) return <main><h1>Fant ikke perioden</h1><p class="soft">Den er ikke ferdig, eller øktene er endret.</p><button onClick={() => go('fremgang')}>Til Fremgang</button></main>;
  const { period, extra } = v;
  const done = v.rows.filter((r) => r.times), stuck = done.filter((r) => r.stuck), hurt = v.rows.filter((r) => r.pain);
  const name = (r: Row) => `${r.exercise.name}${v.manyPlaces && !sameEverywhere(r.exercise) ? `, ${r.place.toLowerCase()}` : ''}`;
  const more = [extra.bonus && plural(extra.bonus, 'bonusøkt', 'bonusøkter'), extra.short && plural(extra.short, 'kort økt', 'korte økter'), extra.easy && plural(extra.easy, 'økt i lettere uke', 'økter i lettere uke')].filter(Boolean).join(', ');
  const weeks = Math.max(1, Math.round((period.lastAt - period.from) / (7 * 86_400_000)));
  const close = () => setPanel(null);
  return (
    <>
      <main>
        <button class="plain back" onClick={() => history.back()}><Icon name="venstre" />Tilbake</button>
        <div><h1>Periode {number}</h1><p class="soft body">{day(period.from)} til {day(period.lastAt)}</p></div>
        <section class="stats">
          <div><b>{period.count}</b><span class="muted small">økter</span></div>
          <div><b>{weeks}</b><span class="muted small">{weeks === 1 ? 'uke' : 'uker'}</span></div>
          <div><b>{done.filter((r) => r.change && r.change.amount !== 0 && (r.metric === 'hjelp' && r.change.unit === 'verdi' ? r.change.amount < 0 : r.change.amount > 0)).length}</b><span class="muted small">øvelser frem</span></div>
        </section>
        {more && <p class="small muted">I tillegg: {more}</p>}
        <section class="group">
          <h2>Fremgang</h2>
          <ul class="list end">
            {(all ? done : done.slice(0, 6)).map((r) => (
              <li key={`${r.exercise.id}${r.locationId}`} class="row between"><span>{name(r)}<small class="sub">{r.first === null || r.last === null ? '' : r.times === 1 ? `${num(r.last)} ${UNIT[r.metric]}` : `${num(r.first)} → ${num(r.last)} ${UNIT[r.metric]}`}</small></span><span class="soft right nowrap">{changeText(r)}</span></li>
            ))}
          </ul>
          {!all && done.length > 6 && <button class="plain" onClick={() => setAll(true)}>Vis alle {done.length}</button>}
        </section>
        <section class="group"><h2>Står stille</h2><p class="soft">{stuck.length ? stuck.map(name).join('. ') : 'Ingen øvelser sto stille ved slutten av perioden.'}</p></section>
        <section class="group"><h2>Har gjort vondt</h2>{hurt.length ? <ul class="list end">{hurt.map((r) => <li key={`${r.exercise.id}${r.locationId}`} class="row between"><span>{name(r)}</span><span class="soft right">{plural(r.pain, 'gang', 'ganger')}{r.joints.length ? `, ${r.joints.join(', ')}` : ''}</span></li>)}</ul> : <p class="soft">Ingen øvelser ble markert.</p>}</section>
        {v.open && (
          <section class="group">
            <h2>Hva vil du nå?</h2>
            <p class="soft small">Programmet fortsetter av seg selv. Vektene og historikken beholdes uansett.</p>
            {v.choices.length > 0 && <div class="notice stack"><p><b>Valgt:</b> {v.choices.map((c) => c.text).join('. ')}.</p>{v.canUndo && <button class="plain" onClick={() => undoChoice()}>Angre siste valg</button>}</div>}
            <ul class="list end">
              <li><button class="item" onClick={() => setPanel('bytt')}><span>Bytt øvelser<small>Høyst to. Behold det som virker.</small></span><Icon name="hoyre" small /></button></li>
              <li><button class="item" onClick={() => setPanel('fokus')}><span>Endre fokus<small>Nå: {v.focus}</small></span><Icon name="hoyre" small /></button></li>
              <li><button class="item" onClick={() => setPanel('trinn')}><span>Mer push-ups og pull-ups<small>Velg trinn for {toPlace(v.place)}</small></span><Icon name="hoyre" small /></button></li>
              <li><button class="item" onClick={() => setPanel('lett')}><span>Lettere uke<small>Halvparten av settene og 10 % lavere vekt</small></span><Icon name="hoyre" small /></button></li>
              <li><button class="item" onClick={() => go('claude/_program')}><span>Spør Claude<small>Lag en tekst med «Vurder programmet mitt»</small></span><Icon name="hoyre" small /></button></li>
            </ul>
          </section>
        )}
      </main>
      {v.open && <div class="foot"><button class="primary" onClick={async () => { if (!v.choices.length) await keepGoing(); go('idag', true); }}>{v.choices.length ? 'Ferdig' : 'Fortsett som nå'}</button></div>}
      {panel === 'bytt' && <SwapSheet review={v} onClose={close} />}
      {panel === 'trinn' && <LadderSheet loc={v.place} asChoice onClose={close} />}
      {panel === 'fokus' && <FocusSheet now={v.focus} home={v.place.id !== 'senter'} onClose={close} />}
      {panel === 'lett' && (
        <Sheet title="Lettere uke" onClose={close}>
          <p>De neste {v.weeklyGoal} styrkeøktene får halvparten av settene og 10 % lavere vekt. Etterpå fortsetter du fra den siste vanlige uka.</p>
          <p class="soft small">Øktene teller i ukemålet og flytter A/B-rekken, men ikke i den nye perioden.</p>
          <button class="primary" onClick={async () => { await chooseEasyWeek(); close(); }}>Ta en lettere uke</button>
        </Sheet>
      )}
    </>
  );
}

function FocusSheet({ now, home, onClose }: { now: Focus; home: boolean; onClose: () => void }) {
  return (
    <Sheet title="Fokus i perioden" onClose={onClose}>
      <ul class="list">{FOCUS.map((f) => <li key={f.id}><button class="item" aria-current={f.id === now} onClick={async () => { if (f.id !== now) await chooseFocus(f.id); onClose(); }}><span>{f.name}<small>{f.more}</small></span>{f.id === now && <Icon name="hake" />}</button></li>)}</ul>
      <p class="small muted">Gjelder øvelsene med 6–10 reps. Tyngre styrke brukes ikke på øvelser som er markert med «Gjør vondt».{home ? ' Her er repsmålene tilpasset utstyret ditt, så de endres ikke.' : ' Hjemmeprogrammet beholder målene sine.'}</p>
    </Sheet>
  );
}

const MAX = 2;
function SwapSheet({ review, onClose }: { review: Review; onClose: () => void }) {
  const options = useLive(() => swapOptions(review), [review.place.id]);
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ from: Exercise; to: { id: string; name: string } }[]>([]);
  if (!options) return null;
  const full = picked.length >= MAX;
  return (
    <Sheet title="Bytt øvelser" onClose={onClose}>
      <p class="soft small">Velg høyst to. De som har stått stille eller gjort vondt, står først. Den nye øvelsen starter med sin egen historikk.</p>
      <p class="small muted">{READ_HINT}</p>
      <ul class="list">
        {options.map((o) => {
          const mine = picked.find((p) => p.from.id === o.exercise.id);
          const free = o.options.filter((x) => !picked.some((p) => p.to.id === x.id && p !== mine));
          return (
            <li key={o.exercise.id}>
              <ReadRow exercise={o.exercise} place={review.place.id} sub={mine ? <small class="good">Byttes med {mine.to.name}</small> : o.pain || o.stuck ? <small>{[o.pain ? 'Har gjort vondt' : '', o.stuck ? 'Står stille' : ''].filter(Boolean).join(', ')}</small> : null}>
                <button class="pick" aria-label={`Bytt ${lower(o.exercise.name)}`} aria-expanded={open === o.exercise.id} disabled={full && !mine} onClick={() => setOpen(open === o.exercise.id ? null : o.exercise.id)}>Bytt</button>
              </ReadRow>
              {open === o.exercise.id && (
                <div class="swap-options">
                  {free.length === 0 && <p class="small muted">Alternativet er alt valgt for en annen øvelse.</p>}
                  {free.map((x) => <ReadRow key={x.id} exercise={x} place={review.place.id}><button class="pick" aria-pressed={mine?.to.id === x.id} aria-label={`Velg ${x.name}`} onClick={() => { setPicked([...picked.filter((p) => p.from.id !== o.exercise.id), { from: o.exercise, to: x }]); setOpen(null); }}>{mine?.to.id === x.id ? 'Valgt' : 'Velg'}</button></ReadRow>)}
                  {mine && <button class="plain" onClick={() => { setPicked(picked.filter((p) => p !== mine)); setOpen(null); }}>Behold {o.exercise.name}</button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {options.length === 0 && <p>Det finnes ingen passende alternativer på dette stedet.</p>}
      <div class="stick"><button class="primary" disabled={!picked.length} onClick={async () => { await chooseSwaps(review.place.programId, picked); onClose(); }}>{picked.length === 1 ? 'Bytt én øvelse' : picked.length ? 'Bytt to øvelser' : 'Velg en øvelse'}</button></div>
    </Sheet>
  );
}
