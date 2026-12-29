import { useState } from 'preact/hooks';
import { db } from '../db/db';
import type { Exercise } from '../types';
import { useLive } from './hooks';
import { Sheet } from './Sheet';

export function ExercisePicker({ title, current, onPick, onClose }: { title: string; current?: Exercise; onPick: (id: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const all = useLive(() => db.exercises.orderBy('name').toArray(), []) ?? [];
  const q = query.trim().toLowerCase();
  const rest = all.filter((e) => e.id !== current?.id && (!q || e.name.toLowerCase().includes(q) || e.primary.includes(q)));
  const suggested = q ? [] : rest.filter((e) => current?.alternatives.includes(e.id));
  const button = (e: Exercise) => (
    <button key={e.id} class="wide between" onClick={() => onPick(e.id)}><span>{e.name}</span><span class="muted small nowrap">{e.primary}</span></button>
  );
  return (
    <Sheet title={title} onClose={onClose}>
      <input type="search" placeholder="Søk etter øvelse eller muskel" aria-label="Søk" value={query} onInput={(e) => setQuery(e.currentTarget.value)} />
      {suggested.length > 0 && <><h3>Alternativer</h3><div class="stack">{suggested.map(button)}</div><h3>Alle øvelser</h3></>}
      <div class="stack">{rest.filter((e) => !suggested.includes(e)).map(button)}</div>
      {rest.length === 0 && all.length > 0 && <p class="muted">Ingen treff.</p>}
    </Sheet>
  );
}
