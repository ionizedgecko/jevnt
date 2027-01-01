import { Icon } from '../../components/Icon';
import { cap, cardioFacts, CARDIO_CHOICE, jointList } from '../../components/cardio';
import { recordText, setsText, setText } from '../../components/text';
import { type Collected, type Entry, type Private, PRIVATE, remarksOf, totalsOf } from '../../logic/export';
import { exerciseFeel } from '../../logic/feel';
import { kgUnit } from '../../logic/names';
import type { Exercise, SetRow } from '../../types';

const day = (t: number) => new Date(t).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' });
const whole = (n: number) => n.toLocaleString('nb-NO', { maximumFractionDigits: 0 });
/** Sier hva tallet gjelder når det ikke bare er kg. */
const unit = (e: Exercise, text: string) => { const u = kgUnit(e); return u === 'kg' ? text : text.replace(/kg/g, u); };

/** I smale kolonner skal linjen kunne deles mellom ordene, aldri midt i et tall. */
const narrow = (e: Exercise, s: SetRow) => unit(e, setText(s, e)).replace(/\u00a0/g, ' ');

interface Props { data: Collected; from: number; to: number; include: ReadonlySet<Private>; onClose: () => void }

export function Rapport({ data, from, to, include, onClose }: Props) {
  const t = totalsOf(data), left = PRIVATE.filter((p) => !include.has(p)), { entries } = data;
  const cardio = entries.filter((e) => e.session.cardio);
  const facts = [['Styrkeøkter', whole(t.strength)], ['Arbeidssett', whole(t.work)], ['Løftet vekt', `${whole(t.kg)} kg`], ['Tid på styrke og tøying', `${whole(t.minutes)} min`], ['Kondisjon', t.cardio ? `${t.cardio} ${t.cardio === 1 ? 'gang' : 'ganger'}, ${whole(t.cardioMinutes)} min` : 'Ingen'], ...(t.stretch ? [['Økter med bare tøying', whole(t.stretch)]] : [])];
  return (
    <>
      <main class="report">
        <button class="plain back no-print" onClick={onClose}><Icon name="venstre" />Eksport</button>
        <div>
          <h1>Treningsrapport</h1>
          <p class="soft">{day(from || entries[0]!.session.startedAt)} til {day(to)}. Laget {day(Date.now())} med Jevnt, en treningsdagbok.</p>
          {left.length > 0 && <p class="small muted">Ikke tatt med: {left.length > 1 ? `${left.slice(0, -1).join(', ')} og ${left.at(-1)}` : left[0]}.</p>}
        </div>
        <section><h2>Kort oppsummert</h2><table><tbody>{facts.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table>
          <p class="small muted">Løftet vekt er kg ganger reps, uten oppvarmingssett. To manualer og øvelser per side teller dobbelt. Farmer's carry, assistert pull-up og øvelser uten vekt er ikke med.</p>
        </section>
        {data.development.length > 0 && (
          <section>
            <h2>Øvelsene</h2>
            <p class="small muted">Beste sett i den første og den siste økten. Ved assistert pull-up er mindre hjelp bedre.</p>
            <table class="wide-name">
              <thead><tr><th>Øvelse</th><th>Økter</th><th>Først</th><th>Sist</th></tr></thead>
              <tbody>{data.development.map((x) => <tr key={x.exercise.id}><th scope="row">{x.exercise.name}</th><td>{x.times}</td><td>{narrow(x.exercise, x.first)}</td><td>{x.times > 1 ? narrow(x.exercise, x.last) : '–'}</td></tr>)}</tbody>
            </table>
          </section>
        )}
        <section>
          <h2>Rekorder</h2>
          {data.top.length ? (
            <>
              <p class="small muted">Det beste til og med {day(to)}. CSV-filen har alle rekordene.</p>
              <table class="records">
                <thead><tr><th>Dato</th><th>Øvelse</th><th>Rekord</th></tr></thead>
                <tbody>{data.top.map(({ exercise, best, first }) => { const x = recordText(exercise, best, best.value); return <tr key={exercise.id}><td>{day(best.at)}</td><th scope="row">{exercise.name}<small>{x.label}{first && ', utgangspunkt'}</small></th><td>{x.value}</td></tr>; })}</tbody>
              </table>
            </>
          ) : <p class="soft">Ingen styrkeøvelser i denne tiden.</p>}
        </section>
        {cardio.length > 0 && (
          <section>
            <h2>Kondisjon</h2>
            <table>
              <thead><tr><th>Dato</th><th>Økt</th><th>Min</th></tr></thead>
              <tbody>{cardio.map(({ session: s }) => { const c = s.cardio!; return <tr key={s.id}><td>{day(s.startedAt)}</td><td>{CARDIO_CHOICE[c.type].name}. {cardioFacts(c)}{c.effort !== null && `, anstrengelse ${c.effort} av 10`}{include.has('vondt') && c.worse?.length ? <small>Verre etterpå: {jointList(c.worse)}</small> : null}{include.has('notater') && s.kind === 'kondisjon' && s.note.trim() && <small>Notat: {s.note}</small>}</td><td>{c.minutes ?? '–'}</td></tr>; })}</tbody>
            </table>
          </section>
        )}
        <section>
          <h2>Øktene</h2>
          {entries.filter((e) => e.session.kind !== 'kondisjon').map((e) => <EntryView key={e.session.id} e={e} include={include} />)}
        </section>
      </main>
      <div class="foot no-print">
        <button class="primary" onClick={() => window.print()}>Skriv ut eller lagre som PDF</button>
      </div>
    </>
  );
}

function EntryView({ e, include }: { e: Entry; include: ReadonlySet<Private> }) {
  const { session: s } = e, f = s.form, notes = include.has('notater'), pain = include.has('vondt');
  const detail = [e.place, e.minutes !== null && `${e.minutes} min`, ...remarksOf(e, include), s.rating !== null && `vurdering ${s.rating} av 5`].filter(Boolean).join(', ');
  return (
    <article>
      <h3>{day(s.startedAt)}: {s.name}</h3>
      <p class="small muted">{detail}</p>
      {include.has('dagsform') && f && <p class="small">Dagsform: energi {f.energy}, ledd {f.body}{pain && f.joints.length > 0 && ` (${jointList(f.joints)}${f.swollen ? ', hovent eller verre' : ''})`}</p>}
      <ul>
        {e.lines.filter((l) => l.work.length || (pain && l.ex.pain) || (notes && l.ex.note.trim())).map((l) => (
          <li key={l.ex.id}><b>{l.exercise.name}:</b> {l.work.length ? unit(l.exercise, setsText(l.work as SetRow[], l.exercise)) : 'ingen sett'}{l.exercise.perSide && l.work.length > 0 && ' per side'}{exerciseFeel(l.work) && `. ${cap(exerciseFeel(l.work)!)}`}
            {pain && l.ex.pain && <small>Gjorde vondt{l.ex.pain.joint ? `: ${l.ex.pain.joint}` : ''}</small>}{notes && l.ex.note.trim() && <small>Notat: {l.ex.note}</small>}</li>
        ))}
      </ul>
      {notes && s.note.trim() && <p class="small">Notat: {s.note}</p>}
    </article>
  );
}
