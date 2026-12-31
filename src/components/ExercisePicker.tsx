import { useState } from 'preact/hooks';
import { db } from '../db/db';
import type { Exercise } from '../types';
import { READ_HINT, ReadRow } from './ExerciseArt';
import { useLive } from './hooks';
import { Sheet } from './Sheet';

export function ExercisePicker({ title, current, first, place, onPick, onClose }: { title: string; current?: Exercise; place?: string; /** Alternativene som vises øverst, i denne rekkefølgen. Ellers brukes de som står på øvelsen. */ first?: string[]; onPick: (id: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const all = useLive(() => db.exercises.orderBy('name').toArray(), []) ?? [];
  const q = query.trim().toLowerCase();
  const rest = all.filter((e) => e.id !== current?.id && (!q || e.name.toLowerCase().includes(q) || e.en?.toLowerCase().includes(q) || e.primary.includes(q)));
  const suggested = q ? [] : (first ?? current?.alternatives ?? []).flatMap((id) => rest.find((e) => e.id === id) ?? []);
  const button = (e: Exercise) => (
    <li key={e.id}><ReadRow exercise={e} place={place} sub={<small>{e.en ? `${e.en}, ${e.primary}` : e.primary}</small>}><button class="pick" aria-label={`Velg ${e.name}`} onClick={() => onPick(e.id)}>Velg</button></ReadRow></li>
  );
  return (
    <Sheet title={title} onClose={onClose}>
      <input type="search" placeholder="Søk etter øvelse eller muskel" aria-label="Søk" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
      <p class="small muted">{READ_HINT}</p>
      {suggested.length > 0 && <><h3>Alternativer</h3><ul class="list">{suggested.map(button)}</ul><h3>Alle øvelser</h3></>}
      <ul class="list">{rest.filter((e) => !suggested.includes(e)).map(button)}</ul>
      {rest.length === 0 && all.length > 0 && <p class="muted">Ingen treff.</p>}
    </Sheet>
  );
}
