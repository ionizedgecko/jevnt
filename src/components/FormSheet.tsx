import { useState } from 'preact/hooks';
import { setForm } from '../db/sessions';
import { readinessOf } from '../logic/form';
import type { Form, Joint, Readiness } from '../types';
import { Sheet } from './Sheet';
import { JOINTS } from './text';

const LEVELS: Readiness[] = ['god', 'middels', 'dårlig'];
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Kort tekst til «I dag», for eksempel «Middels, vondt i kne». */
export function formText(form: Form | null): string {
  const r = readinessOf(form);
  return !r ? 'Ikke valgt' : cap(r) + (form!.body !== 'god' && form!.joints.length ? `, vondt i ${form!.joints.join(', ')}` : '');
}

/** Dagsform før start. Den er frivillig, og gjelder bare i dag. */
export function FormSheet({ form, onClose }: { form: Form | null; onClose: () => void }) {
  const [f, set] = useState<Form>(form ?? { energy: 'god', body: 'god', joints: [] });
  const sore = f.body !== 'god', r = readinessOf(f);
  const toggle = (j: Joint) => set({ ...f, joints: f.joints.includes(j) ? f.joints.filter((x) => x !== j) : [...f.joints, j] });
  const pick = (key: 'energy' | 'body', name: string) => (
    <div class="stack" role="group" aria-label={name}>
      <h3>{name}</h3>
      <div class="feels">{LEVELS.map((l) => <button key={l} class="flat" aria-pressed={f[key] === l} onClick={() => set({ ...f, [key]: l })}>{cap(l)}</button>)}</div>
    </div>
  );
  return (
    <Sheet title="Dagsform" onClose={onClose}>
      {pick('energy', 'Energi')}
      {pick('body', 'Ledd')}
      {sore && (
        <>
          <p>Hvilke ledd? Du kan la være å velge.</p>
          <div class="chips" role="group" aria-label="Vonde ledd">{JOINTS.map((j) => <button key={j} aria-pressed={f.joints.includes(j)} onClick={() => toggle(j)}>{j}</button>)}</div>
          <label class="switch"><span>Hovent, varmt eller tydelig verre enn vanlig</span><input type="checkbox" role="switch" checked={!!f.swollen} onChange={(e) => set({ ...f, swollen: e.currentTarget.checked })} /></label>
        </>
      )}
      <p class="soft small" role="status">
        {sore && f.swollen ? 'Appen foreslår noe som ikke belaster leddet. Er du usikker, spør lege eller fysioterapeut. ' : ''}
        {r === 'dårlig' ? 'Hvile er et godt valg i dag. Vil du trene, blir økten lett: høyst 2 sett og lavere vekt.' : r === 'middels' ? 'Vanlig økt, men ingenting øker i dag.' : 'Vanlig økt.'}
      </p>
      <button class="primary wide" onClick={async () => { await setForm({ ...f, joints: sore ? f.joints : [], swollen: sore && !!f.swollen }); onClose(); }}>Bruk i dag</button>
      {form && <button class="plain wide" onClick={async () => { await setForm(null); onClose(); }}>Fjern dagsformen</button>}
    </Sheet>
  );
}
