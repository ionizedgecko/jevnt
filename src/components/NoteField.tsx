import { useRef, useState } from 'preact/hooks';

interface Props { label: string; value: string; rows?: number; maxLength?: number; /** «Notatet er lagret». */ saved?: string; /** Etiketten vises allerede som overskrift. */ quiet?: boolean; onSave: (text: string) => unknown }

/** Tekstfelt med «Lagre». Teksten lagres også mens jeg skriver, så ingenting går tapt. */
export function NoteField({ label, value, rows = 3, maxLength, saved = 'Notatet er lagret', quiet, onSave }: Props) {
  const field = useRef<HTMLTextAreaElement>(null), [done, setDone] = useState(false);
  const area = <textarea ref={field} rows={rows} maxLength={maxLength} aria-label={label} defaultValue={value} onInput={(e) => { setDone(false); void onSave(e.currentTarget.value); }} />;
  return (
    <div class="stack">
      {quiet ? area : <label class="note">{label}{area}</label>}
      <div class="row between">
        <span class="small soft" role="status">{done ? saved : ''}</span>
        <button onClick={async () => { await onSave(field.current!.value); field.current!.blur(); setDone(true); }}>Lagre</button>
      </div>
    </div>
  );
}
