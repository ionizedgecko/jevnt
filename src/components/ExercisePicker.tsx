import { useState } from 'preact/hooks';
import { db } from '../db/db';
import { mostLike, whySimilar } from '../logic/similar';
import type { Exercise, Muscle } from '../types';
import { READ_HINT, ReadRow } from './ExerciseArt';
import { useLive } from './hooks';
import { Sheet } from './Sheet';

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Søkefeltet i toppen av et ark som fyller skjermen. Det blir stående når listen ruller. */
export function SearchField({ value, onChange }: { value: string; onChange: (t: string) => void }) {
  return (
    <div class="search"><input type="search" placeholder="Søk etter øvelse eller muskel" aria-label="Søk" value={value}
      onInput={(e) => { onChange(e.currentTarget.value); e.currentTarget.closest('dialog')?.scrollTo(0, 0); }} /></div>
  );
}

interface Props { title: string; current?: Exercise; place?: string;
  /** Øvelser som passer bedre når noe gjør vondt. De går foran dem som ligner mest. */
  first?: string[];
  /** Passer øvelsen her i dag? Brukes bare for forslagene. */
  fits?: (e: Exercise) => boolean;
  onPick: (id: string) => void; onClose: () => void }

export function ExercisePicker({ title, current, first, fits = () => true, place, onPick, onClose }: Props) {
  const [query, setQuery] = useState(''), [every, setEvery] = useState(!current);
  const all = useLive(() => db.exercises.orderBy('name').toArray(), []) ?? [];
  const q = query.trim().toLowerCase(), rest = all.filter((e) => e.id !== current?.id);
  const hits = q ? rest.filter((e) => e.name.toLowerCase().includes(q) || e.en?.toLowerCase().includes(q) || e.primary.includes(q)) : [];
  const byId = (id: string) => rest.find((e) => e.id === id);
  const like = !current ? [] : first?.length ? first.slice(0, 4).flatMap((id) => { const e = byId(id); return e ? [{ id, why: whySimilar(current, e) }] : []; })
    : first ? [] : mostLike(current, rest, (id) => { const e = byId(id); return !!e && fits(e); });
  // Muskelen til øvelsen jeg bytter fra, kommer først.
  const groups = [...new Set(rest.map((e) => e.primary))].sort((a, b) => Number(b === current?.primary) - Number(a === current?.primary) || a.localeCompare(b, 'nb'));
  const button = (e: Exercise, why?: string) => (
    <li key={e.id}><ReadRow exercise={e} place={place} sub={<small>{why ?? (e.en ? `${e.en}, ${e.primary}` : e.primary)}</small>}><button class="pick" aria-label={`Velg ${e.name}`} onClick={() => onPick(e.id)}>Velg</button></ReadRow></li>
  );
  return (
    <Sheet title={title} full onClose={onClose}>
      <SearchField value={query} onChange={setQuery} />
      {q ? (hits.length ? <ul class="list">{hits.map((e) => button(e))}</ul> : all.length > 0 && <p class="muted">Ingen treff.</p>) : (
        <>
          <p class="small muted">{READ_HINT}</p>
          {current && (first || like.length > 0) && <><h3>Ligner mest</h3>{first && <p class="small soft">{like.length ? 'Disse er mer skånsomme i dag.' : 'Ingen av dem er mer skånsomme i dag.'}</p>}<ul class="list">{like.map((s) => button(byId(s.id)!, s.why))}</ul></>}
          {!every && (!all.length || like.length > 0 || first) ? <button class="wide" onClick={() => setEvery(true)}>Vis alle øvelser</button>
            : groups.map((m: Muscle) => <section key={m} class="stack" aria-label={cap(m)}><h3>{cap(m)}</h3><ul class="list">{rest.filter((e) => e.primary === m).map((e) => button(e))}</ul></section>)}
        </>
      )}
    </Sheet>
  );
}
