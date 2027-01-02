import { useRef, useState } from 'preact/hooks';
import { ACTIVITIES } from '../logic/cardio';
import { num, parseNum } from '../logic/format';
import type { Cardio, Joint } from '../types';
import { cap, EFFORT } from './cardio';
import { JOINTS } from './text';

type Patch = Partial<Cardio>;

/** Aktivitet, eller en egen jeg skriver selv. */
export function ActivityChips({ value, onChange }: { value: string; onChange: (activity: string) => void }) {
  const known = ACTIVITIES.includes(value);
  const [own, setOwn] = useState(!known);
  return (
    <div class="stack">
      <div class="chips" role="group" aria-label="Aktivitet">
        {ACTIVITIES.map((a) => <button key={a} aria-pressed={!own && a === value} onClick={() => { setOwn(false); onChange(a); }}>{cap(a)}</button>)}
        <button aria-pressed={own} onClick={() => { setOwn(true); if (known) onChange(''); }}>Egen</button>
      </div>
      {own && <label class="note">Egen aktivitet<input class="field" type="text" maxLength={30} value={known ? '' : value} onInput={(e) => onChange(e.currentTarget.value)} /></label>}
    </div>
  );
}

function NumberField({ label, value, max, whole, onChange }: { label: string; value: number | null; max: number; whole?: boolean; onChange: (n: number | null) => void }) {
  const [text, setText] = useState(value === null ? '' : num(value));
  const [bad, setBad] = useState(false);
  const input = (t: string) => {
    setText(t);
    const n = parseNum(t), ok = t.trim() === '' || (n !== null && n > 0 && n <= max && (!whole || Number.isInteger(n)));
    setBad(!ok);
    if (ok) onChange(t.trim() === '' ? null : n);
  };
  return <label class="note">{label}<input class="field" type="text" inputMode={whole ? 'numeric' : 'decimal'} value={text} aria-invalid={bad} onInput={(e) => input(e.currentTarget.value)} />{bad && <span class="warn">{whole ? 'Et helt tall' : 'Et tall'} fra {whole ? '1' : '0,1'} til {max}. Ikke lagret.</span>}</label>;
}

/** Svarene etter en kondisjonsøkt. Alt er valgfritt, og lagres med en gang. */
export function CardioFields({ cardio: c, onChange, minutes }: { cardio: Cardio; onChange: (patch: Patch) => void; minutes?: boolean }) {
  const fields = useRef<HTMLDivElement>(null), [done, setDone] = useState<'lagret' | 'feil' | null>(null);
  const toggle = (j: Joint) => { const w = c.worse ?? []; const next = w.includes(j) ? w.filter((x) => x !== j) : [...w, j]; onChange({ worse: next.length ? next : null }); };
  return (
    <>
      <section class="stack">
        <h2 id="anstrengelse">Hvor anstrengende var det?</h2>
        <div class="effort" role="group" aria-labelledby="anstrengelse">
          {EFFORT.map((word, i) => <button key={word} aria-pressed={c.effort === i + 1} onClick={() => onChange({ effort: c.effort === i + 1 ? null : i + 1 })}><b>{i + 1}</b><span>{word}</span></button>)}
        </div>
      </section>
      <section class="stack">
        <h2 id="verre">Ble noen ledd verre?</h2>
        <div class="chips" role="group" aria-labelledby="verre">
          <button aria-pressed={c.worse?.length === 0} onClick={() => onChange({ worse: c.worse?.length === 0 ? null : [] })}>Nei</button>
          {JOINTS.map((j) => <button key={j} aria-pressed={!!c.worse?.includes(j)} onClick={() => toggle(j)}>{cap(j)}</button>)}
        </div>
      </section>
      <details open={c.km !== null || c.resistance !== null || c.pulse !== null}>
        <summary>{minutes ? 'Tid, distanse, motstand og puls' : 'Distanse, motstand og puls'}</summary>
        <div class="fields" ref={fields} onInput={() => setDone(null)}>
          {minutes && <NumberField label="Minutter" whole max={600} value={c.minutes} onChange={(n) => { if (n !== null) onChange({ minutes: n }); }} />}
          <NumberField label="Kilometer" max={500} value={c.km} onChange={(km) => onChange({ km })} />
          <NumberField label="Motstand" max={100} value={c.resistance} onChange={(resistance) => onChange({ resistance })} />
          <NumberField label="Snittpuls" whole max={250} value={c.pulse} onChange={(pulse) => onChange({ pulse })} />
        </div>
        <div class="row between">
          <span class="small soft" role="status">{done === 'lagret' ? 'Tallene er lagret' : done ? 'Rett feltet som er markert, først.' : ''}</span>
          <button onClick={() => { const bad = fields.current!.querySelector<HTMLInputElement>('[aria-invalid="true"]'); setDone(bad ? 'feil' : 'lagret'); if (bad) bad.focus(); else (document.activeElement as HTMLElement | null)?.blur(); }}>Lagre</button>
        </div>
      </details>
    </>
  );
}
